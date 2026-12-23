"""Quản lý lớp học phần trên qlsv_api (AD-12): mở / sửa / đóng lớp, môn thiếu lớp.
Chạy trên CSDL thật, rollback cuối mỗi test (tests/qlsv/conftest.py). DEMO_NOW: mở đăng ký
2026-2027-HK2."""

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.qlsv_api.models import DangKyHocPhan, SinhVien
from src.qlsv_api.repositories import sections as section_repo
from src.qlsv_api.services.section_admin_service import (
    candidate_slots,
    next_section_code,
    overlaps,
    periods_for,
    rank_rooms,
    requested_courses,
    semester_number,
)
from src.shared.security import INTERNAL_TOKEN_HEADER

HK = "2026-2027-HK2"
# Phòng / giờ chắc chắn trống trong dữ liệu mẫu
NEW: dict[str, Any] = {
    "ma_lop": " se101.91 ",
    "ma_hp": "SE101",
    "ma_hoc_ky": HK,
    "giang_vien": "ThS. Kiểm Thử",
    "si_so_toi_da": 40,
    "thu": 8,
    "tiet_bat_dau": 11,
    "tiet_ket_thuc": 13,
    "phong": "zz.901",
}


def _create(client: TestClient, **override: Any) -> dict[str, Any]:
    r = client.post("/internal/course-sections", json={**NEW, **override})
    assert r.status_code == 201, r.text
    return r.json()


# ----- Hàm thuần -------------------------------------------------------------
def test_semester_number() -> None:
    assert semester_number("2026-2027-HK1", 2026) == 1
    assert semester_number("2026-2027-HK2", 2026) == 2
    assert semester_number("2026-2027-HK2", 2022) == 10
    assert semester_number("2025-2026-HK2", 2026) is None  # trước khi nhập học
    assert semester_number("2026-HE", 2026) is None


def test_next_section_code() -> None:
    assert next_section_code("IT004", []) == "IT004.01"
    assert (
        next_section_code("IT004", ["IT004.01", "IT004.03", "IT0045.07", "IT004.X"]) == "IT004.04"
    )


# ----- API -------------------------------------------------------------------
def test_requires_internal_token(client: TestClient) -> None:
    r = client.get("/internal/course-sections/admin", headers={INTERNAL_TOKEN_HEADER: "sai"})
    assert r.status_code == 401
    r = client.post("/internal/course-sections", json=NEW, headers={INTERNAL_TOKEN_HEADER: "sai"})
    assert r.status_code == 401


def test_list_defaults_to_open_semester(client: TestClient) -> None:
    body = client.get("/internal/course-sections/admin").json()
    assert body["hoc_ky"]["ma_hoc_ky"] == HK
    assert body["tong"] == len(body["lop"]) > 0
    assert all(s["hoc_ky"] == HK for s in body["lop"])
    assert any(s["ma_lop"] == "IT004.02" for s in body["lop"])
    courses = client.get("/internal/courses").json()
    assert any(c["ma_hp"] == "SE101" and c["tin_chi"] > 0 for c in courses)


def test_create_then_visible_to_students(client: TestClient) -> None:
    lop = _create(client)
    assert lop["ma_lop"] == "SE101.91"  # chuẩn hóa chữ hoa, bỏ khoảng trắng
    assert lop["phong"] == "ZZ.901"
    assert lop["da_dang_ky"] == 0 and lop["con_trong"] == 40
    # Tra cứu của sinh viên / MCP thấy ngay
    found = client.get("/internal/course-sections", params={"q": "SE101.91"}).json()
    assert [s["ma_lop"] for s in found] == ["SE101.91"]


def test_create_rejects_bad_data(client: TestClient) -> None:
    r = client.post("/internal/course-sections", json={**NEW, "ma_lop": "IT004.02"})
    assert r.status_code == 409 and r.json()["code"] == "MA_LOP_DA_TON_TAI"
    r = client.post("/internal/course-sections", json={**NEW, "ma_hp": "KHONGCO"})
    assert r.status_code == 404 and r.json()["code"] == "HP_KHONG_TON_TAI"
    r = client.post(
        "/internal/course-sections", json={**NEW, "tiet_bat_dau": 9, "tiet_ket_thuc": 3}
    )
    assert r.status_code == 422 and r.json()["code"] == "TIET_KHONG_HOP_LE"
    r = client.post("/internal/course-sections", json={**NEW, "thu": 9})
    assert r.status_code == 422
    r = client.post("/internal/course-sections", json={**NEW, "ma_hoc_ky": "2023-2024-HK1"})
    assert r.status_code == 409 and r.json()["code"] == "HOC_KY_DA_KET_THUC"


def test_room_clash(client: TestClient) -> None:
    _create(client)
    # Cùng phòng, cùng thứ, tiết giao nhau (12-14 giao 11-13)
    r = client.post(
        "/internal/course-sections",
        json={**NEW, "ma_lop": "SE101.92", "tiet_bat_dau": 12, "tiet_ket_thuc": 14},
    )
    assert r.status_code == 409 and r.json()["code"] == "TRUNG_PHONG"
    assert "SE101.91" in r.json()["detail"]
    # Liền kề (tiết 14-15) thì được
    _create(client, ma_lop="SE101.92", tiet_bat_dau=14, tiet_ket_thuc=15)


def test_update(client: TestClient) -> None:
    _create(client)
    r = client.patch(
        "/internal/course-sections/se101.91",
        json={"giang_vien": "TS. Mới", "si_so_toi_da": 45, "thu": 7},
    )
    assert r.status_code == 200, r.text
    lop = r.json()
    assert (lop["giang_vien"], lop["si_so_toi_da"], lop["thu"]) == ("TS. Mới", 45, 7)
    r = client.patch("/internal/course-sections/SE101.91", json={})
    assert r.status_code == 422
    r = client.patch("/internal/course-sections/KHONGCO.01", json={"si_so_toi_da": 5})
    assert r.status_code == 404 and r.json()["code"] == "LOP_KHONG_TON_TAI"


def test_update_section_with_registrations(client: TestClient) -> None:
    """Lớp đông nhất của học kỳ (dữ liệu mẫu luôn có lớp đã có người đăng ký)."""
    lop = max(
        client.get("/internal/course-sections/admin").json()["lop"], key=lambda s: s["da_dang_ky"]
    )
    code, registered = lop["ma_lop"], lop["da_dang_ky"]
    assert registered > 0
    if registered > 1:
        r = client.patch(f"/internal/course-sections/{code}", json={"si_so_toi_da": registered - 1})
        assert r.status_code == 409 and r.json()["code"] == "SI_SO_NHO_HON_DANG_KY"
    r = client.patch(f"/internal/course-sections/{code}", json={"thu": 2 if lop["thu"] != 2 else 3})
    assert r.status_code == 409 and r.json()["code"] == "LOP_DA_CO_DANG_KY"
    # Đổi giảng viên vẫn được
    r = client.patch(f"/internal/course-sections/{code}", json={"giang_vien": "TS. Thay Thế"})
    assert r.status_code == 200
    r = client.delete(f"/internal/course-sections/{code}")
    assert r.status_code == 409 and r.json()["code"] == "LOP_DA_CO_DANG_KY"


def test_delete_empty_section(client: TestClient) -> None:
    _create(client)
    assert client.delete("/internal/course-sections/SE101.91").status_code == 204
    assert client.delete("/internal/course-sections/SE101.91").status_code == 404


def test_missing_courses(client: TestClient) -> None:
    body = client.get("/internal/course-sections/missing").json()
    assert body["hoc_ky"]["ma_hoc_ky"] == HK
    assert body["tong"] == len(body["hoc_phan"]) > 0
    counts = [r["so_sv_can"] for r in body["hoc_phan"]]
    assert counts == sorted(counts, reverse=True)
    open_courses = {s["ma_hp"] for s in client.get("/internal/course-sections/admin").json()["lop"]}
    row = body["hoc_phan"][0]
    assert row["ma_hp"] not in open_courses
    assert row["so_sv_can"] >= len(row["sinh_vien_mau"]) > 0
    assert row["goi_y_ma_lop"].startswith(row["ma_hp"] + ".")

    # Mở lớp theo gợi ý -> môn biến khỏi danh sách
    _create(client, ma_lop=row["goi_y_ma_lop"], ma_hp=row["ma_hp"])
    after = client.get("/internal/course-sections/missing").json()
    assert row["ma_hp"] not in {r["ma_hp"] for r in after["hoc_phan"]}
    assert after["tong"] == body["tong"] - 1


def test_missing_lists_courses_it_unlocks(client: TestClient, db: Session) -> None:
    """la_tien_quyet_cua chỉ chứa học phần thật sự yêu cầu môn này là tiên quyết."""
    prereqs = section_repo.dependents_by_prerequisite(db)
    code_of = {h.id: h.ma_hp for h in section_repo.list_courses(db)}
    id_of = {v: k for k, v in code_of.items()}
    rows = client.get("/internal/course-sections/missing").json()["hoc_phan"]
    assert any(r["la_tien_quyet_cua"] for r in rows)  # dữ liệu mẫu có chuỗi tiên quyết
    for r in rows:
        allowed = {code_of[d] for d in prereqs.get(id_of[r["ma_hp"]], set())}
        assert set(r["la_tien_quyet_cua"]) <= allowed
        assert r["la_tien_quyet_cua"] == sorted(r["la_tien_quyet_cua"])


# ----- Danh sách sinh viên của lớp / gợi ý lịch trống (bổ sung 30/11/2026) ----
def test_slot_helpers() -> None:
    assert overlaps((2, 1, 3), (2, 3, 5)) and not overlaps((2, 1, 3), (2, 4, 6))
    assert not overlaps((2, 1, 3), (3, 1, 3))
    assert periods_for(3) == 3 and periods_for(1) == 2 and periods_for(8) == 5
    slots = candidate_slots(3)
    assert (2, 1, 3) in slots and (7, 10, 12) in slots and all(s[0] != 8 for s in slots)
    assert all(kt <= 12 for _, _, kt in candidate_slots(5))
    usage = [("B1", 1), ("A1", 2), ("A1", 3), ("C1", 9)]
    assert rank_rooms(usage, 9) == ["C1", "A1", "B1"]


def test_section_roster(client: TestClient) -> None:
    lop = max(
        client.get("/internal/course-sections/admin").json()["lop"], key=lambda s: s["da_dang_ky"]
    )
    body = client.get(f"/internal/course-sections/{lop['ma_lop'].lower()}/students").json()
    assert body["lop"]["ma_lop"] == lop["ma_lop"]
    assert len(body["sinh_vien"]) == lop["da_dang_ky"] > 0
    first = body["sinh_vien"][0]
    assert first["ma_sv"] and first["ho_ten"] and first["khoa"].startswith("K")
    assert first["thoi_gian_dang_ky"].endswith("+07:00")
    r = client.get("/internal/course-sections/KHONGCO.01/students")
    assert r.status_code == 404


def test_suggest_slot_is_free_and_ranked(client: TestClient) -> None:
    body = client.get("/internal/course-sections/suggest-slot", params={"ma_hp": "it002"}).json()
    assert body["ma_hp"] == "IT002" and body["ma_hoc_ky"] == HK
    assert 0 < len(body["goi_y"]) <= 3
    keys = [(g["so_sv_trung_lich"], g["so_sv_co_the_trung"]) for g in body["goi_y"]]
    assert keys == sorted(keys)
    # Mở lớp đúng gợi ý đầu tiên -> không bị qlsv báo trùng phòng
    g = body["goi_y"][0]
    assert g["tiet_ket_thuc"] - g["tiet_bat_dau"] + 1 == body["so_tiet"]
    _create(
        client,
        ma_lop="IT002.91",
        ma_hp="IT002",
        thu=g["thu"],
        tiet_bat_dau=g["tiet_bat_dau"],
        tiet_ket_thuc=g["tiet_ket_thuc"],
        phong=g["phong"],
    )
    # Gợi ý lại không đưa lại đúng phòng + giờ vừa dùng
    again = client.get("/internal/course-sections/suggest-slot", params={"ma_hp": "IT002"}).json()
    assert all(
        (x["thu"], x["tiet_bat_dau"], x["phong"]) != (g["thu"], g["tiet_bat_dau"], g["phong"])
        for x in again["goi_y"]
    )
    r = client.get("/internal/course-sections/suggest-slot", params={"ma_hp": "KHONGCO"})
    assert r.status_code == 404


def test_suggest_slot_avoids_registered_timetable(client: TestClient, db: Session) -> None:
    """Mọi SV cần IT002 bận Thứ 2 tiết 1-3 (đã đăng ký lớp khác) -> giờ đó bị đếm trùng lịch."""
    need = next(
        r
        for r in client.get("/internal/course-sections/missing").json()["hoc_phan"]
        if r["ma_hp"] == "IT002"
    )
    busy = _create(client, ma_lop="SE101.93", thu=2, tiet_bat_dau=1, tiet_ket_thuc=3)
    lop_id = section_repo.get_by_ma_lop(db, busy["ma_lop"]).id  # type: ignore[union-attr]
    for code in need["sinh_vien_mau"]:
        sv = db.scalar(select(SinhVien).where(SinhVien.ma_sv == code))
        db.add(DangKyHocPhan(sinh_vien_id=sv.id, lop_hoc_phan_id=lop_id))  # type: ignore[union-attr]
    db.flush()

    goi_y = client.get("/internal/course-sections/suggest-slot", params={"ma_hp": "IT002"}).json()[
        "goi_y"
    ]
    assert goi_y[0]["so_sv_trung_lich"] == 0
    assert all((g["thu"], g["tiet_bat_dau"]) != (2, 1) for g in goi_y)


# ----- Đề nghị mở lớp (bổ sung 30/11/2026) ------------------------------------
def test_requested_courses() -> None:
    known = {"SE102", "IT002", "KĐHH103"}
    assert requested_courses("Đề nghị Phòng Đào tạo mở thêm lớp SE102 học kỳ này", known) == {
        "SE102"
    }
    assert requested_courses("Xin mở lớp kđhh103 và IT002 ạ", known) == {"KĐHH103", "IT002"}
    assert requested_courses("Môn SE102 học mấy tín chỉ?", known) == set()  # không đề nghị mở lớp
    assert requested_courses("Mở thêm lớp K22 được không", known) == set()  # không phải mã HP


def _ask_staff(client: TestClient, ma_sv: str, text: str, phong_ban: str = "dao_tao") -> str:
    r = client.post(
        f"/internal/students/{ma_sv}/requests",
        json={
            "loai_don": "hoi_dap",
            "noi_dung": {"cau_hoi": text, "phong_ban": phong_ban},
            "tao_boi": "tro_ly_ai",
        },
    )
    assert r.status_code in (200, 201), r.text
    return str(r.json()["ma_don"])


def test_class_request_counted_then_answered_when_opened(client: TestClient) -> None:
    need = next(
        r
        for r in client.get("/internal/course-sections/missing").json()["hoc_phan"]
        if r["ma_hp"] == "SE102"
    )
    ma_sv = need["sinh_vien_mau"][0]
    ma_don = _ask_staff(client, ma_sv, "Đề nghị Phòng Đào tạo mở thêm lớp SE102 trong học kỳ này")
    other = _ask_staff(client, ma_sv, "Đề nghị mở thêm lớp SE102", phong_ban="ctsv")  # sai phòng

    row = next(
        r
        for r in client.get("/internal/course-sections/missing").json()["hoc_phan"]
        if r["ma_hp"] == "SE102"
    )
    assert (row["so_de_nghi"], row["de_nghi"]) == (1, [ma_don])
    assert row["so_sv_can"] == need["so_sv_can"]  # SV đã được tính, không đếm 2 lần

    lop = _create(client, ma_lop="SE102.91", ma_hp="SE102")
    assert lop["de_nghi_da_tra_loi"] == [ma_don]

    done = client.get(f"/internal/students/{ma_sv}/requests/{ma_don}").json()
    assert done["trang_thai"] == "hoan_tat"
    assert "SE102.91" in done["ghi_chu_xu_ly"] and done["noi_dung"]["lop_da_mo"] == "SE102.91"
    summary = client.get(f"/internal/students/{ma_sv}/requests").json()
    assert next(d for d in summary if d["ma_don"] == ma_don)["lop_da_mo"] == "SE102.91"
    assert next(d for d in summary if d["ma_don"] == other)["lop_da_mo"] is None
    untouched = client.get(f"/internal/students/{ma_sv}/requests/{other}").json()
    assert untouched["trang_thai"] == "moi_tao"


def test_request_adds_course_outside_plan(client: TestClient) -> None:
    """SV đề nghị mở lớp một môn chưa ai "cần" theo chương trình (học vượt / ngoài chương trình)
    -> môn vẫn hiện trong Môn thiếu lớp, đếm đúng SV đề nghị."""
    listed = {
        r["ma_hp"] for r in client.get("/internal/course-sections/missing").json()["hoc_phan"]
    }
    courses = {c["ma_hp"] for c in client.get("/internal/courses").json()}
    open_now = {s["ma_hp"] for s in client.get("/internal/course-sections/admin").json()["lop"]}
    target = sorted(courses - open_now - listed)[0]
    ma_don = _ask_staff(client, "SV26001", f"Em đề nghị mở lớp {target} để học vượt")
    row = next(
        r
        for r in client.get("/internal/course-sections/missing").json()["hoc_phan"]
        if r["ma_hp"] == target
    )
    assert (row["so_de_nghi"], row["de_nghi"], row["sinh_vien_mau"]) == (1, [ma_don], ["SV26001"])


def test_reply_after_adding_seats_marks_the_class(client: TestClient) -> None:
    """Thêm chỗ rồi trả lời: đơn ghi lại lớp để nhắc đăng ký; lớp đầy thì không ghi."""
    ma_sv = "SV22001"
    _create(client, ma_lop="SE101.91")
    ask = "Xin thêm chỗ lớp SE101.91"

    def reply(ma_lop: str) -> tuple[int, dict[str, Any]]:
        ma_don = _ask_staff(client, ma_sv, ask)
        r = client.patch(
            f"/internal/requests/{ma_don}",
            json={"trang_thai": "hoan_tat", "ghi_chu_xu_ly": "Đã thêm chỗ", "lop_da_mo": ma_lop},
        )
        rows = client.get(f"/internal/students/{ma_sv}/requests").json()
        return r.status_code, next(d for d in rows if d["ma_don"] == ma_don)

    status, row = reply("SE101.91")
    assert (status, row["lop_da_mo"]) == (200, "SE101.91")
    status, row = reply("KHONG.CO")
    assert (status, row["trang_thai"], row["lop_da_mo"]) == (404, "moi_tao", None)
