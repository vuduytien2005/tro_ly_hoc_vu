"""Thu hồi phiên: đăng xuất thu hồi token; đổi / đặt lại mật khẩu làm mọi phiên cũ mất hiệu lực."""

from datetime import UTC, datetime, timedelta

import jwt
from fastapi.testclient import TestClient

from src.assistant_api.auth.cookies import SESSION_COOKIE
from src.assistant_api.auth.security import ALGORITHM, RevokedTokens
from src.assistant_api.models import NguoiDung
from src.shared.config import get_settings
from tests.assistant.conftest import PASSWORD, login

NEW_PASSWORD = "MoiHon2026"


def me(client: TestClient, headers: dict[str, str] | None = None):  # noqa: ANN201
    return client.get("/api/auth/me", headers=headers or {})


def assert_revoked(r) -> None:  # noqa: ANN001
    assert r.status_code == 401 and r.json()["code"] == "PHIEN_DA_THU_HOI", r.text


# ----- đơn vị --------------------------------------------------------------------
def test_revoked_tokens_forget_expired_entries() -> None:
    revoked = RevokedTokens()
    now = datetime.now(UTC).timestamp()
    revoked.revoke("cu", now - 1)  # đã hết hạn
    revoked.revoke("moi", now + 600)  # lần thu hồi này dọn mục "cu"
    assert revoked.is_revoked("moi")
    assert not revoked.is_revoked("cu")
    assert not revoked.is_revoked(None)


# ----- đăng xuất ------------------------------------------------------------------
def test_logout_revokes_bearer_token_only(client: TestClient, student: NguoiDung) -> None:
    first = login(client, student.email)
    second = login(client, student.email)  # phiên ở máy khác
    assert me(client, first).status_code == 200
    assert client.post("/api/auth/logout", headers=first).status_code == 204
    assert_revoked(me(client, first))  # token đã lộ cũng không dùng lại được
    assert me(client, second).status_code == 200  # phiên khác không ảnh hưởng


def test_logout_revokes_cookie_token(client: TestClient, student: NguoiDung) -> None:
    login(client, student.email)  # TestClient giữ cookie như trình duyệt
    token = client.cookies.get(SESSION_COOKIE)
    assert token and me(client).status_code == 200
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set(SESSION_COOKIE, token, path="/api")  # kẻ gian đặt lại cookie đã chép
    assert_revoked(me(client))


def test_logout_with_garbage_token_still_ok(client: TestClient) -> None:
    r = client.post("/api/auth/logout", headers={"Authorization": "Bearer rac"})
    assert r.status_code == 204


# ----- đổi / đặt lại mật khẩu ----------------------------------------------------
def test_change_password_kills_other_sessions_keeps_this_browser(
    client: TestClient, student: NguoiDung
) -> None:
    other_device = login(client, student.email)
    this_device = login(client, student.email)  # cũng đặt cookie cho "trình duyệt" này
    r = client.post(
        "/api/auth/change-password",
        json={"mat_khau_cu": PASSWORD, "mat_khau_moi": NEW_PASSWORD},
        headers=this_device,
    )
    assert r.status_code == 204
    assert_revoked(me(client, other_device))
    assert_revoked(me(client, this_device))  # token cũ (header) cũng hết hiệu lực
    assert me(client).status_code == 200  # cookie phiên MỚI nhận khi đổi mật khẩu


def test_admin_reset_password_kills_student_sessions(
    client: TestClient, student: NguoiDung, admin: NguoiDung
) -> None:
    session = login(client, student.email)
    r = client.post(
        f"/api/admin/users/{student.id}/reset-password",
        json={"mat_khau": NEW_PASSWORD},
        headers=login(client, admin.email),
    )
    assert r.status_code == 204
    assert_revoked(me(client, session))
    login(client, student.email, NEW_PASSWORD)


def test_old_token_without_password_stamp_is_rejected(
    client: TestClient, student: NguoiDung
) -> None:
    """Token cấp trước bản nâng cấp (không có `pwd`) -> phải đăng nhập lại."""
    legacy = jwt.encode(
        {"sub": str(student.id), "exp": datetime.now(UTC) + timedelta(minutes=5)},
        get_settings().jwt_secret,
        algorithm=ALGORITHM,
    )
    assert_revoked(me(client, {"Authorization": f"Bearer {legacy}"}))
