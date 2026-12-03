"""Gợi ý câu hỏi tiếp theo: chọn theo công cụ vừa dùng, bỏ gợi ý dẫn tới công cụ đang tắt."""

from collections.abc import Callable

import respx
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import Session

from src.assistant_api.agent.followups import RULES, followups, tool_names
from src.assistant_api.agent.llm import FakeLLM, FakeResponse
from src.assistant_api.models import CongCu, NguoiDung
from tests.assistant.conftest import chat, login
from tests.assistant.test_actions import start_register

ALL = {needs for rules in RULES.values() for _, needs in rules} | set(RULES)


# ----- đơn vị --------------------------------------------------------------------
def test_tool_names_reads_openai_format_and_ignores_junk() -> None:
    calls = [
        {"id": "1", "type": "function", "function": {"name": "get_transcript", "arguments": "{}"}},
        {"id": "2"},
        "rác",
    ]
    assert tool_names(calls) == ["get_transcript"]  # type: ignore[arg-type]
    assert tool_names(None) == []


def test_latest_tool_first_no_duplicates_and_limit() -> None:
    got = followups(["get_transcript", "get_graduation_progress"], ALL)
    # get_graduation_progress gọi sau -> gợi ý của nó trước; không gợi ý lại 2 công cụ vừa dùng
    assert got == ["Gợi ý kế hoạch học kỳ tới cho em", "Điều kiện xét học bổng là gì?"]
    assert len(followups(["get_borrowed_books", "plan_next_semester"], ALL)) == 3  # tối đa 3


def test_skips_unavailable_tools() -> None:
    assert followups(["get_borrowed_books"], ALL - {"renew_book"}) == [
        "Tìm sách về cấu trúc dữ liệu"
    ]
    assert followups(["get_borrowed_books"], set()) == []
    assert followups(["khong_co_luat"], ALL) == []


def test_every_rule_points_to_a_known_tool() -> None:
    """Gợi ý nào cũng dẫn tới một công cụ có thật (tránh gõ sai tên khi thêm luật)."""
    known = set(RULES) | {"search_books", "renew_book", "plan_next_semester"}
    for rules in RULES.values():
        for _, needs in rules:
            assert needs in known, needs


# ----- API ------------------------------------------------------------------------
def set_enabled(db: Session, **tools: bool) -> None:
    for name, on in tools.items():
        db.execute(update(CongCu).where(CongCu.ten == name).values(bat=on))
    db.flush()


def test_messages_include_followups_for_last_answer(
    client: TestClient,
    student: NguoiDung,
    db: Session,
    script: Callable[..., FakeLLM],
    search_calls: list,
) -> None:
    set_enabled(db, get_transcript=True, ask_staff=False)
    script(
        FakeResponse(tool_calls=[("search_regulations", {"cau_hoi": "học lại"})]),
        FakeResponse(text="Học lại [1]."),
        FakeResponse(text="Chào em."),
    )
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, cid, "học lại thế nào")
    body = client.get(f"/api/conversations/{cid}/messages", headers=headers).json()
    assert body["goi_y"] == ["Cho em xem bảng điểm"]  # ask_staff đang tắt -> không gợi ý

    # Lượt sau không dùng công cụ -> không gợi ý (gợi ý chỉ theo lượt CUỐI)
    chat(client, headers, cid, "cảm ơn")
    body = client.get(f"/api/conversations/{cid}/messages", headers=headers).json()
    assert body["goi_y"] == []


def test_no_followups_while_action_pending(
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    headers = login(client, student.email)
    cid, _ = start_register(client, headers, script, qlsv_mock)
    body = client.get(f"/api/conversations/{cid}/messages", headers=headers).json()
    assert body["hanh_dong_cho_xac_nhan"] and body["goi_y"] == []
