"""Giới hạn tần suất: tạm khóa đăng nhập sau nhiều lần sai, chặn gửi tin nhắn dồn dập (429)."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from src.assistant_api.agent.llm import FakeLLM, FakeResponse
from src.assistant_api.models import NguoiDung
from src.assistant_api.rate_limit import SlidingWindow, wait_text
from src.shared.config import get_settings
from tests.assistant.conftest import PASSWORD, chat, login


# ----- đơn vị --------------------------------------------------------------------
class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_sliding_window_counts_and_expires() -> None:
    clock = Clock()
    w = SlidingWindow(clock)
    for _ in range(3):
        assert w.retry_after("a", 3, 60) is None
        w.add("a")
        clock.now += 10
    assert w.retry_after("a", 3, 60) == pytest.approx(30)  # lần đầu ở 1000, cửa sổ 60 giây
    assert w.retry_after("b", 3, 60) is None  # khóa khác không bị ảnh hưởng
    clock.now += 30
    assert w.retry_after("a", 3, 60) is None  # lần đầu đã ra khỏi cửa sổ


def test_sliding_window_reset_and_disabled() -> None:
    w = SlidingWindow(Clock())
    w.add("a")
    assert w.retry_after("a", 1, 60) is not None
    assert w.retry_after("a", 0, 60) is None  # 0 = tắt
    w.reset("a")
    assert w.retry_after("a", 1, 60) is None


def test_wait_text() -> None:
    assert wait_text(0.2) == "1 giây"
    assert wait_text(44.1) == "45 giây"
    assert wait_text(61) == "2 phút"


# ----- đăng nhập ------------------------------------------------------------------
def wrong(client: TestClient, email: str):
    return client.post("/api/auth/login", json={"email": email, "mat_khau": "SaiMatKhau@1"})


def test_login_locks_after_failures_even_with_right_password(
    client: TestClient, student: NguoiDung, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "login_max_failures", 3)
    monkeypatch.setattr(get_settings(), "login_lock_minutes", 15)
    for _ in range(3):
        assert wrong(client, student.email).status_code == 401
    r = client.post("/api/auth/login", json={"email": student.email.upper(), "mat_khau": PASSWORD})
    assert r.status_code == 429
    assert r.json()["code"] == "DANG_NHAP_SAI_QUA_NHIEU"
    assert "15 phút" in r.json()["detail"]
    assert 0 < int(r.headers["Retry-After"]) <= 15 * 60


def test_unknown_email_is_locked_the_same_way(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Email không tồn tại cũng bị khóa như email thật -> không dò được email qua mã 429."""
    monkeypatch.setattr(get_settings(), "login_max_failures", 2)
    for _ in range(2):
        assert wrong(client, "khong.ton.tai@tlhv.test").status_code == 401
    assert wrong(client, "khong.ton.tai@tlhv.test").status_code == 429


def test_success_resets_failures_and_other_accounts_unaffected(
    client: TestClient,
    student: NguoiDung,
    other_student: NguoiDung,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(get_settings(), "login_max_failures", 2)
    assert wrong(client, student.email).status_code == 401
    login(client, student.email)  # đúng -> xóa số lần sai
    assert wrong(client, student.email).status_code == 401
    login(client, student.email)  # vẫn đăng nhập được (chưa đủ 2 lần sai liên tiếp)
    for _ in range(2):
        wrong(client, other_student.email)
    login(client, student.email)  # email khác bị khóa không ảnh hưởng em


# ----- gửi tin nhắn ---------------------------------------------------------------
def test_chat_rate_limit_rejects_without_saving(
    client: TestClient,
    student: NguoiDung,
    other_student: NguoiDung,
    script: Callable[..., FakeLLM],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(get_settings(), "chat_max_per_minute", 2)
    script(FakeResponse(text="Một."), FakeResponse(text="Hai."), FakeResponse(text="Ba."))
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, cid, "câu một")
    chat(client, headers, cid, "câu hai")

    r = client.post(
        f"/api/conversations/{cid}/messages", json={"noi_dung": "câu ba"}, headers=headers
    )
    assert r.status_code == 429 and r.json()["code"] == "GUI_QUA_NHANH"
    assert 0 < int(r.headers["Retry-After"]) <= 60
    body = client.get(f"/api/conversations/{cid}/messages", headers=headers).json()
    assert [m["noi_dung"] for m in body["tin_nhan"] if m["vai_tro"] == "user"] == [
        "câu một",
        "câu hai",
    ]

    # Sinh viên khác vẫn gửi được
    other = login(client, other_student.email)
    other_cid = client.post("/api/conversations", json={}, headers=other).json()["id"]
    chat(client, other, other_cid, "xin chào")


def test_chat_rate_limit_disabled_with_zero(
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(get_settings(), "chat_max_per_minute", 0)
    script(*(FakeResponse(text=f"Trả lời {i}.") for i in range(4)))
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    for i in range(4):
        chat(client, headers, cid, f"câu {i}")
