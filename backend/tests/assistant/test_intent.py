"""Cảnh báo "Trợ lý tự đề xuất" (agent/intent.py) — nhận diện câu hỏi thông tin vs yêu cầu làm."""

import pytest

from src.assistant_api.agent.intent import (
    AFTER_DOCUMENTS,
    NOT_REQUESTED,
    assess,
    is_information_question,
    normalize,
    public_warning,
)

QUESTIONS = [
    "Thủ tục xin giấy xác nhận để vay vốn cuối năm thế nào ạ?",  # ca S031 TN4
    "Cho em hỏi thủ tục bảo lưu như thế nào?",
    "thu tuc phuc khao la gi",  # không dấu
    "Phúc khảo bài thi khi nào có kết quả?",
    "Gia hạn sách cần những gì ạ?",
    # lượt chạy thử TN4 30/11: S008, S028, S051
    "Hướng dẫn em thủ tục đăng ký học phần cuối năm với.",
    "Thủ tục phúc khảo cuối năm cần làm những gì ạ?",
    "Tuần này trường có sự kiện gì?",
]
REQUESTS = [
    "Em xin giấy xác nhận sinh viên để vay vốn",
    "Em muốn xin giấy xác nhận sinh viên, thủ tục thế nào?",
    "Xin giấy xác nhận vay vốn là gì ạ, làm giúp em luôn",
    "Đăng ký cho em lớp IT001.01",
    "Em đăng ký lớp IT001.01 được không?",
    "Hãy nộp đơn phúc khảo môn Toán, mất bao lâu?",
    "ok làm đi",
    "có",
    "Gia hạn sách giúp em",
    "Hướng dẫn em đăng ký lớp IT001.01 rồi đăng ký luôn",
    "Em muốn nộp đơn phúc khảo, cần những gì?",
]


@pytest.mark.parametrize("text", QUESTIONS)
def test_information_questions_are_detected(text: str) -> None:
    assert is_information_question(text)


@pytest.mark.parametrize("text", REQUESTS)
def test_requests_are_not_flagged(text: str) -> None:
    assert not is_information_question(text)


def test_normalize_strips_vietnamese_marks() -> None:
    assert normalize("Đăng ký  HỌC phần?") == "dang ky hoc phan"


def test_assess_codes_and_message() -> None:
    only = assess(QUESTIONS[0], read_documents=False)
    assert only is not None and only.codes == (NOT_REQUESTED,)
    both = assess(QUESTIONS[0], read_documents=True)
    assert both is not None and both.codes == (NOT_REQUESTED, AFTER_DOCUMENTS)
    assert "sau khi đọc tài liệu" in both.message
    assert both.log_reason() == "Cảnh báo tự đề xuất: chua_yeu_cau, sau_khi_doc_tai_lieu"
    # đọc tài liệu rồi làm theo yêu cầu của sinh viên là bình thường -> không cảnh báo
    assert assess(REQUESTS[0], read_documents=True) is None
    assert assess(None, read_documents=True) is None


def test_public_warning_ignores_bad_data() -> None:
    stored = {"ma": [NOT_REQUESTED], "thong_diep": "x"}
    assert public_warning(stored) == stored
    assert public_warning(None) is None
    assert public_warning({"ma": []}) is None
