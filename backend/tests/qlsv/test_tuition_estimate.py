"""Học phí tạm tính: hàm thuần + luồng đăng ký / hủy trên CSDL (rollback)."""

from fastapi.testclient import TestClient

from src.qlsv_api.services.tuition_estimate import estimate

HK2 = "2026-2027-HK2"


def test_estimate_keeps_the_published_range() -> None:
    e = estimate("CNPM", 3, HK2)
    assert e is not None
    assert (e.so_tien_tu, e.so_tien_den) == (1_520_400, 1_644_300)
    assert "3 tín chỉ × 506.800–548.100 đồng/tín chỉ = 1.520.400–1.644.300 đồng" in e.thong_bao


def test_estimate_single_rate_is_marked_simulated() -> None:
    e = estimate("7850101", 18, HK2)
    assert e is not None and e.so_tien_tu == e.so_tien_den == 8_550_000
    assert "= 8.550.000 đồng" in e.thong_bao and "mô phỏng" in e.thong_bao


def test_no_estimate_without_credits_rate_or_in_summer_term() -> None:
    assert estimate("CNPM", 0, HK2) is None
    assert estimate("LUAT", 3, HK2) is None
    assert estimate("CNPM", 3, "2026-2027-HK3") is None


def test_estimate_follows_registration_and_cancel(client: TestClient) -> None:
    url = "/internal/students/SV22001"
    params = {"ma_hoc_ky": HK2}
    before = client.get(f"{url}/tuition", params=params)
    credits = before.json()["tam_tinh"]["tin_chi"] if before.status_code == 200 else 0

    r = client.post(f"{url}/registrations", json={"ma_lop": "IT004.02"}).json()
    fee = client.get(f"{url}/tuition", params=params).json()
    assert fee["trang_thai"] == "tam_tinh" and fee["con_no"] == 0 and fee["han_nop"] is None
    assert fee["tam_tinh"]["tin_chi"] == credits + r["tin_chi"]
    assert r["hoc_phi_tam_tinh"] == fee["tam_tinh"]

    client.delete(f"{url}/registrations/IT004.02")
    after = client.get(f"{url}/tuition", params=params)
    assert after.status_code == before.status_code
    # Học kỳ đã có thông báo thu: vẫn là số chính thức
    current = client.get(f"{url}/tuition").json()
    assert current["trang_thai"] == "da_nop" and current["tam_tinh"] is None
