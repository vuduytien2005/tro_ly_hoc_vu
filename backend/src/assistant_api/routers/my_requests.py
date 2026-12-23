"""Trang "Thủ tục của em": gọi thẳng tool MCP (không qua LLM).

Vẫn áp dụng đủ quy tắc bảo mật: tool phải đang bật (quy tắc 6), ma_sv lấy từ tài khoản đăng nhập
(quy tắc 1), mỗi lần gọi ghi nhật ký (quy tắc 3, hoi_thoai_id = NULL).
"""

import asyncio
import re
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Query, Request

from src.assistant_api.agent.executor import Outcome, ToolLog, failure, invoke
from src.assistant_api.agent.registry import (
    ContextInjectionError,
    ToolRegistry,
    inject_context,
)
from src.assistant_api.deps import DbSession, Student
from src.assistant_api.errors import ApiError
from src.assistant_api.models import NguoiDung
from src.assistant_api.reminders import build_reminders
from src.shared.time import now

router = APIRouter(prefix="/api/my", tags=["Thủ tục của em"])

DIRECT_REASON = "Gọi trực tiếp từ trang Thủ tục của em"
NOT_FOUND_CODES = {"DON_KHONG_TON_TAI", "SV_KHONG_TON_TAI"}


async def call_direct(
    request: Request,
    db: DbSession,
    user: NguoiDung,
    tool: str,
    args: dict[str, Any],
    reason: str = DIRECT_REASON,
) -> dict[str, Any]:
    registry: ToolRegistry = request.app.state.registry
    await registry.ensure_fresh(db)
    policy = registry.policies(db).get(tool)
    log = ToolLog(
        db,
        user_id=user.id,
        conversation_id=None,
        server=policy.server if policy else "(không rõ)",
        tool=tool,
        llm_args=None,
    )
    if policy is None or not policy.available or policy.spec is None:
        # Quy tắc 3: lần bị từ chối cũng phải có dòng nhật ký
        message = "Chức năng này hiện đang tạm dừng."
        log.set_args(args)
        log.save(Outcome(failure("CONG_CU_TAM_DUNG", message), "bi_tu_choi", DIRECT_REASON))
        raise ApiError("CHUC_NANG_TAM_DUNG", message, 503)
    try:
        full_args = inject_context(policy.spec, args, user)
    except ContextInjectionError as exc:
        log.set_args(args)
        log.save(Outcome(failure("KHONG_DU_QUYEN", str(exc)), "bi_tu_choi", str(exc)))
        raise ApiError("KHONG_DU_QUYEN", str(exc), 403) from exc
    log.set_args(full_args)
    outcome = await invoke(registry.client, policy.server, tool, full_args)
    outcome.reason = outcome.reason or reason
    log.save(outcome)
    result = outcome.result
    if outcome.status != "thanh_cong" or not isinstance(result, dict):
        data = result if isinstance(result, dict) else {}
        code = str(data.get("ma_loi") or "LOI_CONG_CU")
        message = str(data.get("thong_bao") or "Không lấy được dữ liệu, vui lòng thử lại sau.")
        status = 404 if code in NOT_FOUND_CODES else 502
        if code == "DICH_VU_KHONG_KHA_DUNG":
            status = 503
        raise ApiError(code, message, status)
    return result


@router.get("/requests", summary="Danh sách đơn của em (gọi tool list_my_requests)")
async def list_requests(
    request: Request,
    user: Student,
    db: DbSession,
    trang_thai: Literal["moi_tao", "dang_xu_ly", "da_duyet", "tu_choi", "hoan_tat"] | None = None,
) -> dict[str, Any]:
    args = {"trang_thai": trang_thai} if trang_thai else {}
    return await call_direct(request, db, user, "list_my_requests", args)


@router.get("/requests/{ma_don}", summary="Chi tiết một đơn (gọi tool get_request_status)")
async def get_request(
    request: Request, ma_don: str, user: Student, db: DbSession
) -> dict[str, Any]:
    return await call_direct(request, db, user, "get_request_status", {"ma_don": ma_don})


REMINDER_REASON = "Nhắc việc tự động (trang sinh viên)"
REMINDER_TOOLS = (
    "get_tuition_status",
    "get_exam_schedule",
    "get_borrowed_books",
    "list_my_requests",
)


async def call_read_tools(
    request: Request,
    db: DbSession,
    user: NguoiDung,
    tools: tuple[str, ...],
    reason: str,
    args: dict[str, dict[str, Any]] | None = None,
) -> tuple[dict[str, dict[str, Any] | None], list[str], list[str], list[str]]:
    """Gọi SONG SONG các tool đọc (tham số riêng theo `args`, ma_sv luôn được tiêm).

    Trả về (kết quả theo tên tool, tool gọi lỗi, tool đang tắt, tool báo không có dữ liệu — mã lỗi
    `*_KHONG_TON_TAI`, vd học kỳ chưa có học phí). Tool tắt / lỗi / không có dữ liệu -> None,
    các tool còn lại vẫn có kết quả (trang không hỏng cả vì một nguồn).

    Song song (02/12/2026): trang "Học tập của em" gọi 6 tool; gọi lần lượt mất ~2,5–3,5 giây, song
    song còn xấp xỉ lần gọi chậm nhất. An toàn vì mỗi lần gọi MCP mở client riêng (token riêng), và
    ToolLog ghi + commit nhật ký trong một đoạn đồng bộ không có `await` xen giữa, nên các coroutine
    không trộn bản ghi của nhau trên cùng phiên CSDL. Thứ tự các danh sách trả về giữ theo `tools`.
    """
    registry: ToolRegistry = request.app.state.registry
    await registry.ensure_fresh(db)
    policies = registry.policies(db)
    paused = [
        tool
        for tool in tools
        # Quy tắc 6: tool tắt / server chưa cài -> không gọi (không phải lỗi)
        if (p := policies.get(tool)) is None or not p.available or p.spec is None
    ]
    active = [tool for tool in tools if tool not in paused]

    async def one(tool: str) -> dict[str, Any] | ApiError:
        try:
            return await call_direct(request, db, user, tool, (args or {}).get(tool, {}), reason)
        except ApiError as exc:
            return exc  # lần gọi lỗi đã được ghi nhật ký trong call_direct

    outcomes = dict(zip(active, await asyncio.gather(*(one(t) for t in active)), strict=True))
    results: dict[str, dict[str, Any] | None] = {}
    failed: list[str] = []
    missing: list[str] = []
    for tool in tools:
        outcome = outcomes.get(tool)
        if isinstance(outcome, ApiError):
            (missing if outcome.code.endswith("_KHONG_TON_TAI") else failed).append(tool)
            outcome = None
        results[tool] = outcome
    return results, failed, paused, missing


@router.get(
    "/reminders",
    summary="Nhắc việc: học phí, lịch thi, sách sắp đến hạn, đơn vừa xử lý (gọi các tool đọc)",
)
async def list_reminders(request: Request, user: Student, db: DbSession) -> dict[str, Any]:
    results, failed, _, missing = await call_read_tools(
        request, db, user, REMINDER_TOOLS, REMINDER_REASON
    )
    failed += missing  # giữ nguyên hành vi cũ của nhắc việc
    today = now().date()
    return {
        "ngay": today.isoformat(),
        "nhac_viec": build_reminders(
            results["get_tuition_status"],
            results["get_exam_schedule"],
            results["get_borrowed_books"],
            today,
            results["list_my_requests"],
        ),
        "nguon_loi": failed,
    }


OVERVIEW_REASON = "Tổng quan học tập (trang Học tập của em, gợi ý câu hỏi ở chat)"
# Khóa trong kết quả -> tool đọc tương ứng
OVERVIEW_SECTIONS = {
    "ho_so": "get_student_profile",
    "bang_diem": "get_transcript",
    "tot_nghiep": "get_graduation_progress",
    "thoi_khoa_bieu": "get_current_schedule",
    "lich_thi": "get_exam_schedule",
    "hoc_phi": "get_tuition_status",
}
SEMESTER_TOOLS = ("get_current_schedule", "get_exam_schedule", "get_tuition_status")
_SEMESTER = re.compile(r"^(\d{4})-(\d{4})-HK([12])$")


def next_semester(code: str) -> str | None:
    """'2026-2027-HK1' -> '2026-2027-HK2'; '2026-2027-HK2' -> '2027-2028-HK1'; mã khác -> None."""
    m = _SEMESTER.match(code)
    if m is None:
        return None
    start, end, k = int(m[1]), int(m[2]), m[3]
    return f"{start}-{end}-HK2" if k == "1" else f"{start + 1}-{end + 1}-HK1"


@router.get(
    "/overview",
    summary="Học tập của em: hồ sơ, bảng điểm, tiến độ tốt nghiệp, TKB, lịch thi, học phí",
)
async def get_overview(
    request: Request,
    user: Student,
    db: DbSession,
    ma_hoc_ky: Annotated[
        str | None,
        Query(
            pattern=r"^\d{4}-\d{4}-HK[1-3]$", description="vd 2026-2027-HK2; mặc định kỳ hiện tại"
        ),
    ] = None,
) -> dict[str, Any]:
    # Học kỳ chỉ áp cho TKB, lịch thi, học phí; bảng điểm / tốt nghiệp luôn toàn khóa
    semester_args = {"ma_hoc_ky": ma_hoc_ky} if ma_hoc_ky else {}
    results, failed, paused, missing = await call_read_tools(
        request,
        db,
        user,
        tuple(OVERVIEW_SECTIONS.values()),
        OVERVIEW_REASON,
        {tool: semester_args for tool in SEMESTER_TOOLS},
    )
    body: dict[str, Any] = {key: results[tool] for key, tool in OVERVIEW_SECTIONS.items()}
    # Học kỳ tới (bổ sung 30/11/2026): lớp vừa đăng ký thường thuộc kỳ đang mở đăng ký (kỳ sau),
    # trang mặc định hiện kỳ hiện tại -> sinh viên tưởng đăng ký không ăn. Lấy thêm TKB kỳ sau để
    # giao diện báo "em đã đăng ký n lớp học kỳ tới". Chỉ khi không chọn kỳ cụ thể.
    body["thoi_khoa_bieu_ky_toi"] = None
    body["hoc_phi_ky_toi"] = None  # học phí (thường là tạm tính) của các lớp vừa đăng ký
    current = (results.get("get_current_schedule") or {}).get("hoc_ky")
    upcoming = next_semester(str(current)) if current and not ma_hoc_ky else None
    if upcoming:
        nxt, *_ = await call_read_tools(
            request,
            db,
            user,
            ("get_current_schedule", "get_tuition_status"),
            OVERVIEW_REASON,
            {tool: {"ma_hoc_ky": upcoming} for tool in SEMESTER_TOOLS},
        )
        body["thoi_khoa_bieu_ky_toi"] = nxt["get_current_schedule"]
        body["hoc_phi_ky_toi"] = nxt["get_tuition_status"]
    body["nguon_loi"] = failed
    body["tam_dung"] = paused
    body["khong_co_du_lieu"] = missing
    return body
