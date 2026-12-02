"""Xác nhận kết quả đăng ký lớp do nhà trường xếp (luồng cổng sinh viên HUNRE, nâng cấp 16).

Dữ liệu: 16_nang_cap_xac_nhan_dang_ky.sql — HK2 2026-2027 (đang mở đăng ký lúc DEMO_NOW):
  2411100102, 2411100103: trường xếp MTCM126.01, MTQT103.01, MTCM117.02 (8 tín chỉ), chưa xác nhận
  2411100101: tự đăng ký MTCM126.01, MTQT103.01; trường xếp thêm MTCM117.02
"""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.qlsv_api.errors import BusinessError
from src.qlsv_api.models import DangKyHocPhan, LopHocPhan, SinhVien
from src.qlsv_api.services import registration_service, schedule_service
from tests.qlsv.conftest import AFTER_REGISTRATION, DEMO_NOW

HK2 = "2026-2027-HK2"
ASSIGNED = ["MTCM117.02", "MTCM126.01", "MTQT103.01"]


def pending(db: Session, ma_sv: str) -> list[str]:
    rows = schedule_service.get_schedule(db, ma_sv, HK2, DEMO_NOW).lop
    return sorted(r.ma_lop for r in rows if r.cho_xac_nhan)


def confirm_error(db: Session, ma_sv: str, ma_lops: list[str] | None, code: str) -> None:
    with pytest.raises(BusinessError) as e:
        registration_service.confirm(db, ma_sv, ma_lops, DEMO_NOW)
    db.rollback()
    assert e.value.code == code, e.value.message


def test_schedule_shows_assigned_classes_pending(db: Session) -> None:
    out = schedule_service.get_schedule(db, "2411100102", HK2, DEMO_NOW)
    assert out.so_lop_cho_xac_nhan == 3
    assert out.han_xac_nhan == date(2026, 12, 20)  # hết hạn đăng ký HK2 2026-2027
    assert schedule_service.get_schedule(db, "SV22001", HK2, DEMO_NOW).han_xac_nhan is None
    assert {r.nguon for r in out.lop} == {"nha_truong"}
    # Thu Hà: 2 lớp tự đăng ký không cần xác nhận, chỉ lớp trường xếp đang chờ
    assert pending(db, "2411100101") == ["MTCM117.02"]


def test_confirm_all(db: Session) -> None:
    out = registration_service.confirm(db, "2411100102", None, DEMO_NOW)
    db.commit()
    assert (out.trang_thai, out.hoc_ky, out.tong_tin_chi) == ("da_xac_nhan", HK2, 8)
    assert sorted(r.ma_lop for r in out.lop) == ASSIGNED
    assert pending(db, "2411100102") == []
    confirm_error(db, "2411100102", None, "KHONG_CO_LOP_CHO_XAC_NHAN")  # xác nhận lại


def test_confirm_selected_class_only(db: Session) -> None:
    out = registration_service.confirm(db, "2411100103", ["mtcm117.02"], DEMO_NOW)
    db.commit()
    assert [r.ma_lop for r in out.lop] == ["MTCM117.02"]
    assert pending(db, "2411100103") == ["MTCM126.01", "MTQT103.01"]
    confirm_error(db, "2411100103", ["MTCM117.02"], "LOP_KHONG_CHO_XAC_NHAN")  # đã xác nhận


def test_cannot_confirm_self_registered_or_foreign_class(db: Session) -> None:
    confirm_error(db, "2411100101", ["MTCM126.01"], "LOP_KHONG_CHO_XAC_NHAN")  # tự đăng ký
    confirm_error(db, "2411100101", ["MTKA149.01"], "LOP_KHONG_CHO_XAC_NHAN")  # không đăng ký


def test_student_without_assigned_classes(db: Session) -> None:
    confirm_error(db, "SV22001", None, "KHONG_CO_LOP_CHO_XAC_NHAN")


def test_outside_registration_period(db: Session) -> None:
    with pytest.raises(BusinessError) as e:
        registration_service.confirm(db, "2411100102", None, AFTER_REGISTRATION)
    assert e.value.code == "NGOAI_THOI_GIAN_DANG_KY"


def test_dry_run_does_not_write(db: Session) -> None:
    out = registration_service.confirm(db, "2411100102", None, DEMO_NOW, dry_run=True)
    db.rollback()
    assert out.trang_thai == "hop_le" and len(out.lop) == 3
    assert len(pending(db, "2411100102")) == 3


def test_reregister_after_cancel_becomes_self_registered(db: Session) -> None:
    registration_service.cancel(db, "2411100102", "MTCM117.02", DEMO_NOW)
    registration_service.register(db, "2411100102", "MTCM117.02", DEMO_NOW)
    db.commit()
    record = db.scalar(
        select(DangKyHocPhan)
        .join(SinhVien, SinhVien.id == DangKyHocPhan.sinh_vien_id)
        .join(LopHocPhan, LopHocPhan.id == DangKyHocPhan.lop_hoc_phan_id)
        .where(SinhVien.ma_sv == "2411100102", LopHocPhan.ma_lop == "MTCM117.02")
    )
    assert record is not None
    assert (record.nguon, record.xac_nhan_luc) == ("sinh_vien", None)


def test_physical_education_self_registration(db: Session) -> None:
    out = registration_service.register(db, "2411100102", "GDTC105.01", DEMO_NOW)
    assert (out.ma_hp, out.tin_chi, out.trang_thai) == ("GDTC105", 1, "da_dang_ky")


def test_api_confirm_check_then_confirm(client: TestClient) -> None:
    base = "/internal/students/2411100103/registrations/confirm"
    r = client.post(f"{base}/check", json={})
    assert r.status_code == 200 and r.json()["trang_thai"] == "hop_le"
    r = client.post(base, json={"ma_lop": ["MTQT103.01"]})
    assert r.status_code == 200, r.text
    assert [x["ma_lop"] for x in r.json()["lop"]] == ["MTQT103.01"]
    r = client.post(base, json={"ma_lop": ["MTQT103.01"]})
    assert r.status_code == 409 and r.json()["code"] == "LOP_KHONG_CHO_XAC_NHAN"
    sched = client.get("/internal/students/2411100103/schedule", params={"ma_hoc_ky": HK2})
    assert sched.json()["so_lop_cho_xac_nhan"] == 2
