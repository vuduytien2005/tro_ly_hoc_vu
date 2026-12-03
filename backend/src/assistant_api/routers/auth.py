"""Đăng nhập (JWT) và thông tin tài khoản hiện tại.

Đăng nhập đặt cookie HttpOnly cho web (auth/cookies.py) và vẫn trả `access_token` trong body cho
API / thực nghiệm (web KHÔNG lưu giá trị này).
"""

import logging
from datetime import datetime
from typing import Annotated

import jwt
from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import func, select

from src.assistant_api.auth.cookies import (
    SESSION_COOKIE,
    clear_session_cookies,
    set_session_cookies,
)
from src.assistant_api.auth.security import (
    RevokedTokens,
    create_access_token,
    decode_access_token,
    hash_password,
    new_csrf_token,
    verify_password,
)
from src.assistant_api.deps import CurrentUser, DbSession, _bearer
from src.assistant_api.errors import ApiError, forbidden, unauthorized
from src.assistant_api.models import NguoiDung
from src.assistant_api.rate_limit import SlidingWindow, too_many, wait_text
from src.assistant_api.routers.admin_users import check_password
from src.assistant_api.schemas import ChangePasswordIn, LoginIn, LoginOut, UserOut
from src.shared.config import get_settings
from src.shared.time import from_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["Xác thực"])


@router.post("/login", response_model=LoginOut, summary="Đăng nhập bằng email + mật khẩu")
def login(body: LoginIn, request: Request, db: DbSession, response: Response) -> LoginOut:
    """Sai quá LOGIN_MAX_FAILURES lần trong LOGIN_LOCK_MINUTES phút -> 429, tạm khóa THEO EMAIL
    (kể cả email không tồn tại: cùng phản hồi -> không dò được email). Khóa theo email chứ không
    theo IP: sau proxy của Vite mọi request đều từ 127.0.0.1; đổi IP cũng không dò tiếp được.
    Đánh đổi: người khác có thể cố tình làm khóa tạm một email (chỉ trong vài phút)."""
    settings = get_settings()
    failures: SlidingWindow = request.app.state.login_failures
    key = body.email.strip().lower()
    window = settings.login_lock_minutes * 60
    wait = failures.retry_after(key, settings.login_max_failures, window)
    if wait is not None:  # chặn TRƯỚC khi kiểm tra mật khẩu: đang khóa thì đúng mật khẩu cũng chờ
        raise too_many(
            "DANG_NHAP_SAI_QUA_NHIEU",
            f"Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau {wait_text(wait)}.",
            wait,
        )
    user = db.scalar(select(NguoiDung).where(func.lower(NguoiDung.email) == body.email.lower()))
    # Luôn chạy bcrypt (kể cả email không tồn tại) và trả CÙNG một thông báo -> không dò được email
    if not verify_password(body.mat_khau, user.mat_khau_hash if user else None) or user is None:
        failures.add(key)
        if failures.retry_after(key, settings.login_max_failures, window) is not None:
            logger.warning("Tạm khóa đăng nhập sau nhiều lần sai: %s", key)
        raise unauthorized("SAI_THONG_TIN_DANG_NHAP", "Email hoặc mật khẩu không đúng.")
    failures.reset(key)  # đúng mật khẩu -> xóa số lần sai
    if not user.dang_hoat_dong:
        raise forbidden("TAI_KHOAN_BI_KHOA", "Tài khoản đã bị khóa, liên hệ quản trị viên.")
    token, expires = start_session(response, user)
    return LoginOut(
        access_token=token, het_han_luc=from_db(expires), nguoi_dung=UserOut.model_validate(user)
    )


def start_session(response: Response, user: NguoiDung) -> tuple[str, datetime]:
    """Cấp token mới (gắn dấu mật khẩu hiện tại) và đặt cookie phiên cho trình duyệt."""
    csrf = new_csrf_token()
    token, expires = create_access_token(
        user.id, user.vai_tro, csrf, password_hash=user.mat_khau_hash
    )
    set_session_cookies(response, token, csrf, expires)
    return token, expires


@router.post("/logout", status_code=204, summary="Đăng xuất: thu hồi token và xóa cookie phiên")
def logout(
    request: Request,
    response: Response,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> Response:
    """Không cần đăng nhập / CSRF (đăng xuất không gây hại): token gửi kèm (header hoặc cookie)
    còn hợp lệ thì ghi `jti` vào danh sách thu hồi -> token đó không dùng lại được dù bị lộ."""
    token = credentials.credentials if credentials else request.cookies.get(SESSION_COOKIE)
    if token:
        try:
            payload = decode_access_token(token)
        except jwt.InvalidTokenError:
            payload = {}
        if isinstance(payload.get("jti"), str):
            revoked: RevokedTokens = request.app.state.revoked_tokens
            revoked.revoke(payload["jti"], float(payload["exp"]))
    clear_session_cookies(response)
    response.status_code = 204
    return response


@router.get("/me", response_model=UserOut, summary="Thông tin tài khoản đang đăng nhập")
def me(user: CurrentUser) -> NguoiDung:
    return user


@router.post("/change-password", status_code=204, summary="Đổi mật khẩu của chính mình")
def change_password(
    body: ChangePasswordIn, user: CurrentUser, db: DbSession, response: Response
) -> Response:
    """Phải nhập đúng mật khẩu hiện tại (phiên bị lộ không đủ để chiếm tài khoản).
    Mật khẩu mới theo cùng quy tắc độ mạnh khi quản trị viên đặt mật khẩu.
    Đổi xong: MỌI phiên cũ (máy khác, token bị lộ) mất hiệu lực vì dấu mật khẩu đổi; trình duyệt
    đang dùng nhận cookie phiên mới nên không bị đăng xuất."""
    if not verify_password(body.mat_khau_cu, user.mat_khau_hash):
        raise ApiError("SAI_MAT_KHAU_HIEN_TAI", "Mật khẩu hiện tại không đúng.", 400)
    check_password(body.mat_khau_moi)
    if body.mat_khau_moi == body.mat_khau_cu:
        raise ApiError("MAT_KHAU_TRUNG", "Mật khẩu mới phải khác mật khẩu hiện tại.", 400)
    user.mat_khau_hash = hash_password(body.mat_khau_moi)
    db.commit()
    start_session(response, user)
    response.status_code = 204
    return response
