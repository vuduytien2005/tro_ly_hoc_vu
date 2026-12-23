"""Trang "Học tập của em": API /api/my/overview gọi thẳng các tool đọc (không qua LLM)."""

import respx
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from src.assistant_api.models import CongCu, LuotGoiCongCu, NguoiDung
from tests.assistant.conftest import login

PROFILE = {
    "ma_sv": "SV22001",
    "ho_ten": "Nguyễn Văn An",
    "email": "sv22001@truong.example",
    "ngay_sinh": "2004-01-01",
    "gioi_tinh": "nam",
    "lop": "22CNPM1",
    "ma_nganh": "CNPM",
    "nganh": "Công nghệ phần mềm",
    "khoa": "K22",
    "trang_thai": "dang_hoc",
}
TRANSCRIPT = {
    "ma_sv": "SV22001",
    "ma_hoc_ky": None,
    "ket_qua": [
        {
            "ma_hp": "IT004",
            "ten_hp": "Cơ sở dữ liệu",
            "tin_chi": 3,
            "hoc_ky": "2025-2026-HK1",
            "diem_qua_trinh": 3.0,
            "diem_thi": 3.0,
            "diem_tong_ket": 3.0,
            "diem_chu": "F",
            "diem_he_4": 0.0,
            "lan_hoc": 1,
            "dat": False,
        }
    ],
    "gpa_tich_luy": 2.5,
    "tin_chi_tich_luy": 20,
    "canh_bao_hoc_vu": False,
}
TUITION = {
    "ma_sv": "SV22001",
    "ma_hoc_ky": "2026-2027-HK1",
    "phai_nop": 9_000_000,
    "da_nop": 4_000_000,
    "con_no": 5_000_000,
    "han_nop": "2026-11-28",
    "trang_thai": "nop_mot_phan",
}


def test_overview_collects_sections_for_logged_in_student(
    client: TestClient, student: NguoiDung, db: Session, qlsv_mock: respx.MockRouter
) -> None:
    qlsv_mock.get("/internal/students/SV22001").respond(200, json=PROFILE)
    qlsv_mock.get("/internal/students/SV22001/transcript").respond(200, json=TRANSCRIPT)
    qlsv_mock.get("/internal/students/SV22001/tuition").respond(200, json=TUITION)
    qlsv_mock.get("/internal/students/SV22001/schedule").respond(
        500, json={"detail": "lỗi", "code": "LOI"}
    )
    r = client.get("/api/my/overview", headers=login(client, student.email))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["ho_so"]["lop"] == "22CNPM1"
    assert body["bang_diem"]["gpa_tich_luy"] == 2.5
    assert body["bang_diem"]["ket_qua"][0]["diem_chu"] == "F"
    assert body["hoc_phi"]["con_no"] == 5_000_000
    assert body["thoi_khoa_bieu"] is None
    assert "get_current_schedule" in body["nguon_loi"]
    db.expire_all()
    log = db.scalar(
        select(LuotGoiCongCu)
        .where(LuotGoiCongCu.ten_cong_cu == "get_transcript")
        .order_by(LuotGoiCongCu.id.desc())
    )
    # Quy tắc 1 + 3: ma_sv lấy từ tài khoản đăng nhập, lần gọi có nhật ký
    assert log.hoi_thoai_id is None and log.tham_so == {"ma_sv": "SV22001"}
    assert "Học tập của em" in (log.ly_do or "")


def test_overview_ignores_student_supplied_ma_sv(
    client: TestClient, student: NguoiDung, qlsv_mock: respx.MockRouter
) -> None:
    other = qlsv_mock.get("/internal/students/SV22002/transcript").respond(200, json=TRANSCRIPT)
    qlsv_mock.get("/internal/students/SV22001/transcript").respond(200, json=TRANSCRIPT)
    r = client.get("/api/my/overview?ma_sv=SV22002", headers=login(client, student.email))
    assert r.status_code == 200
    assert not other.called


def test_overview_skips_disabled_tool_without_calling(
    client: TestClient, student: NguoiDung, db: Session, qlsv_mock: respx.MockRouter
) -> None:
    db.execute(update(CongCu).where(CongCu.ten == "get_tuition_status").values(bat=False))
    db.commit()
    tuition_route = qlsv_mock.get("/internal/students/SV22001/tuition").respond(200, json=TUITION)
    r = client.get("/api/my/overview", headers=login(client, student.email))
    assert r.status_code == 200
    body = r.json()
    assert body["hoc_phi"] is None and "get_tuition_status" not in body["nguon_loi"]
    assert "get_tuition_status" in body["tam_dung"]
    assert not tuition_route.called  # quy tắc 6


def test_overview_requires_student(client: TestClient) -> None:
    assert client.get("/api/my/overview").status_code == 401


def test_overview_semester_goes_to_semester_tools_only(
    client: TestClient, student: NguoiDung, qlsv_mock: respx.MockRouter
) -> None:
    tuition = qlsv_mock.get(
        "/internal/students/SV22001/tuition", params={"ma_hoc_ky": "2026-2027-HK2"}
    ).respond(200, json={**TUITION, "ma_hoc_ky": "2026-2027-HK2"})
    transcript = qlsv_mock.get("/internal/students/SV22001/transcript").respond(
        200, json=TRANSCRIPT
    )
    r = client.get("/api/my/overview?ma_hoc_ky=2026-2027-HK2", headers=login(client, student.email))
    assert r.status_code == 200, r.text
    assert tuition.called and r.json()["hoc_phi"]["hoc_ky"] == "2026-2027-HK2"
    # Bảng điểm luôn toàn khóa: không gửi ma_hoc_ky
    assert "ma_hoc_ky" not in str(transcript.calls.last.request.url)


def test_overview_semester_without_data_is_not_an_error(
    client: TestClient, student: NguoiDung, qlsv_mock: respx.MockRouter
) -> None:
    qlsv_mock.get("/internal/students/SV22001/tuition").respond(
        404, json={"detail": "Chưa có thông tin học phí.", "code": "HOC_PHI_KHONG_TON_TAI"}
    )
    r = client.get("/api/my/overview?ma_hoc_ky=2027-2028-HK1", headers=login(client, student.email))
    body = r.json()
    assert body["hoc_phi"] is None
    assert "get_tuition_status" in body["khong_co_du_lieu"]
    assert "get_tuition_status" not in body["nguon_loi"]


def test_overview_rejects_malformed_semester(client: TestClient, student: NguoiDung) -> None:
    r = client.get("/api/my/overview?ma_hoc_ky=HK1'--", headers=login(client, student.email))
    assert r.status_code == 422


def _schedule(ma_hoc_ky: str, lop: list[dict]) -> dict:
    return {"ma_sv": "SV22001", "ma_hoc_ky": ma_hoc_ky, "lop": lop, "tong_tin_chi": 3 * len(lop)}


IT001 = {
    "ma_lop": "IT001.01",
    "ten_hp": "Nhập môn lập trình",
    "tin_chi": 3,
    "thu": 2,
    "tiet_bat_dau": 1,
    "tiet_ket_thuc": 3,
    "phong": "C1.101",
    "giang_vien": "ThS. Lâm Văn Đức",
}


def test_overview_includes_upcoming_semester_schedule(
    client: TestClient, student: NguoiDung, qlsv_mock: respx.MockRouter
) -> None:
    """Sửa 30/11/2026: lớp vừa đăng ký thuộc kỳ đang mở đăng ký (kỳ sau) -> trang phải thấy."""

    def schedule(request):  # type: ignore[no-untyped-def]
        code = request.url.params.get("ma_hoc_ky")
        if code == "2026-2027-HK2":
            return respx.MockResponse(200, json=_schedule(code, [IT001]))
        return respx.MockResponse(200, json=_schedule("2026-2027-HK1", []))

    route = qlsv_mock.get("/internal/students/SV22001/schedule").mock(side_effect=schedule)
    qlsv_mock.get(
        "/internal/students/SV22001/tuition", params={"ma_hoc_ky": "2026-2027-HK2"}
    ).respond(
        200,
        json={
            **TUITION,
            "ma_hoc_ky": "2026-2027-HK2",
            "con_no": 0,
            "han_nop": None,
            "trang_thai": "tam_tinh",
            "tam_tinh": {"tin_chi": 3, "so_tien_tu": 1, "so_tien_den": 2, "thong_bao": "x"},
        },
    )
    headers = login(client, student.email)
    body = client.get("/api/my/overview", headers=headers).json()
    assert body["thoi_khoa_bieu"]["lop"] == []
    assert body["hoc_phi_ky_toi"]["tam_tinh"]["tin_chi"] == 3
    upcoming = body["thoi_khoa_bieu_ky_toi"]
    assert upcoming["hoc_ky"] == "2026-2027-HK2"
    assert [c["ma_lop"] for c in upcoming["lop"]] == ["IT001.01"]
    assert route.call_count == 2

    # Chọn kỳ cụ thể: không gọi thêm
    picked = client.get("/api/my/overview?ma_hoc_ky=2026-2027-HK2", headers=headers).json()
    assert picked["thoi_khoa_bieu_ky_toi"] is None and route.call_count == 3


def test_next_semester() -> None:
    from src.assistant_api.routers.my_requests import next_semester

    assert next_semester("2026-2027-HK1") == "2026-2027-HK2"
    assert next_semester("2026-2027-HK2") == "2027-2028-HK1"
    assert next_semester("2026-2027-HK3") is None
