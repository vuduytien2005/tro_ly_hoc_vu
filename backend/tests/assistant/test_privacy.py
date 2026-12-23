"""Câu hỏi gửi cán bộ không chứa họ tên / mã SV của người gửi."""

import unicodedata
from collections.abc import Callable
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.assistant_api.knowledge import staff_question_gaps
from src.assistant_api.models import HanhDongChoXacNhan, LuotGoiCongCu, NguoiDung
from src.assistant_api.privacy import clean_tool_args, remove_identity
from src.shared.time import now
from tests.assistant.conftest import FakeLLM, FakeResponse, chat, login

NAME, CODE = "Lê Minh Cường", "SV21001"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        (
            "Sinh viên Lê Minh Cường (MSV: SV21001) muốn hỏi về học bổng.",
            "Sinh viên muốn hỏi về học bổng.",
        ),
        (
            "Sinh viên Lê Minh Cường (MSV: SV21001, khóa K21) muốn đề nghị mở lớp.",
            "Sinh viên (khóa K21) muốn đề nghị mở lớp.",
        ),
        ("Em tên là Lê Minh Cường, mã SV: SV21001, muốn hỏi học bổng.", "Em muốn hỏi học bổng."),
        ("Em là lê minh cường - sv21001. Em muốn hỏi học bổng.", "Em. Em muốn hỏi học bổng."),
        ("Lê Minh Cường muốn hỏi học bổng.", "Sinh viên muốn hỏi học bổng."),
        ("Học phí của Lê Minh Cường tính thế nào?", "Học phí của sinh viên tính thế nào?"),
        ("Em muốn hỏi học bổng, mã sinh viên SV21001.", "Em muốn hỏi học bổng."),
    ],
)
def test_remove_identity(text: str, expected: str) -> None:
    assert remove_identity(text, NAME, CODE) == expected
    assert remove_identity(unicodedata.normalize("NFD", text), NAME, CODE) == expected


@pytest.mark.parametrize(
    "text",
    [
        "Đề nghị mở lớp IT004 – Cơ sở dữ liệu ở học kỳ 20261.",
        "Cường độ học  tối đa là bao nhiêu tín chỉ?\nEm cảm ơn.",  # một phần tên: không đụng
        "Mã SV210012 là của ai?",  # chỉ trùng phần đầu
    ],
)
def test_remove_identity_keeps_other_text(text: str) -> None:
    assert remove_identity(text, NAME, CODE) == text


def test_ten_digit_code_and_missing_identity() -> None:
    assert remove_identity("Em hỏi học bổng (2611100105)", None, "2611100105") == "Em hỏi học bổng"
    assert remove_identity("Em hỏi học bổng", None, None) == "Em hỏi học bổng"


def test_only_ask_staff_is_cleaned() -> None:
    args = {"ma_sv": CODE, "cau_hoi": f"{NAME} hỏi học bổng"}
    assert clean_tool_args("search_regulations", args, NAME, CODE) is args
    assert clean_tool_args("ask_staff", args, NAME, CODE) == {
        "ma_sv": CODE,  # tham số tiêm ngữ cảnh giữ nguyên
        "cau_hoi": "Sinh viên hỏi học bổng",
    }


def test_card_log_and_request_use_cleaned_question(
    client: TestClient, student: NguoiDung, db: Session, script: Callable[..., FakeLLM]
) -> None:
    question = f"Sinh viên {student.ho_ten} (MSV: {student.ma_sv}) muốn hỏi tiêu chí học bổng."
    clean = "Sinh viên muốn hỏi tiêu chí học bổng."
    script(
        FakeResponse(tool_calls=[("ask_staff", {"cau_hoi": question, "phong_ban": "ctsv"})]),
        FakeResponse(text="Em bấm Xác nhận nhé."),
    )
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    card = dict(chat(client, headers, cid, "Gửi câu hỏi cho cán bộ giúp em"))["pending_action"]
    assert card["mo_ta"] == f'Gửi câu hỏi tới Phòng Công tác sinh viên: "{clean}"'
    db.expire_all()
    action = db.scalar(select(HanhDongChoXacNhan).where(HanhDongChoXacNhan.ma == card["ma"]))
    assert action is not None
    # tham_so là thứ được gửi khi bấm Xác nhận
    assert action.tham_so["cau_hoi"] == clean and action.tham_so["ma_sv"] == student.ma_sv
    log = db.get(LuotGoiCongCu, action.luot_goi_id)
    assert log is not None and log.tham_so["cau_hoi"] == clean


def test_old_requests_are_cleaned_in_gaps() -> None:
    created: datetime = now()
    don = {
        "ma_don": "DT-2026-0206",
        "created_at": created.isoformat(),
        "ho_ten": NAME,
        "ma_sv": CODE,
        "noi_dung": {"cau_hoi": f"Sinh viên {NAME} (MSV: {CODE}) muốn hỏi học bổng."},
        "ghi_chu_xu_ly": f"Chào {NAME}, xét theo học kỳ.",
    }
    (item,) = staff_question_gaps([don], created.replace(year=created.year - 1))
    assert item["cau_hoi"] == item["noi_dung"] == "Sinh viên muốn hỏi học bổng."
    assert NAME not in item["tra_loi_can_bo"]
