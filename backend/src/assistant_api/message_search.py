"""Tìm trong nội dung tin nhắn của sinh viên (ô "Tìm cuộc trò chuyện" ở thanh bên).

Không phân biệt hoa/thường, không phân biệt dấu: "dang ky" khớp "Đăng ký" (phần SQL: xem
`src/shared/text_search.py`).
Phía Python cắt đoạn trích quanh chỗ khớp bằng cùng quy tắc chuẩn hóa.
"""

import re
import unicodedata
from dataclasses import dataclass

BEFORE_CHARS = 40  # số ký tự giữ trước chỗ khớp
AFTER_CHARS = 90  # và sau chỗ khớp
_MARKDOWN = re.compile(r"[*_#`>]+")


def fold_char(ch: str) -> str:
    """Một ký tự -> một ký tự: bỏ dấu, chữ thường, đ -> d (giữ nguyên độ dài để dóng vị trí)."""
    if ch in "đĐ":
        return "d"
    return unicodedata.normalize("NFD", ch)[0].lower()


def fold(text: str) -> str:
    return "".join(fold_char(c) for c in text)


@dataclass(frozen=True)
class Snippet:
    before: str
    match: str
    after: str


def _clean(text: str) -> str:
    return " ".join(_MARKDOWN.sub("", text).split())


def snippet(text: str, query: str) -> Snippet:
    """Đoạn trích quanh lần khớp đầu tiên; thêm "…" khi bị cắt. Không tìm thấy -> đầu tin nhắn."""
    q = fold(" ".join(query.split()))
    # Gộp khoảng trắng (xuống dòng, nhiều dấu cách) để đoạn trích gọn trên một dòng
    flat = " ".join(text.split())
    at = fold(flat).find(q) if q else -1
    if at < 0:
        head = _clean(flat[: BEFORE_CHARS + AFTER_CHARS])
        return Snippet("", "", head + ("…" if len(flat) > BEFORE_CHARS + AFTER_CHARS else ""))
    start = max(0, at - BEFORE_CHARS)
    end = at + len(q) + AFTER_CHARS
    # Bỏ ký hiệu markdown TRƯỚC khi xét khoảng trắng sát chỗ khớp ("xét **học bổng**")
    before = _MARKDOWN.sub("", flat[start:at])
    after = _MARKDOWN.sub("", flat[at + len(q) : end])
    return Snippet(
        ("…" if start > 0 else "") + _clean(before) + (" " if before.endswith(" ") else ""),
        flat[at : at + len(q)],
        (" " if after.startswith(" ") else "") + _clean(after) + ("…" if end < len(flat) else ""),
    )
