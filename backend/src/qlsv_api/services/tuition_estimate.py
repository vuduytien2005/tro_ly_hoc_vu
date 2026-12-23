"""Học phí TẠM TÍNH cho học kỳ chưa có thông báo thu (bổ sung 23/12/2026).

Học phí chính thức nằm ở bảng `hoc_phi` (nhà trường nhập). Sinh viên đăng ký lớp của học kỳ tới
thì bảng đó chưa có dòng nào, nên ở đây chỉ ƯỚC TÍNH: số tín chỉ đang đăng ký × đơn giá. Không ghi
CSDL, không tính là khoản nợ; có dòng `hoc_phi` thì luôn dùng số chính thức.

Đơn giá: trường chỉ công bố công khai theo KHOẢNG (tùy khóa), nên giữ nguyên khoảng chứ không tự
chọn một con số. Mức năm học 2025-2026 theo Quyết định 2011/QĐ-TĐHHN ngày 03/7/2025, lấy qua trang
tổng hợp khoahoc.vietjack.com (xem 23/12/2026) — chưa đối chiếu được văn bản gốc. Mức 2026-2027
(Quyết định 2184/QĐ-TĐHHN ngày 05/5/2026) chưa tìm thấy bản công khai.
"""

from dataclasses import dataclass

from src.qlsv_api.schemas import TuitionEstimate
from src.qlsv_api.services.common import format_vnd


@dataclass(frozen=True)
class CreditRate:
    low: int
    high: int
    source: str


_IT_GROUP = CreditRate(
    506_800, 548_100, "mức thu năm học 2025-2026 của nhóm ngành Công nghệ thông tin"
)

# Khóa: nganh.ma_nganh. Ngành không có ở đây thì không ước tính.
CREDIT_RATES: dict[str, CreditRate] = {
    "CNPM": _IT_GROUP,
    "HTTT": _IT_GROUP,
    # Chưa tìm được mức của ngành này; dùng đơn giá mô phỏng sẵn có (script 12)
    "7850101": CreditRate(475_000, 475_000, "đơn giá mô phỏng của hệ thống"),
}


def _range(low: int, high: int) -> str:
    if low == high:
        return format_vnd(low)
    return f"{format_vnd(low).removesuffix(' đồng')}–{format_vnd(high)}"


def estimate(ma_nganh: str, tin_chi: int, ma_hoc_ky: str) -> TuitionEstimate | None:
    """Hàm thuần. None khi chưa đăng ký tín chỉ nào, ngành chưa có đơn giá, hoặc học kỳ phụ
    (HK3 có mức thu riêng)."""
    rate = CREDIT_RATES.get(ma_nganh)
    if rate is None or tin_chi <= 0 or ma_hoc_ky.endswith("HK3"):
        return None
    low, high = tin_chi * rate.low, tin_chi * rate.high
    return TuitionEstimate(
        tin_chi=tin_chi,
        don_gia_tu=rate.low,
        don_gia_den=rate.high,
        so_tien_tu=low,
        so_tien_den=high,
        can_cu=rate.source,
        thong_bao=(
            f"Học phí tạm tính học kỳ {ma_hoc_ky}: {tin_chi} tín chỉ × "
            f"{_range(rate.low, rate.high)}/tín chỉ = {_range(low, high)} (theo {rate.source}). "
            "Đây là số tham khảo, chưa phải thông báo thu: nhà trường sẽ thông báo số tiền chính "
            "thức và hạn nộp."
        ),
    )
