"""Phát hiện văn bản thay thế / chồng lấn khoảng khóa (assistant_api/document_versions.py)."""

from dataclasses import dataclass
from datetime import date

import pytest

from src.assistant_api.document_versions import (
    cohort_label,
    content_similarity,
    find_conflicts,
    find_versions,
    is_newer,
    normalize_name,
    shared_range,
    shingles,
)

NAME = "Quy chế đào tạo trình độ đại học"


@dataclass
class Doc:
    id: int
    phien_ban: str
    ap_dung_tu_khoa: int | None = None
    ap_dung_den_khoa: int | None = None
    ten: str = NAME
    loai: str = "quy_che"


def check(docs: list[Doc], phien_ban: str, tu: int | None, den: int | None, **kw: str):  # noqa: ANN201
    return find_versions(
        docs,
        ten=kw.get("ten", NAME),
        loai=kw.get("loai", "quy_che"),
        phien_ban=phien_ban,
        tu=tu,
        den=den,
    )


@pytest.mark.parametrize(
    ("tu", "den", "label"),
    [(None, None, "mọi khóa"), (22, None, "từ K22"), (None, 24, "đến K24"), (22, 24, "K22–K24"),
     (23, 23, "K23")],
)  # fmt: skip
def test_cohort_label(tu: int | None, den: int | None, label: str) -> None:
    assert cohort_label(tu, den) == label


def test_shared_range() -> None:
    assert shared_range((None, None), (None, None)) == (None, None)
    assert shared_range((None, None), (25, None)) == (25, None)
    assert shared_range((20, 24), (22, 30)) == (22, 24)
    assert shared_range((20, 24), (25, None)) is None


def test_normalize_name() -> None:
    assert normalize_name("  Quy CHẾ   đào tạo ") == normalize_name("quy chế đào tạo")


def test_new_version_from_k25_suggests_capping_old_one() -> None:
    replaced, overlaps = check([Doc(1, "2021")], "2025", 25, None)
    assert replaced is None
    (o,) = overlaps
    assert o.document.id == 1 and o.khoa_chung == "từ K25"
    assert o.sua_de_xuat == {"ap_dung_tu_khoa": None, "ap_dung_den_khoa": 24}
    assert "đến K24" in o.goi_y and "từ K25" in o.goi_y


def test_older_version_uploaded_later_suggests_trimming_start() -> None:
    _, (o,) = check([Doc(1, "2025", 25, None)], "2021", None, 26)
    assert o.sua_de_xuat == {"ap_dung_tu_khoa": 27, "ap_dung_den_khoa": None}


def test_no_cohort_range_on_new_version_cannot_auto_fix() -> None:
    _, (o,) = check([Doc(1, "2021")], "2025", None, None)
    assert o.sua_de_xuat is None
    assert o.khoa_chung == "mọi khóa" and "đặt khoảng khóa" in o.goi_y


def test_disjoint_ranges_same_version_and_other_documents() -> None:
    docs = [
        Doc(1, "2021", None, 24),  # không giao với bản từ K25
        Doc(2, "2025"),  # cùng phiên bản -> thay thế
        Doc(3, "2019", ten="Quy định học phí"),  # văn bản khác
        Doc(4, "2020", loai="huong_dan"),  # loại khác
        Doc(5, "2023", ten="  quy CHẾ đào tạo trình độ   đại học"),  # tên trùng sau chuẩn hóa
    ]
    replaced, overlaps = check(docs, " 2025 ", 25, None)
    assert replaced is not None and replaced.id == 2
    assert [o.document.id for o in overlaps] == [5]


# ----- So khớp nội dung -------------------------------------------------------
BODY = (
    "Điều 9. Học lại. Sinh viên có học phần bắt buộc bị điểm F phải đăng ký học lại học phần "
    "đó ở các học kỳ tiếp theo cho đến khi đạt điểm A, B, C hoặc D. Điều 10. Thôi học. Sinh viên "
    "bị buộc thôi học khi có số tín chỉ nợ đọng vượt quá quy định của trường trong hai "
    "học kỳ liên tiếp."
)
OTHER = (
    "Quy định học phí. Sinh viên nộp học phí theo số tín chỉ đăng ký trong học kỳ, hạn nộp do "
    "phòng tài chính thông báo; quá hạn không nộp sẽ bị khóa tài khoản đăng ký học phần."
)


@dataclass
class Full(Doc):
    ngay_hieu_luc: date | None = None


def test_content_similarity() -> None:
    a, b = shingles(BODY), shingles(BODY.replace("hai học kỳ", "ba học kỳ"))
    assert content_similarity(a, a) == 1.0
    assert 0.6 < content_similarity(a, b) < 1.0
    assert content_similarity(a, shingles(OTHER)) < 0.2
    assert content_similarity(a, set()) == 0.0
    assert shingles("Điều 1") == {("điều", "1")}


def test_renamed_document_detected_by_content() -> None:
    old = Full(1, "2021", ten="Quy chế đào tạo")
    new = Full(2, "2025", 25, None, ten="Quy chế học vụ (sửa đổi)")
    fee = Full(3, "2024", ten="Quy định học phí", loai="quy_dinh")
    texts = {1: BODY, 2: BODY + " Điều 11. Bổ sung mới.", 3: OTHER}
    (c,) = find_conflicts([old, new, fee], texts)
    assert (c.newer.id, c.older.id, c.reason) == (2, 1, "noi_dung")
    assert c.similarity >= 0.6
    assert c.overlap.sua_de_xuat == {"ap_dung_tu_khoa": None, "ap_dung_den_khoa": 24}


def test_same_name_conflict_and_disjoint_ranges() -> None:
    a = Full(5, "2023", ngay_hieu_luc=date(2023, 8, 1))
    b = Full(4, "2025", 25, None, ngay_hieu_luc=date(2025, 8, 1))  # nạp trước nhưng hiệu lực sau
    (c,) = find_conflicts([a, b], {})
    assert (c.newer.id, c.reason, c.similarity) == (4, "trung_ten", 0.0)
    assert not find_conflicts([Full(1, "2021", None, 24), Full(2, "2025", 25)], {1: BODY, 2: BODY})


def test_is_newer_falls_back_to_upload_order() -> None:
    assert is_newer(Full(2, "x"), Full(1, "y"))
    assert is_newer(
        Full(1, "x", ngay_hieu_luc=date(2025, 1, 1)), Full(2, "y", ngay_hieu_luc=date(2021, 1, 1))
    )
