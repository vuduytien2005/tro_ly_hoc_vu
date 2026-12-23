"""So khớp LIKE không phân biệt hoa/thường và dấu tiếng Việt: "dang ky" khớp "Đăng ký".

Dùng collation `Latin1_General_100_CI_AI` khi so sánh (collation `Vietnamese_100_CI_AI` coi
ă/â/ê/ô/ơ/ư là chữ cái riêng nên "dang" KHÔNG khớp "đăng") và thay đ -> d trước (đ không phải
"dấu"). Dùng chung cho tìm tin nhắn, sinh viên, lớp học phần, tài khoản.
"""

from typing import Any

from sqlalchemy import ColumnElement, func, or_

MATCH_COLLATION = "Latin1_General_100_CI_AI"


def like_pattern(query: str) -> str:
    """Câu tìm -> mẫu LIKE (đ -> d, gộp khoảng trắng, thoát ký tự đặc biệt của LIKE)."""
    q = " ".join(query.split()).replace("đ", "d").replace("Đ", "D")
    q = q.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_").replace("[", r"\[")
    return f"%{q}%"


def matches(column: Any, query: str) -> ColumnElement[bool]:
    folded = func.replace(func.replace(column, "đ", "d"), "Đ", "D")
    return folded.collate(MATCH_COLLATION).like(like_pattern(query), escape="\\")


def matches_any(query: str, *columns: Any) -> ColumnElement[bool]:
    """Khớp ở ít nhất một cột."""
    return or_(*(matches(c, query) for c in columns))
