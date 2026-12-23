"""Hội thoại, tin nhắn (SSE) và đánh giá câu trả lời — chỉ dành cho sinh viên.

Mọi truy vấn đều lọc theo `nguoi_dung_id` của tài khoản đăng nhập: hội thoại của người khác trả 404
(không phải 403) để không lộ việc id đó có tồn tại.
"""

import json
from collections.abc import AsyncIterator, Callable, Sequence
from contextlib import aclosing
from datetime import timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Query, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from src.assistant_api.agent.elicitation import public_form
from src.assistant_api.agent.followups import followups, tool_names
from src.assistant_api.agent.intent import public_warning
from src.assistant_api.agent.loop import (
    CANCEL_PREFIX,
    CONFIRM_PREFIX,
    DEFAULT_TITLE,
    INTERRUPTED_NOTE,
    AgentEvent,
    AgentRunner,
    make_title,
)
from src.assistant_api.agent.prompts import tool_label
from src.assistant_api.agent.registry import HIDDEN_PARAMS, ToolRegistry
from src.assistant_api.deps import DbSession, Now, Student
from src.assistant_api.errors import conflict, not_found
from src.assistant_api.message_search import snippet
from src.assistant_api.models import (
    DanhGiaCauTraLoi,
    HanhDongChoXacNhan,
    HoiThoai,
    LuotGoiCongCu,
    McpServer,
    NguoiDung,
    TinNhan,
)
from src.assistant_api.rate_limit import SlidingWindow, too_many, wait_text
from src.assistant_api.schemas import (
    ConversationIn,
    ConversationOut,
    ConversationPatch,
    FeedbackIn,
    FeedbackOut,
    MessageIn,
    MessageOut,
    MessagesOut,
    PendingActionOut,
    SearchHitOut,
    TraceAnswerOut,
    TraceConfirmOut,
    TraceOut,
    TracePassageOut,
    TraceQuestionOut,
    TraceStepOut,
    TraceTokenOut,
)
from src.shared.config import get_settings
from src.shared.oauth import SERVICE_SUBJECT, normalize_resource, tool_scope
from src.shared.text_search import matches
from src.shared.time import to_db, wall_clock

router = APIRouter(prefix="/api", tags=["Hội thoại"])

ACTION_CLOCK_SLACK = timedelta(seconds=1)  # xem discard_last_turn
SEARCH_SCAN_LIMIT = 200  # số tin khớp tối đa đọc lên (mới nhất trước)
SEARCH_RESULT_LIMIT = 20  # số cuộc trò chuyện trả về


def own_conversation(db: Session, user: NguoiDung, conversation_id: int) -> HoiThoai:
    conversation = db.scalar(
        select(HoiThoai).where(HoiThoai.id == conversation_id, HoiThoai.nguoi_dung_id == user.id)
    )
    if conversation is None:
        raise not_found("KHONG_TIM_THAY_HOI_THOAI", "Không tìm thấy cuộc trò chuyện.")
    return conversation


def discard_last_turn(db: Session, conversation: HoiThoai, message_id: int) -> None:
    """Sửa câu hỏi vừa gửi: xóa câu hỏi `message_id` và mọi tin sau nó (trả lời, bước công cụ).

    Chỉ cho sửa câu hỏi CUỐI CÙNG, và chỉ khi lượt đó chưa tạo thao tác cần xác nhận (thẻ đã
    hiện / đã thực thi ở qlsv thì không thể "coi như chưa hỏi"). Dòng `luot_goi_cong_cu` không
    tham chiếu tin nhắn nên giữ nguyên: sửa câu hỏi không xóa được dấu vết gọi công cụ (quy tắc 3).
    """
    message = db.scalar(
        select(TinNhan).where(
            TinNhan.id == message_id,
            TinNhan.hoi_thoai_id == conversation.id,
            TinNhan.vai_tro == "user",
        )
    )
    if message is None:
        raise not_found("KHONG_TIM_THAY_TIN_NHAN", "Không tìm thấy câu hỏi cần sửa.")
    later_question = db.scalar(
        select(TinNhan.id).where(
            TinNhan.hoi_thoai_id == conversation.id,
            TinNhan.vai_tro == "user",
            TinNhan.id > message.id,
        )
    )
    if later_question is not None:
        raise conflict("CHI_SUA_CAU_HOI_CUOI", "Chỉ sửa được câu hỏi gửi gần nhất.")
    action = db.scalar(
        select(HanhDongChoXacNhan.id).where(
            HanhDongChoXacNhan.hoi_thoai_id == conversation.id,
            # Lùi 1 giây: created_at của tin nhắn làm tròn tới mili-giây, SYSDATETIME trên Windows
            # có độ phân giải thô -> thẻ tạo SAU câu hỏi vẫn có thể mang mốc bằng/nhỏ hơn. Lệch về
            # phía an toàn (nghi thì từ chối); lượt trước luôn cách xa hơn 1 giây (người còn gõ).
            HanhDongChoXacNhan.created_at >= message.created_at - ACTION_CLOCK_SLACK,
        )
    )
    if action is not None:
        raise conflict(
            "LUOT_CO_THAO_TAC",
            "Câu hỏi này đã tạo thao tác cần xác nhận nên không sửa được, em gửi câu hỏi mới nhé.",
        )
    first_question = (
        db.scalar(
            select(TinNhan.id).where(
                TinNhan.hoi_thoai_id == conversation.id,
                TinNhan.vai_tro == "user",
                TinNhan.id < message.id,
            )
        )
        is None
    )
    if first_question and conversation.tieu_de == make_title(message.noi_dung):
        conversation.tieu_de = DEFAULT_TITLE  # tiêu đề tự đặt -> đặt lại theo câu đã sửa
    # Đánh giá 👍/👎 của câu trả lời cũ xóa theo ON DELETE CASCADE
    db.execute(
        delete(TinNhan).where(TinNhan.hoi_thoai_id == conversation.id, TinNhan.id >= message.id)
    )
    db.commit()


def check_chat_rate(request: Request, user: NguoiDung) -> None:
    """Tối đa CHAT_MAX_PER_MINUTE tin mỗi sinh viên mỗi phút (bảo vệ hạn mức LLM của cả hệ
    thống); vượt -> 429 trước khi mở luồng, tin nhắn KHÔNG được lưu."""
    sends: SlidingWindow = request.app.state.chat_sends
    key = str(user.id)
    wait = sends.retry_after(key, get_settings().chat_max_per_minute, 60)
    if wait is not None:
        raise too_many(
            "GUI_QUA_NHANH",
            f"Em gửi hơi nhanh, vui lòng đợi {wait_text(wait)} rồi hỏi tiếp nhé.",
            wait,
        )
    sends.add(key)


def last_turn_followups(request: Request, db: Session, rows: Sequence[TinNhan]) -> list[str]:
    """Gợi ý cho câu trả lời cuối: chỉ khi tin cuối là câu trả lời đầy đủ của trợ lý (không bị
    dừng giữa chừng); chọn theo công cụ đã gọi từ câu hỏi cuối trở đi."""
    last = rows[-1] if rows else None
    if last is None or last.vai_tro != "assistant" or not (last.noi_dung or "").strip():
        return []
    if last.noi_dung.rstrip().endswith(INTERRUPTED_NOTE):
        return []
    start = max((i for i, r in enumerate(rows) if r.vai_tro == "user"), default=-1)
    used = [name for r in rows[start + 1 :] for name in tool_names(r.tool_calls)]
    if not used:
        return []
    registry: ToolRegistry = request.app.state.registry
    available = {name for name, p in registry.policies(db).items() if p.available}
    return followups(used, available)


def sse(event: AgentEvent) -> str:
    return (
        f"event: {event.event}\ndata: {json.dumps(event.data, ensure_ascii=False, default=str)}\n\n"
    )


@router.get(
    "/conversations", response_model=list[ConversationOut], summary="Danh sách, mới nhất trước"
)
def list_conversations(user: Student, db: DbSession) -> list[HoiThoai]:
    return list(
        db.scalars(
            select(HoiThoai)
            .where(HoiThoai.nguoi_dung_id == user.id)
            .order_by(HoiThoai.updated_at.desc(), HoiThoai.id.desc())
        )
    )


@router.get(
    "/conversations/search",
    response_model=list[SearchHitOut],
    summary="Tìm trong nội dung tin nhắn (không phân biệt dấu), mỗi cuộc trò chuyện một kết quả",
)
def search_messages(
    user: Student,
    db: DbSession,
    q: Annotated[str, Query(min_length=2, max_length=100, description="Câu cần tìm")],
) -> list[SearchHitOut]:
    """Chỉ trong hội thoại của tài khoản đăng nhập; bỏ tin `tool` (kết quả công cụ thô)."""
    query = " ".join(q.split())
    if len(query) < 2:
        return []
    rows = db.execute(
        select(TinNhan, HoiThoai.tieu_de)
        .join(HoiThoai, TinNhan.hoi_thoai_id == HoiThoai.id)
        .where(
            HoiThoai.nguoi_dung_id == user.id,
            TinNhan.vai_tro.in_(("user", "assistant")),
            matches(TinNhan.noi_dung, query),
        )
        .order_by(TinNhan.id.desc())
        .limit(SEARCH_SCAN_LIMIT)
    ).all()
    hits: list[SearchHitOut] = []
    seen: set[int] = set()
    for message, title in rows:
        if message.hoi_thoai_id in seen:
            continue  # giữ tin mới nhất của mỗi cuộc trò chuyện
        seen.add(message.hoi_thoai_id)
        part = snippet(message.noi_dung, query)
        hits.append(
            SearchHitOut(
                hoi_thoai_id=message.hoi_thoai_id,
                tieu_de=title,
                tin_nhan_id=message.id,
                vai_tro=message.vai_tro,  # type: ignore[arg-type]
                truoc=part.before,
                khop=part.match,
                sau=part.after,
                created_at=message.created_at,
            )
        )
        if len(hits) == SEARCH_RESULT_LIMIT:
            break
    return hits


@router.post("/conversations", response_model=ConversationOut, status_code=201, summary="Tạo mới")
def create_conversation(
    user: Student, db: DbSession, body: ConversationIn | None = None
) -> HoiThoai:
    conversation = HoiThoai(
        nguoi_dung_id=user.id, tieu_de=(body.tieu_de if body and body.tieu_de else DEFAULT_TITLE)
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


@router.patch(
    "/conversations/{conversation_id}", response_model=ConversationOut, summary="Đổi tiêu đề"
)
def rename_conversation(
    conversation_id: int, body: ConversationPatch, user: Student, db: DbSession
) -> HoiThoai:
    conversation = own_conversation(db, user, conversation_id)
    conversation.tieu_de = body.tieu_de
    db.commit()
    db.refresh(conversation)
    return conversation


@router.delete("/conversations/{conversation_id}", status_code=204, summary="Xóa")
def delete_conversation(conversation_id: int, user: Student, db: DbSession) -> Response:
    db.delete(own_conversation(db, user, conversation_id))  # tin nhắn xóa theo ON DELETE CASCADE
    db.commit()
    return Response(status_code=204)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=MessagesOut,
    summary="Tin nhắn user/assistant (ẩn tool), kèm trích dẫn và hành động chờ xác nhận",
)
def list_messages(
    conversation_id: int, request: Request, user: Student, db: DbSession
) -> MessagesOut:
    conversation = own_conversation(db, user, conversation_id)
    rows = db.scalars(
        select(TinNhan)
        .where(TinNhan.hoi_thoai_id == conversation.id, TinNhan.vai_tro.in_(("user", "assistant")))
        .order_by(TinNhan.id)
    ).all()
    ratings = dict(
        db.execute(
            select(DanhGiaCauTraLoi.tin_nhan_id, DanhGiaCauTraLoi.diem).where(
                DanhGiaCauTraLoi.nguoi_dung_id == user.id,
                DanhGiaCauTraLoi.tin_nhan_id.in_([r.id for r in rows] or [0]),
            )
        ).all()
    )
    pending = db.scalars(
        select(HanhDongChoXacNhan)
        .where(
            HanhDongChoXacNhan.hoi_thoai_id == conversation.id,
            HanhDongChoXacNhan.nguoi_dung_id == user.id,
            HanhDongChoXacNhan.trang_thai.in_(("cho", "cho_bo_sung")),
            HanhDongChoXacNhan.het_han_luc > to_db(wall_clock()),  # hạn tính theo giờ thật
        )
        .order_by(HanhDongChoXacNhan.id)
    ).all()
    return MessagesOut(
        goi_y=[] if pending else last_turn_followups(request, db, rows),
        tin_nhan=[
            MessageOut(
                id=r.id,
                vai_tro=r.vai_tro,  # type: ignore[arg-type]
                noi_dung=r.noi_dung,
                trich_dan=r.trich_dan,
                kiem_chung=r.kiem_chung,
                danh_gia=ratings.get(r.id),
                created_at=r.created_at,
            )
            for r in rows
            if r.noi_dung and r.noi_dung.strip()  # bỏ bước trung gian chỉ có tool_call
        ],
        hanh_dong_cho_xac_nhan=[
            PendingActionOut(
                ma=p.ma,
                ten_cong_cu=p.ten_cong_cu,
                mo_ta=p.mo_ta,
                het_han_luc=p.het_han_luc,
                bo_sung=public_form(p.yeu_cau_bo_sung) if p.trang_thai == "cho_bo_sung" else None,
                canh_bao=public_warning(p.canh_bao),
            )
            for p in pending
        ],
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    summary="Gửi tin nhắn (sua_tu: sửa câu hỏi cuối) -> SSE (token, tool_*, citations, done)",
    response_class=StreamingResponse,
)
def send_message(
    conversation_id: int, body: MessageIn, request: Request, user: Student, db: DbSession, now: Now
) -> StreamingResponse:
    conversation = own_conversation(db, user, conversation_id)  # kiểm tra quyền TRƯỚC khi mở luồng
    check_chat_rate(request, user)
    if body.sua_tu is not None:  # lỗi (404/409) trả JSON, luồng chưa mở
        discard_last_turn(db, conversation, body.sua_tu)
    runner: AgentRunner = request.app.state.runner
    session_factory: Callable[[], Session] = request.app.state.session_factory
    user_id = user.id
    # Trả kết nối về pool ngay: luồng SSE có thể kéo dài hàng chục giây và dùng phiên riêng
    db.close()

    async def events() -> AsyncIterator[str]:
        # Phiên CSDL riêng, sống cùng luồng SSE (phiên của request đóng khi handler trả về)
        with session_factory() as session:
            owner = session.get(NguoiDung, user_id)
            conversation = session.get(HoiThoai, conversation_id)
            assert owner is not None and conversation is not None
            # aclosing: luồng bị ngắt -> đóng vòng lặp Agent TRƯỚC khi đóng phiên CSDL
            # (để nó kịp lưu phần câu trả lời đã hiện, xem AgentRunner._guarded)
            async with aclosing(
                runner.run(session, owner, conversation, body.noi_dung, now)
            ) as stream:
                async for event in stream:
                    yield sse(event)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post(
    "/messages/{message_id}/feedback",
    response_model=FeedbackOut,
    summary="Đánh giá câu trả lời (1 hữu ích / -1 chưa đúng); gửi lại thì ghi đè",
)
def feedback(message_id: int, body: FeedbackIn, user: Student, db: DbSession) -> FeedbackOut:
    message = db.scalar(
        select(TinNhan)
        .join(HoiThoai)
        .where(
            TinNhan.id == message_id,
            TinNhan.vai_tro == "assistant",
            HoiThoai.nguoi_dung_id == user.id,
        )
    )
    if message is None:
        raise not_found("KHONG_TIM_THAY_TIN_NHAN", "Không tìm thấy câu trả lời để đánh giá.")
    rating = db.scalar(
        select(DanhGiaCauTraLoi).where(
            DanhGiaCauTraLoi.tin_nhan_id == message.id, DanhGiaCauTraLoi.nguoi_dung_id == user.id
        )
    )
    if rating is None:
        rating = DanhGiaCauTraLoi(tin_nhan_id=message.id, nguoi_dung_id=user.id, diem=body.diem)
        db.add(rating)
    rating.diem = body.diem
    rating.gop_y = body.gop_y or None
    db.commit()
    return FeedbackOut(tin_nhan_id=message.id, diem=rating.diem, gop_y=rating.gop_y)


# ----------------------------------------------------------------------------- chế độ trình bày
def system_filled(tham_so: dict[str, Any], tham_so_llm: dict[str, Any] | None) -> dict[str, Any]:
    """Tham số do HỆ THỐNG đặt: có trong `tham_so` (thực thi) mà LLM không gửi hoặc gửi khác
    (tiêm ngữ cảnh ghi đè). Lượt hệ thống tự gọi (`tham_so_llm` None): chỉ các tham số ẩn."""
    if tham_so_llm is None:
        return {k: v for k, v in tham_so.items() if k in HIDDEN_PARAMS}
    return {k: v for k, v in tham_so.items() if k not in tham_so_llm or tham_so_llm[k] != v}


def step_label(registry: ToolRegistry, name: str) -> str:
    """Nhãn bước: 'Đang đăng ký học phần' -> 'Đăng ký học phần'; title server -> title."""
    label = tool_label(name, registry.title(name))
    label = label.removeprefix("Đang dùng: ").removeprefix("Đang ").rstrip(".… ")
    return label[:1].upper() + label[1:]


def rewritten_query(result: Any) -> str | None:
    """Câu truy vấn đã viết lại trong kết quả search_regulations (trường `cau_hoi_tra_cuu`)."""
    value = result.get("cau_hoi_tra_cuu") if isinstance(result, dict) else None
    return value if isinstance(value, str) and value.strip() else None


# Trạng thái mà server MCP KHÔNG được gọi ở chính lượt này -> không có token để hiện
NO_TOKEN_STATUSES = ("bi_tu_choi", "cho_xac_nhan", "da_huy")
QUESTION_PREVIEW_CHARS = 200


def token_claims(
    status: str, server_url: str | None, tool: str, args: dict[str, Any]
) -> TraceTokenOut | None:
    """Claim của token assistant_api cấp khi gọi công cụ, dựng lại đúng quy tắc
    `issue_mcp_token` (aud = URL server, scope = công cụ, sub = ma_sv đã tiêm). Không có chuỗi
    token: chỉ để hiện cho hội đồng thấy token bị giới hạn ở đâu."""
    if status in NO_TOKEN_STATUSES or not server_url:
        return None
    settings = get_settings()
    if settings.mcp_auth_mode != "oauth":
        return TraceTokenOut(che_do="token")
    ma_sv = args.get("ma_sv")
    return TraceTokenOut(
        che_do="oauth",
        aud=normalize_resource(server_url),
        scope=tool_scope(tool),
        sub=str(ma_sv) if ma_sv else SERVICE_SUBJECT,
        song_giay=settings.oauth_token_ttl_seconds,
    )


def _text(value: Any) -> str | None:
    return value if isinstance(value, str) and value else None


def passages_of(result: Any) -> list[TracePassageOut] | None:
    """Tóm tắt các đoạn trong kết quả search_regulations (bỏ nội dung)."""
    doan = result.get("doan") if isinstance(result, dict) else None
    if not isinstance(doan, list):
        return None
    out: list[TracePassageOut] = []
    for d in doan:
        if not isinstance(d, dict):
            continue
        so, trang = d.get("so"), d.get("trang")
        content = d.get("noi_dung")
        out.append(
            TracePassageOut(
                so=so if isinstance(so, int) else None,
                van_ban=_text(d.get("van_ban")),
                phien_ban=_text(d.get("phien_ban")),
                loai=_text(d.get("loai")),
                dieu=_text(d.get("dieu")),
                khoan=_text(str(d["khoan"])) if d.get("khoan") is not None else None,
                trang=trang if isinstance(trang, int) else None,
                boc_tai_lieu=isinstance(content, str) and content.lstrip().startswith("<tai_lieu"),
            )
        )
    return out


def confirm_messages(
    messages: Sequence[TinNhan], actions: Sequence[HanhDongChoXacNhan]
) -> dict[int, TraceConfirmOut]:
    """luot_goi_id -> thẻ xác nhận + tin "Xác nhận: <mô tả>" / "Hủy: <mô tả>" sinh viên đã gửi
    (tin đầu tiên khớp, tạo sau lượt gọi gốc; mỗi tin chỉ ghép một thẻ). Không dùng xu_ly_luc (có
    thể là giờ giả lập DEMO_NOW) và không dùng created_at của thẻ (DATETIME2 làm tròn đến giây, có
    thể muộn hơn tin "Xác nhận:" gửi ngay sau) -> so với created_at lượt gọi (mili giây)."""
    used: set[int] = set()
    out: dict[int, TraceConfirmOut] = {}
    for action in sorted(actions, key=lambda a: a.id):
        since = action.luot_goi.created_at
        texts = {CONFIRM_PREFIX + action.mo_ta, CANCEL_PREFIX + action.mo_ta}
        match = next(
            (
                m
                for m in messages
                if m.vai_tro == "user"
                and m.id not in used
                and m.created_at >= since
                and m.noi_dung in texts
            ),
            None,
        )
        if match is not None:
            used.add(match.id)
        out[action.luot_goi_id] = TraceConfirmOut(
            trang_thai=action.trang_thai, tin_nhan_id=match.id if match else None
        )
    return out


def group_questions(
    messages: Sequence[TinNhan],
    calls: Sequence[LuotGoiCongCu],
    confirms: dict[int, TraceConfirmOut] | None = None,
) -> list[TraceQuestionOut]:
    """Mỗi tin 'user' một nhóm: lượt gọi thuộc tin user gần nhất có created_at <= lượt gọi;
    câu trả lời = tin assistant cuối (không tool_calls, có nội dung) trước tin user kế tiếp.
    Lượt cần xác nhận đã được bấm còn thuộc thêm nhóm của tin "Xác nhận:"/"Hủy:" (`confirms`).
    `messages` và `calls` đã sắp theo thời gian."""
    groups: list[tuple[TinNhan, list[int], TinNhan | None]] = []
    for m in messages:
        if m.vai_tro == "user":
            groups.append((m, [], None))
        elif m.vai_tro == "assistant" and groups and not m.tool_calls and m.noi_dung.strip():
            question, ids, _ = groups[-1]
            groups[-1] = (question, ids, m)
    starts = [q.created_at for q, _, _ in groups]
    for c in calls:
        index = max((i for i, s in enumerate(starts) if s <= c.created_at), default=None)
        if index is not None:
            groups[index][1].append(c.id)
        confirm = (confirms or {}).get(c.id)
        if confirm is not None and confirm.tin_nhan_id is not None:
            for question, ids, _ in groups:
                if question.id == confirm.tin_nhan_id and c.id not in ids:
                    ids.append(c.id)
    return [
        TraceQuestionOut(
            tin_nhan_id=q.id,
            noi_dung=q.noi_dung[:QUESTION_PREVIEW_CHARS],
            thoi_diem=q.created_at,
            cong_cu_dua_llm=q.cong_cu_dua_llm,
            luot_goi_ids=ids,
            tra_loi=TraceAnswerOut(
                tin_nhan_id=a.id,
                thoi_gian_ms=a.thoi_gian_ms,
                so_token_vao=a.so_token_vao,
                so_token_ra=a.so_token_ra,
                mo_hinh=a.mo_hinh,
                kiem_chung=a.kiem_chung,
            )
            if a is not None
            else None,
        )
        for q, ids, a in groups
    ]


@router.get(
    "/conversations/{conversation_id}/trace",
    response_model=TraceOut,
    summary="Chế độ trình bày: các lượt gọi công cụ của hội thoại (đọc từ nhật ký)",
)
def conversation_trace(
    conversation_id: int, request: Request, user: Student, db: DbSession
) -> TraceOut:
    """Chỉ bật khi CHE_DO_TRINH_BAY=true; chỉ chủ hội thoại xem được; không trả kết quả công cụ."""
    if not get_settings().che_do_trinh_bay:
        raise not_found("KHONG_BAT_CHE_DO_TRINH_BAY", "Chế độ trình bày đang tắt.")
    own_conversation(db, user, conversation_id)
    registry: ToolRegistry = request.app.state.registry
    rows = db.scalars(
        select(LuotGoiCongCu)
        .where(LuotGoiCongCu.hoi_thoai_id == conversation_id)
        .order_by(LuotGoiCongCu.id)
    ).all()
    messages = db.scalars(
        select(TinNhan)
        .where(TinNhan.hoi_thoai_id == conversation_id, TinNhan.vai_tro != "tool")
        .order_by(TinNhan.created_at, TinNhan.id)
    ).all()
    actions = db.scalars(
        select(HanhDongChoXacNhan).where(HanhDongChoXacNhan.hoi_thoai_id == conversation_id)
    ).all()
    confirms = confirm_messages(messages, actions)
    urls = {ten: dia_chi for ten, dia_chi in db.execute(select(McpServer.ten, McpServer.dia_chi))}
    return TraceOut(
        cau_hoi=group_questions(messages, rows, confirms),
        luot_goi=[
            TraceStepOut(
                id=g.id,
                thoi_diem=g.created_at,
                ten_cong_cu=g.ten_cong_cu,
                nhan=step_label(registry, g.ten_cong_cu),
                mcp_server=g.mcp_server,
                tham_so_llm=g.tham_so_llm,
                tham_so_he_thong_dien=system_filled(g.tham_so or {}, g.tham_so_llm),
                trang_thai=g.trang_thai,
                ly_do=g.ly_do,
                thoi_gian_ms=g.thoi_gian_ms,
                cau_hoi_tra_cuu=rewritten_query(g.ket_qua),
                token=token_claims(
                    g.trang_thai, urls.get(g.mcp_server), g.ten_cong_cu, g.tham_so or {}
                ),
                doan=passages_of(g.ket_qua) if g.ten_cong_cu == "search_regulations" else None,
                xac_nhan=confirms.get(g.id),
            )
            for g in rows
        ],
    )
