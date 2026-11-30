"""Lớp học phần qua trang quản trị (/api/admin/sections, AD-12).

Dùng lại fixture của test_admin_students: qlsv_api THẬT trong tiến trình (ASGITransport), CSDL
tlhv_qlsv bọc transaction rồi rollback.
"""

from typing import Any

from fastapi.testclient import TestClient

from src.assistant_api.models import NguoiDung
from tests.assistant.conftest import login
from tests.assistant.test_admin_students import app_client, qlsv_session  # noqa: F401

HK = "2026-2027-HK2"
NEW: dict[str, Any] = {
    "ma_lop": "SE101.91",
    "ma_hp": "SE101",
    "ma_hoc_ky": HK,
    "giang_vien": "ThS. Kiểm Thử",
    "si_so_toi_da": 40,
    "thu": 8,
    "tiet_bat_dau": 11,
    "tiet_ket_thuc": 13,
    "phong": "ZZ.901",
}


def test_student_role_forbidden(app_client: TestClient, student: NguoiDung) -> None:  # noqa: F811
    headers = login(app_client, student.email)
    assert app_client.get("/api/admin/sections", headers=headers).status_code == 403
    assert app_client.post("/api/admin/sections", json=NEW, headers=headers).status_code == 403


def test_crud_flow(app_client: TestClient, admin: NguoiDung) -> None:  # noqa: F811
    headers = login(app_client, admin.email)
    r = app_client.post("/api/admin/sections", json=NEW, headers=headers)
    assert r.status_code == 201, r.text
    assert r.json()["da_dang_ky"] == 0

    listed = app_client.get(
        "/api/admin/sections", params={"ma_hoc_ky": HK, "q": "SE101.91"}, headers=headers
    ).json()
    assert [s["ma_lop"] for s in listed["lop"]] == ["SE101.91"]

    # Lỗi nghiệp vụ của qlsv chuyển nguyên văn
    r = app_client.post("/api/admin/sections", json={**NEW, "ma_lop": "SE101.92"}, headers=headers)
    assert r.status_code == 409 and r.json()["code"] == "TRUNG_PHONG"

    r = app_client.patch("/api/admin/sections/SE101.91", json={"si_so_toi_da": 30}, headers=headers)
    assert r.status_code == 200 and r.json()["si_so_toi_da"] == 30
    r = app_client.patch("/api/admin/sections/SE101.91", json={}, headers=headers)
    assert r.status_code == 422

    assert app_client.delete("/api/admin/sections/SE101.91", headers=headers).status_code == 204
    r = app_client.delete("/api/admin/sections/SE101.91", headers=headers)
    assert r.status_code == 404 and r.json()["code"] == "LOP_KHONG_TON_TAI"


def test_missing_and_courses(app_client: TestClient, admin: NguoiDung) -> None:  # noqa: F811
    headers = login(app_client, admin.email)
    missing = app_client.get(
        "/api/admin/sections/missing", params={"ma_hoc_ky": HK}, headers=headers
    ).json()
    assert missing["hoc_ky"]["ma_hoc_ky"] == HK
    assert missing["tong"] == len(missing["hoc_phan"]) > 0
    courses = app_client.get("/api/admin/sections/courses", headers=headers).json()
    assert {c["ma_hp"] for c in courses} >= {r["ma_hp"] for r in missing["hoc_phan"]}


def test_roster_and_suggest_slot(app_client: TestClient, admin: NguoiDung) -> None:  # noqa: F811
    headers = login(app_client, admin.email)
    sections = app_client.get(
        "/api/admin/sections", params={"ma_hoc_ky": HK}, headers=headers
    ).json()["lop"]
    lop = max(sections, key=lambda s: s["da_dang_ky"])
    roster = app_client.get(f"/api/admin/sections/{lop['ma_lop']}/students", headers=headers)
    assert roster.status_code == 200
    assert len(roster.json()["sinh_vien"]) == lop["da_dang_ky"]

    r = app_client.get(
        "/api/admin/sections/suggest-slot",
        params={"ma_hp": "IT002", "ma_hoc_ky": HK},
        headers=headers,
    )
    assert r.status_code == 200 and r.json()["goi_y"]
    r = app_client.get("/api/admin/sections/suggest-slot", headers=headers)
    assert r.status_code == 422  # thiếu ma_hp
