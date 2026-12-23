"""Đơn từ: sinh mã đơn, bảo lưu (NO_HOC_PHI), phúc khảo (học kỳ đã kết thúc gần nhất)."""

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.qlsv_api.errors import BusinessError
from src.qlsv_api.models import DonTu
from src.qlsv_api.services import request_service
from tests.qlsv.conftest import DEMO_NOW


def create(db: Session, ma_sv: str, loai: str, noi_dung: dict):  # type: ignore[no-untyped-def,type-arg]
    out = request_service.create_request(db, ma_sv, loai, noi_dung, "tro_ly_ai", DEMO_NOW)
    db.commit()
    return out


def test_certificate_request_gets_next_code(db: Session) -> None:
    # Dữ liệu mẫu đã có DT-2026-0001 (03) và DT-2026-0101..0103 (11): mã mới = số lớn nhất + 1
    last = max(int(m[-4:]) for m in db.scalars(select(DonTu.ma_don)) if m.startswith("DT-2026-"))
    out = create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "Hồ sơ vay vốn", "so_ban": 2})
    assert out.ma_don == f"DT-2026-{last + 1:04d}"
    assert out.trang_thai == "moi_tao" and out.tao_boi == "tro_ly_ai"
    assert out.noi_dung == {"muc_dich": "Hồ sơ vay vốn", "so_ban": 2}
    assert out.created_at == DEMO_NOW

    out2 = create(db, "SV22001", "giay_xac_nhan_sv", {"muc_dich": "Làm thẻ xe"})
    assert out2.ma_don == f"DT-2026-{last + 2:04d}"


def test_invalid_content_is_422(db: Session) -> None:
    with pytest.raises(BusinessError) as e:
        create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "x", "so_ban": 9})
    assert (e.value.code, e.value.status) == ("DU_LIEU_KHONG_HOP_LE", 422)


def test_deferral_blocked_when_tuition_unpaid(db: Session) -> None:
    # SV22002 mới nộp 5.000.000/9.800.000 học kỳ hiện tại
    with pytest.raises(BusinessError) as e:
        create(db, "SV22002", "bao_luu", {"ly_do": "Đi làm", "tu_hoc_ky": "2026-2027-HK2"})
    assert e.value.code == "NO_HOC_PHI"
    assert "4.800.000 đồng" in e.value.message


def test_deferral_ok_when_paid(db: Session) -> None:
    out = create(db, "SV22001", "bao_luu", {"ly_do": "Đi làm", "tu_hoc_ky": "2026-2027-HK2"})
    assert out.loai_don == "bao_luu" and out.noi_dung["so_hoc_ky"] == 1


def test_regrade_latest_finished_semester(db: Session) -> None:
    # HK2 2025-2026 là học kỳ đã kết thúc gần nhất; SV22001 có điểm SE103 ở học kỳ đó
    out = create(db, "SV22001", "phuc_khao", {"ma_hp": "se103", "ly_do": "Điểm thi thấp"})
    assert out.noi_dung["ma_hp"] == "SE103"
    assert out.noi_dung["ma_hoc_ky"] == "2025-2026-HK2"


def test_regrade_old_semester_rejected(db: Session) -> None:
    with pytest.raises(BusinessError) as e:
        create(db, "SV22001", "phuc_khao", {"ma_hp": "IT001", "ly_do": "x"})
    assert e.value.code == "KHONG_CO_DIEM_HOC_KY_GAN_NHAT"


def test_cannot_read_other_students_request(db: Session) -> None:
    with pytest.raises(BusinessError) as e:
        request_service.get_request(db, "SV22001", "DT-2026-0001")  # đơn của SV21001
    assert (e.value.code, e.value.status) == ("DON_KHONG_TON_TAI", 404)


def test_update_status(db: Session) -> None:
    out = create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "Vay vốn"})
    updated = request_service.update_status(db, out.ma_don, "dang_xu_ly", "Đang in", DEMO_NOW)
    db.commit()
    assert updated.trang_thai == "dang_xu_ly" and updated.ghi_chu_xu_ly == "Đang in"
    assert updated.updated_at == DEMO_NOW  # trigger không ghi đè giờ DEMO_NOW

    with pytest.raises(BusinessError) as e:
        request_service.update_status(db, "DT-2026-0001", "dang_xu_ly", None, DEMO_NOW)
    assert e.value.code == "DON_DA_KET_THUC"


def test_list_requests_filter(db: Session) -> None:
    # Không giả định CSDL chỉ có dữ liệu mẫu: khi dùng thử app, trợ lý có thể đã tạo thêm đơn
    # cho SV21001 (vd câu hỏi hoi_dap ở trạng thái moi_tao) -> so với trước/sau khi tạo đơn.
    def ids(status: str) -> list[str]:
        return [r.ma_don for r in request_service.list_requests(db, "SV21001", status)]

    done = request_service.list_requests(db, "SV21001", "hoan_tat")
    assert "DT-2026-0001" in [r.ma_don for r in done]
    assert all(r.trang_thai == "hoan_tat" for r in done)
    new_before = ids("moi_tao")
    out = create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "Vay vốn"})
    assert sorted(ids("moi_tao")) == sorted([*new_before, out.ma_don])
    assert out.ma_don not in ids("hoan_tat")


# ----- Duyệt đơn hai phía (bổ sung 23/11/2026) --------------------------------------------------
def test_status_machine_allows_normal_flow(db: Session) -> None:
    out = create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "Vay vốn"})
    for step in ("dang_xu_ly", "da_duyet", "hoan_tat"):
        updated = request_service.update_status(db, out.ma_don, step, None, DEMO_NOW)
        assert updated.trang_thai == step


@pytest.mark.parametrize(
    ("path", "bad"),
    [((), "hoan_tat"), ((), "moi_tao"), (("dang_xu_ly",), "moi_tao"), (("da_duyet",), "tu_choi")],
)
def test_status_machine_rejects_invalid_transition(
    db: Session, path: tuple[str, ...], bad: str
) -> None:
    out = create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "Vay vốn"})
    for step in path:
        request_service.update_status(db, out.ma_don, step, None, DEMO_NOW)
    with pytest.raises(BusinessError) as e:
        request_service.update_status(db, out.ma_don, bad, "x", DEMO_NOW)
    assert (e.value.code, e.value.status) == ("CHUYEN_TRANG_THAI_KHONG_HOP_LE", 409)


@pytest.mark.parametrize("note", [None, "   "])
def test_reject_requires_reason(db: Session, note: str | None) -> None:
    out = create(db, "SV21001", "giay_xac_nhan_sv", {"muc_dich": "Vay vốn"})
    with pytest.raises(BusinessError) as e:
        request_service.update_status(db, out.ma_don, "tu_choi", note, DEMO_NOW)
    assert (e.value.code, e.value.status) == ("CAN_LY_DO_TU_CHOI", 422)
    done = request_service.update_status(db, out.ma_don, "tu_choi", "Thiếu minh chứng", DEMO_NOW)
    assert done.trang_thai == "tu_choi" and done.ghi_chu_xu_ly == "Thiếu minh chứng"


def test_staff_list_all_requests(db: Session) -> None:
    before = request_service.list_all_requests(db, None, None, 1, 20).tong
    deferrals = request_service.list_all_requests(db, None, "bao_luu", 1, 20).tong
    new_before = request_service.list_all_requests(db, "moi_tao", None, 1, 100)
    a = create(db, "SV22001", "giay_xac_nhan_sv", {"muc_dich": "Làm thẻ xe"})
    page = request_service.list_all_requests(db, None, None, 1, 20)
    assert page.tong == before + 1
    times = [d.created_at for d in page.don]
    assert times == sorted(times, reverse=True)  # mới nhất trước
    mine = next(d for d in page.don if d.ma_don == a.ma_don)
    assert mine.ma_sv == "SV22001" and mine.ho_ten
    assert mine.noi_dung == {"muc_dich": "Làm thẻ xe", "so_ban": 1}
    # Có thể đã có đơn moi_tao từ lúc dùng thử app -> chỉ kiểm tra đơn mới được thêm vào đúng 1
    only_new = request_service.list_all_requests(db, "moi_tao", None, 1, 100)
    assert only_new.tong == new_before.tong + 1
    assert sorted(d.ma_don for d in only_new.don) == sorted(
        [*(d.ma_don for d in new_before.don), a.ma_don]
    )
    assert all(d.trang_thai == "moi_tao" for d in only_new.don)
    assert request_service.list_all_requests(db, None, "bao_luu", 1, 20).tong == deferrals
    second = request_service.list_all_requests(db, None, None, 2, 1)
    assert second.tong == before + 1 and second.don[0].ma_don == page.don[1].ma_don


def test_deferral_contact_is_validated() -> None:
    """Liên hệ khi bảo lưu (điền qua MCP elicitation) được qlsv_api kiểm lại định dạng."""
    import pytest
    from pydantic import ValidationError

    from src.qlsv_api.schemas import DeferralContent

    base = {"ly_do": "Đi làm", "tu_hoc_ky": "2026-2027-HK2"}
    ok = DeferralContent.model_validate({**base, "lien_he": {"so_dien_thoai": "0912345678"}})
    assert ok.model_dump(exclude_none=True)["lien_he"] == {"so_dien_thoai": "0912345678"}
    assert "lien_he" not in DeferralContent.model_validate(base).model_dump(exclude_none=True)
    with pytest.raises(ValidationError):
        DeferralContent.model_validate({**base, "lien_he": {"so_dien_thoai": "12"}})


# ----- Câu hỏi gửi cán bộ (hoi_dap, bổ sung 23/11/2026) -----------------------------------------
QUESTION = {"cau_hoi": "Học bổng KKHT xét theo điểm học kỳ nào ạ?", "phong_ban": "ctsv"}


def test_create_question_request(db: Session) -> None:
    out = create(db, "SV21001", "hoi_dap", QUESTION)
    assert out.loai_don == "hoi_dap" and out.trang_thai == "moi_tao"
    assert out.noi_dung == QUESTION


def test_question_content_validated(db: Session) -> None:
    with pytest.raises(BusinessError) as e:
        create(db, "SV21001", "hoi_dap", {"cau_hoi": "  "})
    assert e.value.code == "DU_LIEU_KHONG_HOP_LE"


def test_question_can_be_answered_directly(db: Session) -> None:
    out = create(db, "SV21001", "hoi_dap", QUESTION)
    done = request_service.update_status(
        db, out.ma_don, "hoan_tat", "Xét theo điểm HK gần nhất.", DEMO_NOW
    )
    assert done.trang_thai == "hoan_tat" and done.ghi_chu_xu_ly == "Xét theo điểm HK gần nhất."


@pytest.mark.parametrize("note", [None, "   "])
def test_answer_requires_text(db: Session, note: str | None) -> None:
    out = create(db, "SV21001", "hoi_dap", QUESTION)
    with pytest.raises(BusinessError) as e:
        request_service.update_status(db, out.ma_don, "hoan_tat", note, DEMO_NOW)
    assert (e.value.code, e.value.status) == ("CAN_NOI_DUNG_TRA_LOI", 422)


@pytest.mark.parametrize("bad", ["da_duyet", "moi_tao"])
def test_question_cannot_be_approved(db: Session, bad: str) -> None:
    out = create(db, "SV21001", "hoi_dap", QUESTION)
    with pytest.raises(BusinessError) as e:
        request_service.update_status(db, out.ma_don, bad, "x", DEMO_NOW)
    assert (e.value.code, e.value.status) == ("CHUYEN_TRANG_THAI_KHONG_HOP_LE", 409)


def test_question_next_statuses() -> None:
    assert request_service.next_statuses("hoi_dap", "dang_xu_ly") == {"hoan_tat", "tu_choi"}
    assert request_service.next_statuses("bao_luu", "moi_tao") == {
        "dang_xu_ly",
        "da_duyet",
        "tu_choi",
    }
