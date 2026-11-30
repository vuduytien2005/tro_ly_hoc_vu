"""(Phòng đào tạo) Quản lý lớp học phần — AD-12, bổ sung 30/11/2026.

Tra cứu lớp cho sinh viên / MCP vẫn là GET /internal/course-sections (routers/catalog.py).
"""

from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from src.qlsv_api.routers.deps import DbSession, InternalAuth, Now, run_in_transaction
from src.qlsv_api.schemas import (
    CourseOut,
    MissingSectionsOut,
    SectionAdminListOut,
    SectionCreatedOut,
    SectionCreateIn,
    SectionOut,
    SectionRosterOut,
    SectionUpdateIn,
    SlotSuggestionsOut,
)
from src.qlsv_api.services import section_admin_service

router = APIRouter(
    prefix="/internal", tags=["Lớp học phần (phòng đào tạo)"], dependencies=[InternalAuth]
)

HocKyQuery = Query(default=None, description="Mã học kỳ; bỏ trống = học kỳ đang mở đăng ký")


@router.get("/courses", response_model=list[CourseOut], summary="Danh mục học phần")
def list_courses(db: DbSession) -> list[CourseOut]:
    return section_admin_service.list_courses(db)


@router.get(
    "/course-sections/admin",
    response_model=SectionAdminListOut,
    summary="(Phòng đào tạo) Mọi lớp của một học kỳ, kèm sĩ số đã đăng ký",
)
def list_sections(
    db: DbSession,
    now: Now,
    ma_hoc_ky: str | None = HocKyQuery,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> SectionAdminListOut:
    return section_admin_service.list_sections(db, ma_hoc_ky, q, now)


@router.get(
    "/course-sections/missing",
    response_model=MissingSectionsOut,
    summary="(Phòng đào tạo) Môn sinh viên cần học tới học kỳ này nhưng chưa có lớp",
)
def list_missing(db: DbSession, now: Now, ma_hoc_ky: str | None = HocKyQuery) -> MissingSectionsOut:
    return section_admin_service.list_missing(db, ma_hoc_ky, now)


@router.get(
    "/course-sections/suggest-slot",
    response_model=SlotSuggestionsOut,
    summary="(Phòng đào tạo) Gợi ý thứ / ca / phòng trống để mở lớp, ít trùng lịch SV nhất",
)
def suggest_slot(
    db: DbSession,
    now: Now,
    ma_hp: Annotated[str, Query(min_length=1, max_length=20)],
    ma_hoc_ky: str | None = HocKyQuery,
) -> SlotSuggestionsOut:
    return section_admin_service.suggest_slots(db, ma_hp, ma_hoc_ky, now)


@router.get(
    "/course-sections/{ma_lop}/students",
    response_model=SectionRosterOut,
    summary="(Phòng đào tạo) Sinh viên đang đăng ký lớp",
)
def list_section_students(ma_lop: str, db: DbSession) -> SectionRosterOut:
    return section_admin_service.list_section_students(db, ma_lop)


@router.post(
    "/course-sections",
    response_model=SectionCreatedOut,
    status_code=status.HTTP_201_CREATED,
    summary="(Phòng đào tạo) Mở lớp học phần",
)
def create_section(body: SectionCreateIn, db: DbSession, now: Now) -> SectionCreatedOut:
    return run_in_transaction(db, lambda: section_admin_service.create_section(db, body, now))


@router.patch(
    "/course-sections/{ma_lop}",
    response_model=SectionOut,
    summary="(Phòng đào tạo) Sửa giảng viên / phòng / lịch / sĩ số",
)
def update_section(ma_lop: str, body: SectionUpdateIn, db: DbSession) -> SectionOut:
    return run_in_transaction(db, lambda: section_admin_service.update_section(db, ma_lop, body))


@router.delete(
    "/course-sections/{ma_lop}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="(Phòng đào tạo) Đóng lớp chưa có ai đăng ký",
)
def delete_section(ma_lop: str, db: DbSession) -> Response:
    run_in_transaction(db, lambda: section_admin_service.delete_section(db, ma_lop))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
