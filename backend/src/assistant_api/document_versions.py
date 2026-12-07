"""Phát hiện văn bản thay thế khi nạp quy chế (bổ sung 07/12/2026).

Vấn đề: tải lên "Quy chế đào tạo" bản 2025 trong khi bản 2021 vẫn còn, mà quên đặt khoảng khóa
áp dụng -> cả hai bản cùng áp dụng cho mọi khóa, bộ truy xuất trả đoạn của CẢ hai phiên bản và trợ
lý có thể trích dẫn quy định cũ. Lọc phiên bản theo khóa (rag/retriever.py) chỉ đúng khi khoảng
khóa của các phiên bản KHÔNG giao nhau.

Module này so bản sắp tải lên với các văn bản đã có:
- cùng tên (bỏ qua hoa/thường, khoảng trắng thừa) + cùng loại + cùng phiên bản -> sẽ THAY THẾ;
- cùng tên + cùng loại + KHÁC phiên bản + khoảng khóa giao nhau -> CHỒNG LẤN, kèm gợi ý sửa khoảng
  khóa của bản cũ (vd bản mới từ K25 -> bản cũ đến K24).
Chỉ so tên trùng sau chuẩn hóa (không so tên gần giống); ngày hiệu lực chỉ nhắc trong gợi ý.
"""

import re
import unicodedata
from dataclasses import dataclass
from typing import Any, Protocol

MIN_KHOA = 0
MAX_KHOA = 99


class DocumentLike(Protocol):
    id: int
    ten: str
    loai: str
    phien_ban: str
    ap_dung_tu_khoa: int | None
    ap_dung_den_khoa: int | None


def normalize_name(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def cohort_label(tu: int | None, den: int | None) -> str:
    if tu is None and den is None:
        return "mọi khóa"
    if tu is None:
        return f"đến K{den}"
    if den is None:
        return f"từ K{tu}"
    return f"K{tu}" if tu == den else f"K{tu}–K{den}"


def _bounds(tu: int | None, den: int | None) -> tuple[int, int]:
    return (MIN_KHOA if tu is None else tu, MAX_KHOA if den is None else den)


def shared_range(
    a: tuple[int | None, int | None], b: tuple[int | None, int | None]
) -> tuple[int | None, int | None] | None:
    """Khoảng khóa chung của hai văn bản (None ở một đầu = không giới hạn); None = không giao."""
    (a_lo, a_hi), (b_lo, b_hi) = _bounds(*a), _bounds(*b)
    lo, hi = max(a_lo, b_lo), min(a_hi, b_hi)
    if lo > hi:
        return None
    unbounded_lo = a[0] is None and b[0] is None
    unbounded_hi = a[1] is None and b[1] is None
    return (None if unbounded_lo else lo, None if unbounded_hi else hi)


@dataclass
class Overlap:
    document: Any  # VanBan
    khoa_chung: str
    goi_y: str
    # Khoảng khóa đề xuất cho BẢN CŨ (cả hai đầu); None = không tự đề xuất được
    sua_de_xuat: dict[str, int | None] | None


def suggest(old: DocumentLike, new_tu: int | None, new_den: int | None) -> Overlap:
    common = shared_range((old.ap_dung_tu_khoa, old.ap_dung_den_khoa), (new_tu, new_den))
    label = cohort_label(*common) if common else ""
    old_tu, old_den = old.ap_dung_tu_khoa, old.ap_dung_den_khoa
    # Bản mới áp dụng cho các khóa SAU bản cũ -> cắt đuôi bản cũ
    if new_tu is not None and (old_tu is None or old_tu < new_tu):
        fix = {"ap_dung_tu_khoa": old_tu, "ap_dung_den_khoa": new_tu - 1}
        text = (
            f"Bản {old.phien_ban} hiện áp dụng {cohort_label(old_tu, old_den)}. Nên giới hạn "
            f"bản {old.phien_ban} {cohort_label(old_tu, new_tu - 1)} để bản mới thay thế "
            f"từ K{new_tu}."
        )
        return Overlap(old, label, text, fix)
    # Bản mới là bản CŨ HƠN tải lên sau (áp dụng cho các khóa trước) -> cắt đầu bản đang có
    if new_den is not None and (old_den is None or old_den > new_den):
        fix = {"ap_dung_tu_khoa": new_den + 1, "ap_dung_den_khoa": old_den}
        text = (
            f"Bản {old.phien_ban} hiện áp dụng {cohort_label(old_tu, old_den)}. Nên giới hạn "
            f"bản {old.phien_ban} {cohort_label(new_den + 1, old_den)} vì bản đang tải lên áp "
            f"dụng {cohort_label(new_tu, new_den)}."
        )
        return Overlap(old, label, text, fix)
    text = (
        f"Bản {old.phien_ban} và bản đang tải lên cùng áp dụng cho {label}: trợ lý có thể trích "
        "dẫn cả hai phiên bản. Hãy đặt khoảng khóa (và ngày hiệu lực) cho bản đang tải lên."
    )
    return Overlap(old, label, text, None)


def find_versions(
    documents: list[Any],
    *,
    ten: str,
    loai: str,
    phien_ban: str,
    tu: int | None,
    den: int | None,
) -> tuple[Any | None, list[Overlap]]:
    """(văn bản sẽ bị thay thế hoặc None, các phiên bản khác có khoảng khóa giao nhau)."""
    name, version = normalize_name(ten), normalize_name(phien_ban)
    replaced = None
    overlaps: list[Overlap] = []
    for doc in documents:
        if doc.loai != loai or normalize_name(doc.ten) != name:
            continue
        if normalize_name(doc.phien_ban) == version:
            replaced = doc
            continue
        if shared_range((doc.ap_dung_tu_khoa, doc.ap_dung_den_khoa), (tu, den)) is not None:
            overlaps.append(suggest(doc, tu, den))
    return replaced, overlaps


# =============================================================================
# So khớp NỘI DUNG (bổ sung 07/12/2026): nhận ra văn bản đổi tên / đã nạp từ trước
# =============================================================================
# Đo trên CSDL dev (cụm 5 từ, tỉ lệ trên văn bản ngắn hơn): Quy chế 2021 vs 2023 = 0,86;
# Quy định HUNRE 2025 vs Thông tư 08/2021 (liên quan, không thay thế) = 0,31; cặp khác <= 0,19.
SHINGLE_WORDS = 5
SIMILARITY_THRESHOLD = 0.6
WORD_RE = re.compile(r"\w+")


def shingles(text: str, size: int = SHINGLE_WORDS) -> set[tuple[str, ...]]:
    words = WORD_RE.findall(unicodedata.normalize("NFC", text).casefold())
    if len(words) < size:
        return {tuple(words)} if words else set()
    return {tuple(words[i : i + size]) for i in range(len(words) - size + 1)}


def content_similarity(a: set[tuple[str, ...]], b: set[tuple[str, ...]]) -> float:
    """Tỉ lệ cụm từ trùng, tính trên văn bản NGẮN hơn (bản sửa đổi thêm/bớt vài Điều vẫn cao)."""
    if not a or not b:
        return 0.0
    return len(a & b) / min(len(a), len(b))


@dataclass
class Conflict:
    newer: Any
    older: Any
    reason: str  # trung_ten | noi_dung
    similarity: float
    overlap: Overlap  # gợi ý sửa khoảng khóa cho bản CŨ


def is_newer(a: Any, b: Any) -> bool:
    """a mới hơn b? Theo ngày hiệu lực khi cả hai có, không thì văn bản nạp sau (id lớn hơn)."""
    dated = a.ngay_hieu_luc is not None and b.ngay_hieu_luc is not None
    if dated and a.ngay_hieu_luc != b.ngay_hieu_luc:
        return bool(a.ngay_hieu_luc > b.ngay_hieu_luc)
    return bool(a.id > b.id)


def find_conflicts(documents: list[Any], texts: dict[int, str]) -> list[Conflict]:
    """Mọi cặp văn bản trùng tên (cùng loại) HOẶC nội dung giống >= ngưỡng, có khoảng khóa giao."""
    grams = {doc.id: shingles(texts.get(doc.id, "")) for doc in documents}
    conflicts: list[Conflict] = []
    for i, a in enumerate(documents):
        for b in documents[i + 1 :]:
            range_a = (a.ap_dung_tu_khoa, a.ap_dung_den_khoa)
            if shared_range(range_a, (b.ap_dung_tu_khoa, b.ap_dung_den_khoa)) is None:
                continue
            similarity = content_similarity(grams[a.id], grams[b.id])
            same_name = a.loai == b.loai and normalize_name(a.ten) == normalize_name(b.ten)
            if not same_name and similarity < SIMILARITY_THRESHOLD:
                continue
            newer, older = (a, b) if is_newer(a, b) else (b, a)
            conflicts.append(
                Conflict(
                    newer=newer,
                    older=older,
                    reason="trung_ten" if same_name else "noi_dung",
                    similarity=round(similarity, 2),
                    overlap=suggest(older, newer.ap_dung_tu_khoa, newer.ap_dung_den_khoa),
                )
            )
    conflicts.sort(key=lambda c: c.similarity, reverse=True)
    return conflicts
