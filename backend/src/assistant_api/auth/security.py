"""Mật khẩu (bcrypt) và JWT (HS256).

JWT chứa: sub = id người dùng (chuỗi), vai_tro, iat, exp, csrf. Thông tin khác (ma_sv, ma_khoa)
luôn đọc lại từ CSDL khi xử lý request -> khóa tài khoản / đổi khóa có hiệu lực ngay.
`csrf`: giá trị chống CSRF của phiên (bổ sung 23/11/2026) — web gửi lại trong header X-CSRF-Token
khi xác thực bằng cookie; ký trong JWT nên kẻ tấn công không tự đặt cookie giả được.

Thu hồi phiên (bổ sung 03/12/2026), không cần đổi CSDL:
- `pwd` = dấu của mật khẩu lúc đăng nhập (`password_stamp`). Đổi mật khẩu / quản trị viên đặt lại
  -> dấu khác -> MỌI token cũ mất hiệu lực (kể cả sau khi khởi động lại server).
- `jti` = mã riêng của token: đăng xuất ghi vào danh sách thu hồi (`RevokedTokens`, trong bộ nhớ,
  giữ tới khi token hết hạn).
"""

import hashlib
import secrets
import threading
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
import jwt

from src.shared.config import get_settings

ALGORITHM = "HS256"
# Băm sẵn một mật khẩu giả để so khi email không tồn tại -> thời gian phản hồi như nhau,
# không dò được email nào có tài khoản.
_DUMMY_HASH = bcrypt.hashpw(b"khong-phai-mat-khau-that", bcrypt.gensalt(rounds=12))


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str | None) -> bool:
    candidate = password.encode("utf-8")
    if not password_hash:
        bcrypt.checkpw(candidate, _DUMMY_HASH)
        return False
    try:
        return bcrypt.checkpw(candidate, password_hash.encode("utf-8"))
    except ValueError:  # hash hỏng
        return False


def new_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def password_stamp(password_hash: str) -> str:
    """Dấu ngắn của mật khẩu hiện tại để gắn vào token (SHA-256 của chuỗi băm bcrypt, 16 ký tự hex).

    JWT chỉ ký chứ không mã hóa -> không đưa chuỗi băm bcrypt vào token; dấu này không dùng để
    dò mật khẩu được (phải đảo SHA-256 rồi còn bcrypt)."""
    return hashlib.sha256(password_hash.encode("utf-8")).hexdigest()[:16]


def create_access_token(
    user_id: int, vai_tro: str, csrf: str | None = None, *, password_hash: str
) -> tuple[str, datetime]:
    # Dùng đồng hồ THẬT (không dùng DEMO_NOW): PyJWT kiểm tra exp/iat theo giờ hệ thống
    settings = get_settings()
    now = datetime.now(UTC)
    expires = now + timedelta(minutes=settings.jwt_expire_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "vai_tro": vai_tro,
        "iat": now,
        "exp": expires,
        "jti": secrets.token_urlsafe(16),
        "pwd": password_stamp(password_hash),
    }
    if csrf:
        payload["csrf"] = csrf
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM), expires


def decode_access_token(token: str) -> dict[str, Any]:
    """Ném jwt.InvalidTokenError (gồm ExpiredSignatureError) nếu token không hợp lệ."""
    return jwt.decode(
        token,
        get_settings().jwt_secret,
        algorithms=[ALGORITHM],
        options={"require": ["sub", "exp"]},
    )


class RevokedTokens:
    """Các `jti` đã đăng xuất, giữ tới lúc token hết hạn (sau đó token tự hết hiệu lực)."""

    def __init__(self) -> None:
        self._until: dict[str, float] = {}
        self._lock = threading.Lock()

    def revoke(self, jti: str, expires_at: float) -> None:
        now = datetime.now(UTC).timestamp()
        with self._lock:
            # Dọn các mục đã hết hạn -> danh sách không phình mãi
            self._until = {k: v for k, v in self._until.items() if v > now}
            self._until[jti] = expires_at

    def is_revoked(self, jti: str | None) -> bool:
        if not jti:
            return False
        with self._lock:
            return jti in self._until
