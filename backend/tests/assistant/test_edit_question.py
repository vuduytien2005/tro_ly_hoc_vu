"""Sửa câu hỏi vừa gửi (`sua_tu`): lượt cũ được thay, nhật ký công cụ giữ nguyên (quy tắc 3)."""

from collections.abc import Callable

import respx
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.assistant_api.agent.llm import FakeLLM, FakeResponse
from src.assistant_api.models import LuotGoiCongCu, NguoiDung
from tests.assistant.conftest import chat, login, parse_sse
from tests.assistant.test_actions import start_register


def messages(client: TestClient, headers: dict[str, str], cid: int) -> list[dict]:
    return client.get(f"/api/conversations/{cid}/messages", headers=headers).json()["tin_nhan"]


def edit(client: TestClient, headers: dict[str, str], cid: int, message_id: int, text: str):
    return client.post(
        f"/api/conversations/{cid}/messages",
        json={"noi_dung": text, "sua_tu": message_id},
        headers=headers,
    )


def test_edit_replaces_turn_keeps_log_and_retitles(
    client: TestClient,
    student: NguoiDung,
    db: Session,
    script: Callable[..., FakeLLM],
    search_calls: list,
) -> None:
    script(
        FakeResponse(tool_calls=[("search_regulations", {"cau_hoi": "hoc lai"})]),
        FakeResponse(text="Học lại [1]."),
        FakeResponse(text="Thi lại một lần."),
    )
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, cid, "hoc lai the nao")
    question = messages(client, headers, cid)[0]
    answer = messages(client, headers, cid)[1]
    client.post(f"/api/messages/{answer['id']}/feedback", json={"diem": 1}, headers=headers)

    r = edit(client, headers, cid, question["id"], "Thi lại mấy lần?")
    assert r.status_code == 200, r.text
    assert parse_sse(r.text)[-1][0] == "done"

    assert [(m["vai_tro"], m["noi_dung"]) for m in messages(client, headers, cid)] == [
        ("user", "Thi lại mấy lần?"),
        ("assistant", "Thi lại một lần."),
    ]
    # Tiêu đề tự đặt từ câu cũ -> đặt lại theo câu đã sửa
    listed = {c["id"]: c for c in client.get("/api/conversations", headers=headers).json()}
    assert listed[cid]["tieu_de"] == "Thi lại mấy lần?"
    # Nhật ký lượt cũ vẫn còn
    db.expire_all()
    (log,) = db.scalars(select(LuotGoiCongCu).where(LuotGoiCongCu.hoi_thoai_id == cid)).all()
    assert log.ten_cong_cu == "search_regulations"


def test_custom_title_is_kept(
    client: TestClient, student: NguoiDung, script: Callable[..., FakeLLM]
) -> None:
    script(FakeResponse(text="Chào em."), FakeResponse(text="Chào lại."))
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, cid, "xin chao")
    client.patch(f"/api/conversations/{cid}", json={"tieu_de": "Hỏi thăm"}, headers=headers)
    question = messages(client, headers, cid)[0]
    assert edit(client, headers, cid, question["id"], "Xin chào ạ").status_code == 200
    listed = {c["id"]: c for c in client.get("/api/conversations", headers=headers).json()}
    assert listed[cid]["tieu_de"] == "Hỏi thăm"


def test_only_last_question_can_be_edited(
    client: TestClient, student: NguoiDung, script: Callable[..., FakeLLM]
) -> None:
    script(FakeResponse(text="Một."), FakeResponse(text="Hai."))
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    chat(client, headers, cid, "câu một")
    chat(client, headers, cid, "câu hai")
    first, _, second, _ = messages(client, headers, cid)

    r = edit(client, headers, cid, first["id"], "sửa câu một")
    assert r.status_code == 409 and r.json()["code"] == "CHI_SUA_CAU_HOI_CUOI"
    # id của câu trả lời (không phải câu hỏi) -> 404
    r = edit(client, headers, cid, messages(client, headers, cid)[3]["id"], "x")
    assert r.status_code == 404 and r.json()["code"] == "KHONG_TIM_THAY_TIN_NHAN"
    assert len(messages(client, headers, cid)) == 4  # không mất gì
    assert second["noi_dung"] == "câu hai"


def test_cannot_edit_other_students_message(
    client: TestClient,
    student: NguoiDung,
    other_student: NguoiDung,
    script: Callable[..., FakeLLM],
) -> None:
    script(FakeResponse(text="Chào em."))
    owner = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=owner).json()["id"]
    chat(client, owner, cid, "xin chao")
    question = messages(client, owner, cid)[0]

    intruder = login(client, other_student.email)
    own_cid = client.post("/api/conversations", json={}, headers=intruder).json()["id"]
    # Câu hỏi thuộc hội thoại khác -> 404, không xóa được
    r = edit(client, intruder, own_cid, question["id"], "x")
    assert r.status_code == 404 and r.json()["code"] == "KHONG_TIM_THAY_TIN_NHAN"
    r = edit(client, intruder, cid, question["id"], "x")
    assert r.status_code == 404 and r.json()["code"] == "KHONG_TIM_THAY_HOI_THOAI"
    assert len(messages(client, owner, cid)) == 2


def test_turn_with_pending_action_cannot_be_edited(
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    headers = login(client, student.email)
    cid, events = start_register(client, headers, script, qlsv_mock)
    assert any(e == "pending_action" for e, _ in events)
    question = messages(client, headers, cid)[0]

    r = edit(client, headers, cid, question["id"], "Đăng ký lớp khác")
    assert r.status_code == 409 and r.json()["code"] == "LUOT_CO_THAO_TAC"
    assert messages(client, headers, cid)[0]["noi_dung"] == "Đăng ký giúp em lớp IT004.02"
