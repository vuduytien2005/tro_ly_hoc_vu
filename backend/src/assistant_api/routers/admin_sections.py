"""Lớp học phần trên hệ thống QLSV (/api/admin/sections, AD-12): chỉ quản trị viên.

Bổ sung 30/11/2026. Sinh viên mới (AD-10) đăng ký môn của học kỳ mình thì không có lớp, vì lớp
học phần trước đây chỉ có từ script seed. Trang này mô phỏng phần mềm phòng đào tạo: mở / sửa /
đóng lớp và xem "môn thiếu lớp". Như AD-10, mọi thao tác đi qua API của qlsv_api (nguồn sự thật,
kiểm tra trùng mã lớp, trùng phòng, sĩ số, lớp đã có đăng ký). Không qua LLM / MCP.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response

from src.assistant_api.deps import require_admin
from src.assistant_api.errors import ApiError
from src.assistant_api.qlsv_directory import QlsvDirectory
from src.assistant_api.routers.admin_users import qlsv_directory
from src.assistant_api.schemas_admin import SectionCreateAdminIn, SectionFields

router = APIRouter(
    prefix="/api/admin/sections",
    tags=["Quản trị — lớp học phần (QLSV)"],
    dependencies=[Depends(require_admin)],
)

Directory = Annotated[QlsvDirectory, Depends(qlsv_directory)]
HocKy = Annotated[str | None, Query(max_length=20)]


@router.get("", summary="Lớp của một học kỳ (mặc định học kỳ đang mở đăng ký)")
async def list_sections(
    directory: Directory,
    ma_hoc_ky: HocKy = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> dict[str, Any]:
    return await directory.list_sections({"ma_hoc_ky": ma_hoc_ky, "q": q})


@router.get("/missing", summary="Môn sinh viên cần học tới học kỳ này nhưng chưa có lớp")
async def list_missing(directory: Directory, ma_hoc_ky: HocKy = None) -> dict[str, Any]:
    return await directory.list_missing_sections({"ma_hoc_ky": ma_hoc_ky})


@router.get("/courses", summary="Danh mục học phần (để chọn khi mở lớp)")
async def list_courses(directory: Directory) -> list[dict[str, Any]]:
    return await directory.list_courses()


@router.get("/suggest-slot", summary="Gợi ý thứ / ca / phòng trống để mở lớp")
async def suggest_slot(
    directory: Directory,
    ma_hp: Annotated[str, Query(min_length=1, max_length=20)],
    ma_hoc_ky: HocKy = None,
) -> dict[str, Any]:
    return await directory.suggest_slot({"ma_hp": ma_hp, "ma_hoc_ky": ma_hoc_ky})


@router.get("/{ma_lop}/students", summary="Sinh viên đang đăng ký lớp")
async def list_section_students(ma_lop: str, directory: Directory) -> dict[str, Any]:
    return await directory.list_section_students(ma_lop)


@router.post("", status_code=201, summary="Mở lớp học phần")
async def create_section(body: SectionCreateAdminIn, directory: Directory) -> dict[str, Any]:
    return await directory.create_section(body.model_dump(mode="json"))


@router.patch("/{ma_lop}", summary="Sửa giảng viên / phòng / lịch / sĩ số")
async def update_section(ma_lop: str, body: SectionFields, directory: Directory) -> dict[str, Any]:
    changes = body.model_dump(exclude_none=True, mode="json")
    if not changes:
        raise ApiError("DU_LIEU_KHONG_HOP_LE", "Không có thông tin nào cần sửa.", 422)
    return await directory.update_section(ma_lop, changes)


@router.delete("/{ma_lop}", status_code=204, summary="Đóng lớp chưa có ai đăng ký")
async def delete_section(ma_lop: str, directory: Directory) -> Response:
    await directory.delete_section(ma_lop)
    return Response(status_code=204)
