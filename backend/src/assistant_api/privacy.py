"""Bỏ họ tên và mã SV của chính người gửi khỏi câu hỏi gửi cán bộ (`ask_staff`).

Đơn đã gắn với sinh viên ở qlsv nên cán bộ vẫn biết ai hỏi; ghi thêm vào câu hỏi thì thông tin cá
nhân lọt sang trang "Tri thức" và có thể vào kho hỏi đáp (trả cho MỌI sinh viên). System prompt đã
dặn LLM, hàm này là lớp chặn bằng code. Chỉ bỏ đúng họ tên đầy đủ / mã SV đã biết, không đoán tên.
"""

import re
import unicodedata
from typing import Any

_MARK = "\x00"
_CODE_LABEL = r"(?:(?:mã\s+(?:số\s+)?(?:sinh\s+viên|sv)|mssv|msv|mã)\s*(?:là\s*)?[:\-]?\s*)?"


def remove_identity(text: str, ho_ten: str | None, ma_sv: str | None) -> str:
    """Không có họ tên / mã SV trong câu -> trả nguyên văn."""
    out = unicodedata.normalize("NFC", text)
    if ma_sv and ma_sv.strip():
        code = re.escape(ma_sv.strip())
        out = re.sub(rf"(?<!\w){_CODE_LABEL}{code}(?!\w)", _MARK, out, flags=re.IGNORECASE)
    words = unicodedata.normalize("NFC", ho_ten or "").split()
    if words:
        name = r"\s+".join(re.escape(w) for w in words)
        out = re.sub(rf"(?<!\w){name}(?!\w)", _MARK, out, flags=re.IGNORECASE)
    if _MARK not in out:
        return text
    out = re.sub(rf"[(\[]\s*{_MARK}\s*[)\]]", _MARK, out)
    out = re.sub(rf"{_MARK}(?:[\s,;–-]*{_MARK})+", _MARK, out)  # "Tên (mã)", "Tên, mã" -> một dấu
    # "Em tên là <tên>, muốn hỏi" -> "Em muốn hỏi"
    out = re.sub(rf"(?:\s+tên)?\s+là\s*{_MARK}\s*,?", " ", out, flags=re.IGNORECASE)
    # Đầu câu hoặc sau giới từ: thay bằng "sinh viên" để câu không bị cụt
    out = re.sub(rf"(^\s*|[.!?:]\s+|\n\s*){_MARK}\s*,?", r"\1Sinh viên ", out)
    out = re.sub(rf"\b(của|cho|với|về)\s+{_MARK}", r"\1 sinh viên", out, flags=re.IGNORECASE)
    out = re.sub(rf"[\s,]*{_MARK}\s*,?", " ", out)
    out = re.sub(r"([(\[])\s+", r"\1", out)  # "(<mã>, khóa K21)" -> "(khóa K21)"
    out = re.sub(r"[ \t]{2,}", " ", out)
    return re.sub(r"\s+([,.;:?!])", r"\1", out).strip()


def clean_tool_args(
    tool: str, args: dict[str, Any], ho_ten: str | None, ma_sv: str | None
) -> dict[str, Any]:
    """Gọi TRƯỚC khi ghi nhật ký và tạo thẻ: thẻ, nhật ký, đơn gửi đi cùng một nội dung."""
    question = args.get("cau_hoi")
    if tool != "ask_staff" or not isinstance(question, str):
        return args
    return {**args, "cau_hoi": remove_identity(question, ho_ten, ma_sv)}
