"""Quản lý lớp học phần (phòng đào tạo, AD-12 — bổ sung 30/11/2026).

Trước đây lớp học phần chỉ có từ script seed: thêm sinh viên mới (AD-10) xong, sinh viên đăng ký
môn của học kỳ mình thì không có lớp. Module này cho phòng đào tạo mở / sửa / đóng lớp và chỉ ra
"môn thiếu lớp": học phần sinh viên đang học cần học tới học kỳ đang mở đăng ký nhưng chưa có lớp.

Ràng buộc (kiểm tra ở đây, không tin giao diện):
- Mã lớp duy nhất toàn hệ thống; không mở lớp cho học kỳ đã kết thúc.
- Không trùng phòng: cùng học kỳ, cùng phòng, cùng thứ, tiết giao nhau.
- Sửa: không hạ sĩ số dưới số đang đăng ký; lớp đã có người đăng ký thì không đổi thứ / tiết
  (đổi lịch có thể làm trùng thời khóa biểu của sinh viên đã đăng ký).
- Đóng (xóa): chỉ khi lớp chưa từng có bản ghi đăng ký và chưa có lịch thi.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from src.qlsv_api.errors import conflict, invalid, not_found
from src.qlsv_api.models import DonTu, HocKy, LopHocPhan, SinhVien
from src.qlsv_api.repositories import registrations as registration_repo
from src.qlsv_api.repositories import requests as request_repo
from src.qlsv_api.repositories import results as result_repo
from src.qlsv_api.repositories import sections as section_repo
from src.qlsv_api.repositories import students as student_repo
from src.qlsv_api.schemas import (
    CourseOut,
    MissingSectionCourse,
    MissingSectionsOut,
    SectionAdminListOut,
    SectionCreatedOut,
    SectionCreateIn,
    SectionOut,
    SectionRosterOut,
    SectionStudentOut,
    SectionUpdateIn,
    SlotSuggestion,
    SlotSuggestionsOut,
)
from src.qlsv_api.services import academic_service, semester_service
from src.qlsv_api.services.common import day_label, schedule_label
from src.qlsv_api.services.schedule_service import section_out
from src.shared.time import from_db, to_db

MAX_ADMIN_SECTIONS = 500
SAMPLE_STUDENTS = 5
_SEMESTER_CODE = re.compile(r"^(\d{4})-\d{4}-HK([12])$")
# Đề nghị mở lớp (bổ sung 30/11/2026): câu hỏi hoi_dap gửi Phòng Đào tạo có "mở ... lớp" + mã HP.
# Không thêm tham số ma_hp cho ask_staff: đổi input schema = đổi mã băm duyệt -> công cụ tự tắt.
_OPEN_CLASS = re.compile(r"\bmở\s+(?:\S+\s+){0,2}lớp", re.IGNORECASE)
_COURSE_TOKEN = re.compile(r"[A-Za-zĐđ]+\d+")
OPEN_REQUEST_STATUSES = ("moi_tao", "dang_xu_ly")


# ----- Hàm thuần (test không cần CSDL) ---------------------------------------
def semester_number(ma_hoc_ky: str, nam_bat_dau: int) -> int | None:
    """Học kỳ thứ mấy của khóa: "2026-2027-HK2", khóa bắt đầu 2026 -> 2.

    Chỉ hiểu mã dạng YYYY-YYYY-HK1/HK2; mã khác (học kỳ hè...) hoặc học kỳ trước khi khóa nhập
    học -> None (không suy ra được môn cần học).
    """
    m = _SEMESTER_CODE.match(ma_hoc_ky)
    if m is None:
        return None
    n = (int(m.group(1)) - nam_bat_dau) * 2 + int(m.group(2))
    return n if n >= 1 else None


def next_section_code(ma_hp: str, existing: list[str]) -> str:
    """Mã lớp gợi ý: <mã HP>.<số kế tiếp, 2 chữ số> — tính trên MỌI học kỳ (mã lớp là duy nhất)."""
    prefix = f"{ma_hp}."
    numbers = [
        int(c[len(prefix) :])
        for c in existing
        if c.startswith(prefix) and c[len(prefix) :].isdigit()
    ]
    return f"{prefix}{max(numbers, default=0) + 1:02d}"


def requested_courses(cau_hoi: str, known: set[str]) -> set[str]:
    """Mã học phần được đề nghị mở lớp trong một câu hỏi (rỗng nếu không phải đề nghị mở lớp).

    "Đề nghị mở thêm lớp SE102 …" -> {"SE102"}; "Môn SE102 học mấy tín chỉ?" -> set().
    Chỉ nhận mã có trong danh mục (`known`, viết hoa) để không bắt nhầm chuỗi như "K22".
    """
    if not _OPEN_CLASS.search(cau_hoi):
        return set()
    return {t.upper() for t in _COURSE_TOKEN.findall(cau_hoi)} & known


def _check_periods(tiet_bat_dau: int, tiet_ket_thuc: int) -> None:
    if tiet_bat_dau > tiet_ket_thuc:
        raise invalid("TIET_KHONG_HOP_LE", "Tiết bắt đầu phải nhỏ hơn hoặc bằng tiết kết thúc.")


# ----- Truy vấn --------------------------------------------------------------
def _target_semester(db: Session, ma_hoc_ky: str | None, now: datetime) -> HocKy | None:
    if ma_hoc_ky:
        return semester_service.get_by_ma_or_404(db, ma_hoc_ky)
    return semester_service.open_registration_semester(db, now)


def _section_or_404(db: Session, ma_lop: str, *, lock: bool = False) -> LopHocPhan:
    code = ma_lop.strip().upper()
    lop = section_repo.lock_by_ma_lop(db, code) if lock else section_repo.get_by_ma_lop(db, code)
    if lop is None:
        raise not_found("LOP_KHONG_TON_TAI", f"Không tìm thấy lớp học phần {code}.")
    return lop


def _out(db: Session, lop: LopHocPhan) -> SectionOut:
    db.flush()
    db.refresh(lop)
    return section_out(lop, section_repo.count_registered(db, [lop.id])[lop.id])


def list_sections(
    db: Session, ma_hoc_ky: str | None, q: str | None, now: datetime
) -> SectionAdminListOut:
    hk = _target_semester(db, ma_hoc_ky, now)
    if hk is None:
        return SectionAdminListOut(hoc_ky=None, tong=0, lop=[])
    sections = section_repo.search(db, hk.id, q, MAX_ADMIN_SECTIONS)
    counts = section_repo.count_registered(db, (s.id for s in sections))
    return SectionAdminListOut(
        hoc_ky=semester_service.to_schema(hk),
        tong=len(sections),
        lop=[section_out(s, counts[s.id]) for s in sections],
    )


def list_courses(db: Session) -> list[CourseOut]:
    return [
        CourseOut(ma_hp=h.ma_hp, ten_hp=h.ten_hp, tin_chi=h.so_tin_chi)
        for h in section_repo.list_courses(db)
    ]


def _room_free(
    db: Session, hk_id: int, phong: str, thu: int, bd: int, kt: int, exclude_id: int | None = None
) -> None:
    clashes = section_repo.room_clashes(db, hk_id, phong, thu, bd, kt, exclude_id)
    if clashes:
        other = clashes[0]
        raise conflict(
            "TRUNG_PHONG",
            f"Phòng {phong} đã có lớp {other.ma_lop} vào {day_label(other.thu)}, "
            f"tiết {other.tiet_bat_dau}-{other.tiet_ket_thuc}.",
        )


# ----- Ghi -------------------------------------------------------------------
def create_section(db: Session, body: SectionCreateIn, now: datetime) -> SectionCreatedOut:
    _check_periods(body.tiet_bat_dau, body.tiet_ket_thuc)
    hp = section_repo.get_course(db, body.ma_hp.strip().upper())
    if hp is None:
        raise not_found("HP_KHONG_TON_TAI", f"Không tìm thấy học phần {body.ma_hp}.")
    hk = semester_service.get_by_ma_or_404(db, body.ma_hoc_ky.strip())
    if hk.ngay_ket_thuc < now.date():
        raise conflict("HOC_KY_DA_KET_THUC", f"{hk.ten} đã kết thúc, không mở thêm lớp được.")
    if section_repo.get_by_ma_lop(db, body.ma_lop) is not None:
        raise conflict("MA_LOP_DA_TON_TAI", f"Mã lớp {body.ma_lop} đã tồn tại.")
    _room_free(db, hk.id, body.phong, body.thu, body.tiet_bat_dau, body.tiet_ket_thuc)

    lop = LopHocPhan(
        ma_lop=body.ma_lop,
        hoc_phan_id=hp.id,
        hoc_ky_id=hk.id,
        giang_vien=body.giang_vien,
        si_so_toi_da=body.si_so_toi_da,
        thu=body.thu,
        tiet_bat_dau=body.tiet_bat_dau,
        tiet_ket_thuc=body.tiet_ket_thuc,
        phong=body.phong,
    )
    db.add(lop)
    created = _out(db, lop)
    answered = _answer_class_requests(db, lop, hk, now)
    return SectionCreatedOut(**created.model_dump(), de_nghi_da_tra_loi=answered)


def _answer_class_requests(db: Session, lop: LopHocPhan, hk: HocKy, now: datetime) -> list[str]:
    """Mở lớp xong: trả lời (hoàn tất) mọi đề nghị mở lớp còn mở nhắc tới học phần này.

    Cùng transaction với việc tạo lớp: lỗi thì cả hai cùng rollback. Ghi `noi_dung.lop_da_mo` để
    nhắc việc của sinh viên báo "đã có lớp" và gợi ý câu "Đăng ký giúp em lớp …".
    """
    code = lop.hoc_phan.ma_hp.upper()
    answered = []
    for don, codes in _open_class_requests(db):
        if code not in codes:
            continue
        locked = request_repo.get_by_ma_don_for_update(db, don.ma_don)
        if locked is None or locked.trang_thai not in OPEN_REQUEST_STATUSES:
            continue  # cán bộ khác vừa xử lý
        locked.trang_thai = "hoan_tat"
        locked.ghi_chu_xu_ly = (
            f"Phòng Đào tạo đã mở lớp {lop.ma_lop} ({lop.hoc_phan.ten_hp}) trong {hk.ten}: "
            f"{schedule_label(lop)}, sĩ số {lop.si_so_toi_da}. Em đăng ký được ngay qua trợ lý, "
            "nhớ đăng ký sớm kẻo hết chỗ."
        )
        locked.noi_dung = {**(locked.noi_dung or {}), "lop_da_mo": lop.ma_lop}
        locked.updated_at = to_db(now)  # type: ignore[assignment]
        flag_modified(locked, "noi_dung")
        flag_modified(locked, "updated_at")  # trigger không ghi đè bằng giờ máy (DEMO_NOW)
        answered.append(locked.ma_don)
    db.flush()
    return answered


def update_section(db: Session, ma_lop: str, body: SectionUpdateIn) -> SectionOut:
    changes = body.model_dump(exclude_none=True)
    if not changes:
        raise invalid("DU_LIEU_KHONG_HOP_LE", "Không có thông tin nào cần sửa.")
    # KHÓA hàng lớp: chống một sinh viên đăng ký chen vào giữa lúc kiểm tra sĩ số
    lop = _section_or_404(db, ma_lop, lock=True)
    registered = section_repo.count_registered(db, [lop.id])[lop.id]

    thu = changes.get("thu", lop.thu)
    bd = changes.get("tiet_bat_dau", lop.tiet_bat_dau)
    kt = changes.get("tiet_ket_thuc", lop.tiet_ket_thuc)
    phong = changes.get("phong", lop.phong)
    _check_periods(bd, kt)

    if registered and (thu, bd, kt) != (lop.thu, lop.tiet_bat_dau, lop.tiet_ket_thuc):
        raise conflict(
            "LOP_DA_CO_DANG_KY",
            f"Lớp {lop.ma_lop} đã có {registered} sinh viên đăng ký, không đổi thứ / tiết được "
            "(có thể làm trùng thời khóa biểu của các em). Hãy mở lớp mới.",
        )
    si_so = changes.get("si_so_toi_da", lop.si_so_toi_da)
    if si_so < registered:
        raise conflict(
            "SI_SO_NHO_HON_DANG_KY",
            f"Lớp {lop.ma_lop} đang có {registered} sinh viên đăng ký, "
            f"sĩ số tối đa không được nhỏ hơn {registered}.",
        )
    if (phong, thu, bd, kt) != (lop.phong, lop.thu, lop.tiet_bat_dau, lop.tiet_ket_thuc):
        _room_free(db, lop.hoc_ky_id, phong, thu, bd, kt, exclude_id=lop.id)

    for key, value in changes.items():
        setattr(lop, key, value)
    return _out(db, lop)


def delete_section(db: Session, ma_lop: str) -> None:
    lop = _section_or_404(db, ma_lop, lock=True)
    registered = section_repo.count_registered(db, [lop.id])[lop.id]
    if registered:
        raise conflict(
            "LOP_DA_CO_DANG_KY",
            f"Lớp {lop.ma_lop} đang có {registered} sinh viên đăng ký, không đóng được.",
        )
    if section_repo.count_all_registrations(db, lop.id):
        raise conflict(
            "LOP_CO_LICH_SU_DANG_KY",
            f"Lớp {lop.ma_lop} đã từng có sinh viên đăng ký (đã hủy), giữ lại để tra lịch sử.",
        )
    if section_repo.has_exam(db, lop.id):
        raise conflict("LOP_DA_CO_LICH_THI", f"Lớp {lop.ma_lop} đã có lịch thi, không đóng được.")
    db.delete(lop)
    db.flush()


# ----- Môn thiếu lớp ---------------------------------------------------------
@dataclass
class _Needs:
    """Ai cần học môn nào ở học kỳ đích (dùng chung cho "Môn thiếu lớp" và gợi ý lịch)."""

    rows: dict[int, MissingSectionCourse] = field(default_factory=dict)
    students: dict[int, list[SinhVien]] = field(default_factory=dict)
    unlocks: dict[int, set[str]] = field(default_factory=dict)
    by_student: dict[int, set[int]] = field(default_factory=dict)  # sv.id -> hoc_phan_id cần
    requests: dict[int, list[str]] = field(default_factory=dict)  # hoc_phan_id -> mã đơn đề nghị


def _open_class_requests(db: Session) -> list[tuple[DonTu, set[str]]]:
    """Đề nghị mở lớp còn mở (mới tạo / đang xử lý) gửi Phòng Đào tạo, kèm mã HP được nhắc."""
    known = {h.ma_hp.upper() for h in section_repo.list_courses(db)}
    out = []
    for don in db.scalars(
        select(DonTu)
        .where(DonTu.loai_don == "hoi_dap", DonTu.trang_thai.in_(OPEN_REQUEST_STATUSES))
        .order_by(DonTu.created_at)
    ):
        content = don.noi_dung or {}
        if content.get("phong_ban") != "dao_tao":
            continue
        codes = requested_courses(str(content.get("cau_hoi", "")), known)
        if codes:
            out.append((don, codes))
    return out


def _collect_needs(db: Session, hk: HocKy, now: datetime, *, skip_covered: bool) -> _Needs:
    """Môn "cần học": nằm trong chương trình của SV đang học, học kỳ gợi ý <= học kỳ thứ mấy của
    SV ở học kỳ đích, SV chưa học đạt và không đang học dở ở học kỳ hiện tại (đang chờ điểm).
    `skip_covered`: bỏ các môn học kỳ đích đã có lớp (dùng cho "Môn thiếu lớp")."""
    covered = section_repo.course_ids_with_sections(db, hk.id) if skip_covered else set()
    current = semester_service.current_semester(db, now)
    unlocks_by_prereq = section_repo.dependents_by_prerequisite(db)
    out = _Needs()
    for sv in db.scalars(
        select(SinhVien).where(SinhVien.trang_thai == "dang_hoc").order_by(SinhVien.ma_sv)
    ):
        number = semester_number(hk.ma_hoc_ky, sv.khoa_hoc.nam_bat_dau)
        program = student_repo.get_program(db, sv.nganh_id, sv.khoa_hoc_id)
        if number is None or program is None:
            continue
        results = result_repo.list_for_student(db, sv.id)
        passed = academic_service.summarize(results).passed_course_ids
        in_progress: set[int] = set()
        if current.id != hk.id:
            graded = {r.hoc_phan_id for r in results if r.hoc_ky_id == current.id}
            in_progress = {
                r.lop_hoc_phan.hoc_phan_id
                for r in registration_repo.list_active_in_semester(db, sv.id, current.id)
            } - graded

        courses = student_repo.list_program_courses(db, program.id)
        remaining = {
            c.hoc_phan_id: c.hoc_phan.ma_hp for c in courses if c.hoc_phan_id not in passed
        }
        for c in courses:
            hp_id = c.hoc_phan_id
            if (
                c.hoc_ky_goi_y > number
                or hp_id in covered
                or hp_id in passed
                or hp_id in in_progress
            ):
                continue
            row = out.rows.get(hp_id)
            if row is None:
                out.rows[hp_id] = MissingSectionCourse(
                    ma_hp=c.hoc_phan.ma_hp,
                    ten_hp=c.hoc_phan.ten_hp,
                    tin_chi=c.hoc_phan.so_tin_chi,
                    hoc_ky_goi_y=c.hoc_ky_goi_y,
                    bat_buoc=c.bat_buoc,
                    so_sv_can=0,
                    sinh_vien_mau=[],
                    goi_y_ma_lop="",
                )
            else:
                row.hoc_ky_goi_y = min(row.hoc_ky_goi_y, c.hoc_ky_goi_y)
                row.bat_buoc = row.bat_buoc or c.bat_buoc
            out.unlocks.setdefault(hp_id, set()).update(
                remaining[d] for d in unlocks_by_prereq.get(hp_id, ()) if d in remaining
            )
            group = out.students.setdefault(hp_id, [])
            if sv not in group:
                group.append(sv)
            out.by_student.setdefault(sv.id, set()).add(hp_id)

    # Sinh viên đã chủ động đề nghị mở lớp cũng là người cần môn (kể cả học vượt kế hoạch)
    courses_by_code = {h.ma_hp.upper(): h for h in section_repo.list_courses(db)}
    for don, codes in _open_class_requests(db):
        sv = don.sinh_vien
        if sv.trang_thai != "dang_hoc":
            continue
        passed = academic_service.summary_for(db, sv).passed_course_ids
        program = student_repo.get_program(db, sv.nganh_id, sv.khoa_hoc_id)
        plan = (
            {c.hoc_phan_id: c for c in student_repo.list_program_courses(db, program.id)}
            if program
            else {}
        )
        for code in sorted(codes):
            hp = courses_by_code[code]
            if hp.id in covered or hp.id in passed:
                continue
            out.requests.setdefault(hp.id, []).append(don.ma_don)
            if hp.id not in out.rows:
                entry = plan.get(hp.id)
                out.rows[hp.id] = MissingSectionCourse(
                    ma_hp=hp.ma_hp,
                    ten_hp=hp.ten_hp,
                    tin_chi=hp.so_tin_chi,
                    hoc_ky_goi_y=entry.hoc_ky_goi_y if entry else 0,  # 0 = ngoài chương trình
                    bat_buoc=bool(entry and entry.bat_buoc),
                    so_sv_can=0,
                    sinh_vien_mau=[],
                    goi_y_ma_lop="",
                )
            group = out.students.setdefault(hp.id, [])
            if sv not in group:
                group.append(sv)
            out.by_student.setdefault(sv.id, set()).add(hp.id)
    return out


def list_missing(db: Session, ma_hoc_ky: str | None, now: datetime) -> MissingSectionsOut:
    """Học phần chưa có lớp ở học kỳ đích mà có sinh viên đang học cần học (xem _collect_needs).

    `la_tien_quyet_cua`: các học phần khác (còn phải học, trong chương trình của chính những SV
    cần môn này) đang bị chặn vì chưa đạt môn này — mở lớp môn này là gỡ chặn dây chuyền.
    """
    hk = _target_semester(db, ma_hoc_ky, now)
    if hk is None:
        return MissingSectionsOut(hoc_ky=None, tong=0, hoc_phan=[])
    needs = _collect_needs(db, hk, now, skip_covered=True)
    rows = []
    for hp_id, row in needs.rows.items():
        codes = [sv.ma_sv for sv in needs.students[hp_id]]
        row.so_sv_can = len(codes)
        row.sinh_vien_mau = codes[:SAMPLE_STUDENTS]
        row.la_tien_quyet_cua = sorted(needs.unlocks.get(hp_id, ()))
        row.so_de_nghi = len(needs.requests.get(hp_id, []))
        row.de_nghi = needs.requests.get(hp_id, [])[:SAMPLE_STUDENTS]
        row.goi_y_ma_lop = next_section_code(
            row.ma_hp, section_repo.codes_with_prefix(db, f"{row.ma_hp}.")
        )
        rows.append(row)
    # Nhiều sinh viên cần trước; cùng số thì có đề nghị trước, bắt buộc trước, học kỳ gợi ý sớm
    rows.sort(key=lambda r: (-r.so_sv_can, -r.so_de_nghi, not r.bat_buoc, r.hoc_ky_goi_y, r.ma_hp))
    return MissingSectionsOut(hoc_ky=semester_service.to_schema(hk), tong=len(rows), hoc_phan=rows)


# ----- Danh sách sinh viên của lớp -------------------------------------------
def list_section_students(db: Session, ma_lop: str) -> SectionRosterOut:
    lop = _section_or_404(db, ma_lop)
    regs = section_repo.list_active_registrations(db, lop.id)
    ids = [r.sinh_vien_id for r in regs]
    students = (
        {sv.id: sv for sv in db.scalars(select(SinhVien).where(SinhVien.id.in_(ids)))}
        if ids
        else {}
    )
    rows = []
    for r in regs:
        sv = students[r.sinh_vien_id]
        rows.append(
            SectionStudentOut(
                ma_sv=sv.ma_sv,
                ho_ten=sv.ho_ten,
                lop=sv.lop,
                khoa=sv.khoa_hoc.ma_khoa,
                thoi_gian_dang_ky=from_db(r.thoi_gian_dang_ky),
            )
        )
    return SectionRosterOut(lop=section_out(lop, len(regs)), sinh_vien=rows)


# ----- Gợi ý giờ / phòng trống -----------------------------------------------
SLOT_STARTS = (1, 4, 7, 10)  # các ca chuẩn: tiết 1-3, 4-6, 7-9, 10-12
LAST_DAY_PERIOD = 12
TEACHING_DAYS = range(2, 8)  # Thứ 2..Thứ 7 (không gợi ý Chủ nhật)
MAX_SUGGESTIONS = 3

Slot = tuple[int, int, int]  # (thu, tiet_bat_dau, tiet_ket_thuc)


def overlaps(a: Slot, b: Slot) -> bool:
    return a[0] == b[0] and a[1] <= b[2] and b[1] <= a[2]


def periods_for(credits: int) -> int:
    """Số tiết một buổi: theo số tín chỉ, giới hạn 2..5 (3 TC -> 3 tiết/tuần)."""
    return min(max(credits, 2), 5)


def candidate_slots(length: int) -> list[Slot]:
    return [
        (thu, start, start + length - 1)
        for thu in TEACHING_DAYS
        for start in SLOT_STARTS
        if start + length - 1 <= LAST_DAY_PERIOD
    ]


def rank_rooms(usage: list[tuple[str, int]], hoc_phan_id: int) -> list[str]:
    """Phòng môn này từng dùng trước, rồi phòng dùng nhiều; cùng hạng thì theo tên."""
    count: dict[str, int] = {}
    own: set[str] = set()
    for phong, hp in usage:
        count[phong] = count.get(phong, 0) + 1
        if hp == hoc_phan_id:
            own.add(phong)
    return sorted(count, key=lambda p: (p not in own, -count[p], p))


def _slot(s: LopHocPhan) -> Slot:
    return (s.thu, s.tiet_bat_dau, s.tiet_ket_thuc)


def suggest_slots(
    db: Session, ma_hp: str, ma_hoc_ky: str | None, now: datetime
) -> SlotSuggestionsOut:
    """Tối đa 3 (thứ, ca, phòng) trống trong học kỳ, ít làm trùng lịch nhất với SV cần môn này.

    Trùng chắc chắn: SV đã đăng ký lớp khác đúng giờ đó. Có thể trùng: môn khác SV cũng cần mà
    học kỳ chỉ có MỘT lớp đúng giờ đó (SV buộc phải chọn lớp ấy). Phòng: không trùng lớp nào cùng
    học kỳ. Chỉ là gợi ý: lúc lưu, qlsv vẫn kiểm tra lại trùng phòng.
    """
    hp = section_repo.get_course(db, ma_hp.strip().upper())
    if hp is None:
        raise not_found("HP_KHONG_TON_TAI", f"Không tìm thấy học phần {ma_hp}.")
    hk = _target_semester(db, ma_hoc_ky, now)
    if hk is None:
        raise conflict(
            "KHONG_CO_HOC_KY_MO_DANG_KY", "Hiện không có học kỳ nào đang mở đăng ký học phần."
        )
    needs = _collect_needs(db, hk, now, skip_covered=False)
    students = needs.students.get(hp.id, [])

    sections = section_repo.search(db, hk.id, None, MAX_ADMIN_SECTIONS)
    by_course: dict[int, list[LopHocPhan]] = {}
    for s in sections:
        by_course.setdefault(s.hoc_phan_id, []).append(s)

    hard: list[list[Slot]] = []
    soft: list[list[Slot]] = []
    for sv in students:
        regs = registration_repo.list_active_in_semester(db, sv.id, hk.id)
        hard.append([_slot(r.lop_hoc_phan) for r in regs])
        forced = []
        for other in needs.by_student.get(sv.id, set()) - {hp.id}:
            options = by_course.get(other, [])
            if len(options) == 1:
                forced.append(_slot(options[0]))
        soft.append(forced)

    rooms = rank_rooms(section_repo.room_usage(db), hp.id)
    taken = [(s.phong, _slot(s)) for s in sections]
    scored: list[tuple[int, int, Slot, str]] = []
    for cand in candidate_slots(periods_for(hp.so_tin_chi)):
        room = next(
            (r for r in rooms if not any(p == r and overlaps(cand, t) for p, t in taken)), None
        )
        if room is None:
            continue
        n_hard = sum(any(overlaps(cand, b) for b in busy) for busy in hard)
        n_soft = sum(any(overlaps(cand, b) for b in busy) for busy in soft)
        scored.append((n_hard, n_soft, cand, room))
    scored.sort(key=lambda x: (x[0], x[1], x[2]))

    return SlotSuggestionsOut(
        ma_hp=hp.ma_hp,
        ma_hoc_ky=hk.ma_hoc_ky,
        so_tiet=periods_for(hp.so_tin_chi),
        so_sv_can=len(students),
        goi_y=[
            SlotSuggestion(
                thu=thu,
                tiet_bat_dau=bd,
                tiet_ket_thuc=kt,
                phong=room,
                lich=f"{day_label(thu)}, tiết {bd}-{kt}, phòng {room}",
                so_sv_trung_lich=n_hard,
                so_sv_co_the_trung=n_soft,
            )
            for n_hard, n_soft, (thu, bd, kt), room in scored[:MAX_SUGGESTIONS]
        ],
    )
