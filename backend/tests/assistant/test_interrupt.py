"""Lượt trả lời bị ngắt giữa chừng (sinh viên bấm "Dừng", đóng tab, rớt mạng).

- Phần chữ đã hiện được lưu kèm ghi chú "đã dừng" (tải lại trang thấy đúng như lúc dừng).
- Công cụ đã chạy vẫn có dòng nhật ký (quy tắc 3); lời gọi MCP không bị hủy giữa chừng.
"""

from collections.abc import Callable
from contextlib import aclosing
from typing import Any

import anyio
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.assistant_api.agent.executor import invoke
from src.assistant_api.agent.llm import FakeLLM, FakeResponse
from src.assistant_api.agent.loop import (
    INTERRUPTED_NOTE,
    AgentEvent,
    AgentRunner,
    TurnProgress,
    interrupted_text,
)
from src.assistant_api.models import HoiThoai, LuotGoiCongCu, NguoiDung, TinNhan
from src.shared.time import now
from tests.assistant.conftest import login
from tests.assistant.test_agent_loop import new_conversation


# ----- đơn vị --------------------------------------------------------------------
def test_progress_tracks_current_step_text() -> None:
    p = TurnProgress()
    p.see(AgentEvent("token", {"text": "Để em "}))
    p.see(AgentEvent("token", {"text": "tra cứu"}))
    p.see(AgentEvent("tool_start", {"ten": "x", "nhan": "x"}))  # chữ trước công cụ đã lưu riêng
    p.see(AgentEvent("tool_end", {"ten": "x", "trang_thai": "thanh_cong"}))
    p.see(AgentEvent("token", {"text": "Theo quy chế"}))
    assert p.text == "Theo quy chế" and not p.answered
    p.see(AgentEvent("reset_text", {}))
    assert p.text == ""


@pytest.mark.parametrize("kind", ["citations", "verifying", "done", "error"])
def test_progress_answered_after_final_events(kind: str) -> None:
    p = TurnProgress()
    p.see(AgentEvent(kind, {}))
    assert p.answered


def test_interrupted_text() -> None:
    assert interrupted_text("  Theo quy chế  ") == f"Theo quy chế\n\n{INTERRUPTED_NOTE}"
    assert interrupted_text("") == INTERRUPTED_NOTE


# ----- lời gọi MCP không bị hủy giữa chừng ------------------------------------
class SlowClient:
    """MCP client giả: trả kết quả sau một khoảng chờ."""

    def __init__(self) -> None:
        self.finished = False

    async def call_tool(self, server: str, name: str, args: dict[str, Any], **_: Any) -> Any:
        await anyio.sleep(0.2)
        self.finished = True

        class Result:
            input_required = None
            ok = True
            data = {"thanh_cong": True}
            error = None

        return Result()


def test_tool_call_survives_cancellation() -> None:
    client = SlowClient()
    seen: list[str] = []

    async def main() -> None:
        with anyio.CancelScope() as scope:

            async def cancel_soon() -> None:
                await anyio.sleep(0.02)
                scope.cancel()  # như Starlette khi trình duyệt ngắt kết nối

            async with anyio.create_task_group() as tg:
                tg.start_soon(cancel_soon)
                outcome = await invoke(client, "dao_tao", "get_student_profile", {})  # type: ignore[arg-type]
                seen.append(outcome.status)  # người gọi ghi nhật ký ngay tại đây
                await anyio.sleep(1)  # điểm chờ kế tiếp mới bị hủy

    anyio.run(main)
    assert client.finished and seen == ["thanh_cong"]


# ----- cả lượt --------------------------------------------------------------------
def _run_until(
    runner: AgentRunner,
    db: Session,
    user: NguoiDung,
    conversation: HoiThoai,
    stop: Callable[[list[AgentEvent]], bool],
) -> list[AgentEvent]:
    """Chạy một lượt, tới khi `stop(events)` đúng thì đóng luồng (như router khi mất kết nối)."""
    events: list[AgentEvent] = []

    async def main() -> None:
        stream = runner.run(db, user, conversation, "Em bị F môn CTDL thì sao ạ?", now())
        try:
            async for event in stream:
                events.append(event)
                if stop(events):
                    break
        finally:
            await stream.aclose()

    anyio.run(main)
    return events


def _assistant_messages(db: Session, conversation_id: int) -> list[TinNhan]:
    db.expire_all()
    return list(
        db.scalars(
            select(TinNhan)
            .where(TinNhan.hoi_thoai_id == conversation_id, TinNhan.vai_tro == "assistant")
            .order_by(TinNhan.id)
        )
    )


def test_stop_mid_answer_saves_partial_and_keeps_log(
    client: TestClient,
    student: NguoiDung,
    db: Session,
    script: Callable[..., FakeLLM],
    search_calls: list,
) -> None:
    script(
        FakeResponse(tool_calls=[("search_regulations", {"cau_hoi": "học lại môn bị F"})]),
        FakeResponse(text="Em phải đăng ký học lại học phần đó [1]."),
    )
    cid = new_conversation(client, login(client, student.email))
    conversation = db.get(HoiThoai, cid)
    runner: AgentRunner = client.app.state.runner  # type: ignore[attr-defined]

    tokens = 0

    def after_two_tokens(events: list[AgentEvent]) -> bool:
        nonlocal tokens
        tokens += events[-1].event == "token"
        return tokens == 2

    events = _run_until(runner, db, student, conversation, after_two_tokens)

    shown = "".join(e.data["text"] for e in events if e.event == "token")
    assert shown == "Em phải đăng ký "  # FakeLLM truyền 8 ký tự một lần
    last = _assistant_messages(db, cid)[-1]
    assert last.noi_dung == f"{shown.strip()}\n\n{INTERRUPTED_NOTE}"
    assert last.tool_calls is None

    (log,) = db.scalars(select(LuotGoiCongCu).where(LuotGoiCongCu.hoi_thoai_id == cid)).all()
    assert log.trang_thai == "thanh_cong" and log.ten_cong_cu == "search_regulations"


def test_stop_before_any_text_saves_note_only(
    client: TestClient,
    student: NguoiDung,
    db: Session,
    script: Callable[..., FakeLLM],
    search_calls: list,
) -> None:
    script(
        FakeResponse(tool_calls=[("search_regulations", {"cau_hoi": "học lại"})]),
        FakeResponse(text="Không dùng tới."),
    )
    cid = new_conversation(client, login(client, student.email))
    runner: AgentRunner = client.app.state.runner  # type: ignore[attr-defined]

    _run_until(runner, db, student, db.get(HoiThoai, cid), lambda ev: ev[-1].event == "tool_start")

    assert _assistant_messages(db, cid)[-1].noi_dung == INTERRUPTED_NOTE


def test_finished_answer_is_not_duplicated(
    client: TestClient,
    student: NguoiDung,
    db: Session,
    script: Callable[..., FakeLLM],
) -> None:
    script(FakeResponse(text="Chào em."))
    cid = new_conversation(client, login(client, student.email))
    runner: AgentRunner = client.app.state.runner  # type: ignore[attr-defined]

    _run_until(runner, db, student, db.get(HoiThoai, cid), lambda ev: ev[-1].event == "done")

    (answer,) = _assistant_messages(db, cid)
    assert answer.noi_dung == "Chào em."


class SlowLLM(FakeLLM):
    """FakeLLM có điểm chờ giữa các đoạn chữ (để bị hủy ĐÚNG lúc đang chờ LLM)."""

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]):  # type: ignore[override]
        async for item in super().stream(messages, tools):
            await anyio.sleep(0.05)
            yield item


def test_cancelled_while_waiting_for_llm_saves_partial(
    client: TestClient,
    student: NguoiDung,
    db: Session,
) -> None:
    """Đường Starlette dùng thật (ASGI 2.3): HỦY cả lượt tại điểm `await` đang chờ."""
    llm = SlowLLM([FakeResponse(text="Theo quy chế, em được thi lại một lần.")])
    runner = AgentRunner(client.app.state.runner.registry, llm)  # type: ignore[attr-defined]
    cid = new_conversation(client, login(client, student.email))
    conversation = db.get(HoiThoai, cid)
    shown: list[str] = []

    async def main() -> None:
        with anyio.move_on_after(0.13):  # nhận được 2 đoạn rồi bị hủy giữa chừng
            async with aclosing(runner.run(db, student, conversation, "Thi lại?", now())) as s:
                async for event in s:
                    if event.event == "token":
                        shown.append(event.data["text"])

    anyio.run(main)
    assert shown  # đã hiện một phần
    last = _assistant_messages(db, cid)[-1]
    assert last.noi_dung == f"{''.join(shown).strip()}\n\n{INTERRUPTED_NOTE}"
