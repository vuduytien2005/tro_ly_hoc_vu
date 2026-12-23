"""Chế độ trình bày: API trace lượt gọi công cụ của một hội thoại (đọc từ luot_goi_cong_cu)."""

from collections.abc import Callable

import pytest
import respx
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from src.assistant_api.agent.llm import FakeLLM, FakeResponse
from src.assistant_api.models import LuotGoiCongCu, NguoiDung
from src.assistant_api.routers.conversations import rewritten_query, system_filled
from src.shared.config import get_settings
from tests.assistant.conftest import login
from tests.assistant.test_actions import REGISTERED, confirm, start_register


@pytest.fixture
def presentation(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "che_do_trinh_bay", True)


def trace(client: TestClient, headers: dict[str, str], cid: int) -> list[dict]:
    r = client.get(f"/api/conversations/{cid}/trace", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["luot_goi"]


def llm_steps(steps: list[dict], name: str) -> list[dict]:
    return [s for s in steps if s["ten_cong_cu"] == name and s["tham_so_llm"] is not None]


def test_trace_disabled_404(
    client: TestClient, student: NguoiDung, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "che_do_trinh_bay", False)
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    r = client.get(f"/api/conversations/{cid}/trace", headers=headers)
    assert r.status_code == 404
    assert r.json()["code"] == "KHONG_BAT_CHE_DO_TRINH_BAY"


def test_trace_lists_calls_with_injected_ma_sv(
    presentation: None,
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    headers = login(client, student.email)
    cid, _ = start_register(client, headers, script, qlsv_mock)
    steps = trace(client, headers, cid)
    (step,) = llm_steps(steps, "register_course")
    assert step["tham_so_llm"] == {"ma_lop": "IT004.02"}
    assert step["tham_so_he_thong_dien"] == {"ma_sv": student.ma_sv}
    assert step["trang_thai"] == "cho_xac_nhan"
    assert step["nhan"] and step["mcp_server"] == "dao_tao"
    assert all("ket_qua" not in s for s in steps)
    assert [s["id"] for s in steps] == sorted(s["id"] for s in steps)


def test_trace_shows_override(
    presentation: None,
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    headers = login(client, student.email)
    cid, _ = start_register(
        client, headers, script, qlsv_mock, {"ma_lop": "IT004.02", "ma_sv": "SV99999"}
    )
    (step,) = llm_steps(trace(client, headers, cid), "register_course")
    assert step["tham_so_llm"]["ma_sv"] == "SV99999"
    assert step["tham_so_he_thong_dien"]["ma_sv"] == student.ma_sv


def test_trace_shows_rewritten_query_only(
    presentation: None, client: TestClient, student: NguoiDung, db: Session
) -> None:
    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    for result in (
        {
            "doan": [{"noi_dung": "<tai_lieu>...</tai_lieu>"}],
            "cau_hoi_tra_cuu": "học phần không đạt",
        },
        {"doan": []},
    ):
        db.add(
            LuotGoiCongCu(
                hoi_thoai_id=cid,
                nguoi_dung_id=student.id,
                mcp_server="quy_che",
                ten_cong_cu="search_regulations",
                tham_so={"ma_khoa": "K22", "cau_hoi": "rớt môn"},
                tham_so_llm={"cau_hoi": "rớt môn"},
                trang_thai="thanh_cong",
                ket_qua=result,
            )
        )
    db.commit()
    first, second = trace(client, headers, cid)
    assert first["cau_hoi_tra_cuu"] == "học phần không đạt"
    assert second["cau_hoi_tra_cuu"] is None
    assert "ket_qua" not in first  # không lộ kết quả công cụ
    assert [set(d) for d in first["doan"]] == [
        {"so", "van_ban", "phien_ban", "loai", "dieu", "khoan", "trang", "boc_tai_lieu"}
    ]  # chỉ tóm tắt, không có noi_dung
    assert first["doan"][0]["boc_tai_lieu"] is True
    assert second["doan"] == []


def test_rewritten_query_helper() -> None:
    assert rewritten_query({"cau_hoi_tra_cuu": "x"}) == "x"
    assert rewritten_query({"cau_hoi_tra_cuu": " "}) is None
    assert rewritten_query([{"cau_hoi_tra_cuu": "x"}]) is None
    assert rewritten_query(None) is None


def test_trace_system_call_has_null_llm_args() -> None:
    assert system_filled({"ma_sv": "SV1", "ma_lop": "X", "chi_kiem_tra": True}, None) == {
        "ma_sv": "SV1",
        "chi_kiem_tra": True,
    }
    assert system_filled({"ma_lop": ["A", "B"]}, {"ma_lop": ["A", "B"]}) == {}


def test_trace_after_confirm_updates_status(
    presentation: None,
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    qlsv_mock.post("/internal/students/SV22001/registrations").respond(201, json=REGISTERED)
    headers = login(client, student.email)
    cid, events = start_register(client, headers, script, qlsv_mock)
    (before,) = llm_steps(trace(client, headers, cid), "register_course")
    script(FakeResponse(text="Xong."))
    assert confirm(client, headers, dict(events)["pending_action"]["ma"]).status_code == 200
    (after,) = llm_steps(trace(client, headers, cid), "register_course")
    assert after["id"] == before["id"]
    assert after["trang_thai"] == "thanh_cong"


def test_trace_other_student_404(
    presentation: None, client: TestClient, student: NguoiDung, other_student: NguoiDung
) -> None:
    owner = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=owner).json()["id"]
    r = client.get(f"/api/conversations/{cid}/trace", headers=login(client, other_student.email))
    assert r.status_code == 404 and r.json()["code"] == "KHONG_TIM_THAY_HOI_THOAI"


def test_health_reports_presentation_flag(presentation: None, client: TestClient) -> None:
    assert client.get("/health").json()["che_do_trinh_bay"] is True


# ---- Nâng cấp 17: danh sách công cụ đưa LLM theo câu hỏi ----


def _policy(name: str, *, bat: bool = True, props: tuple[str, ...] = ("ma_sv",), spec: bool = True):
    from src.assistant_api.agent.registry import ToolPolicy
    from src.assistant_api.mcp_client.client import ToolSpec

    schema = {"type": "object", "properties": {p: {"type": "string"} for p in props}}
    return ToolPolicy(
        server="dao_tao",
        name=name,
        muc_rui_ro="doc",
        can_xac_nhan=False,
        bat=bat,
        spec=ToolSpec(server="dao_tao", name=name, description="d", input_schema=schema)
        if spec
        else None,
    )


def test_tools_snapshot() -> None:
    from src.assistant_api.agent.registry import ToolRegistry

    snap = ToolRegistry.tools_snapshot(
        {
            "get_transcript": _policy("get_transcript", props=("ma_sv", "hoc_ky")),
            "borrow_book": _policy("borrow_book", bat=False),
            "old_tool": _policy("old_tool", spec=False),
        }
    )
    assert snap["dua"] == [{"ten": "get_transcript", "server": "dao_tao", "tham_so_an": ["ma_sv"]}]
    assert snap["bi_loai"] == [
        {"ten": "borrow_book", "server": "dao_tao", "ly_do": "tat"},
        {"ten": "old_tool", "server": "dao_tao", "ly_do": "khong_cung_cap"},
    ]


def test_agent_records_tools_offered(
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
    db: Session,
) -> None:
    from sqlalchemy import select

    from src.assistant_api.models import TinNhan

    headers = login(client, student.email)
    cid, _ = start_register(client, headers, script, qlsv_mock)
    db.expire_all()
    row = db.scalars(
        select(TinNhan)
        .where(TinNhan.hoi_thoai_id == cid, TinNhan.vai_tro == "user")
        .order_by(TinNhan.id.desc())
    ).first()
    assert row is not None and row.cong_cu_dua_llm is not None
    (reg,) = [t for t in row.cong_cu_dua_llm["dua"] if t["ten"] == "register_course"]
    assert reg["tham_so_an"] == ["ma_sv", "chi_kiem_tra"]


# ---- Token OAuth, đoạn quy chế, nhóm theo câu hỏi ----

URL = "http://127.0.0.1:9101/mcp"


def test_token_claims_oauth(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.assistant_api.routers.conversations import token_claims
    from src.shared.oauth import normalize_resource

    monkeypatch.setattr(get_settings(), "mcp_auth_mode", "oauth")
    tok = token_claims("thanh_cong", URL, "get_transcript", {"ma_sv": "SV22001"})
    assert tok is not None
    assert tok.che_do == "oauth"
    assert tok.aud == normalize_resource(URL)
    assert tok.scope == "mcp:tool:get_transcript"
    assert tok.sub == "SV22001"
    assert tok.song_giay == get_settings().oauth_token_ttl_seconds
    assert token_claims("thanh_cong", URL, "list_documents", {}).sub == "assistant_api"


def test_token_claims_none_when_server_not_called() -> None:
    from src.assistant_api.routers.conversations import token_claims

    for status in ("bi_tu_choi", "cho_xac_nhan", "da_huy"):
        assert token_claims(status, URL, "register_course", {"ma_sv": "SV1"}) is None
    assert token_claims("thanh_cong", None, "x", {}) is None  # server đã bị xóa


def test_token_claims_static_token_mode(monkeypatch: pytest.MonkeyPatch) -> None:
    from src.assistant_api.routers.conversations import token_claims

    monkeypatch.setattr(get_settings(), "mcp_auth_mode", "token")
    tok = token_claims("thanh_cong", URL, "get_transcript", {"ma_sv": "SV1"})
    assert tok is not None and tok.che_do == "token"
    assert tok.aud is None and tok.scope is None and tok.sub is None


def test_passages_of() -> None:
    from src.assistant_api.routers.conversations import passages_of

    result = {
        "doan": [
            {
                "so": 1,
                "van_ban": "Quy chế ĐT",
                "phien_ban": "2023",
                "loai": "quy_che",
                "dieu": "Điều 12. Học lại",
                "khoan": "2",
                "trang": 5,
                "noi_dung": '<tai_lieu so="1">\nabc\n</tai_lieu>',
            },
            {"so": 2, "van_ban": "Hỏi đáp cán bộ", "loai": "hoi_dap", "noi_dung": "trần"},
        ]
    }
    first, second = passages_of(result)
    assert first.so == 1 and first.dieu == "Điều 12. Học lại" and first.trang == 5
    assert first.boc_tai_lieu is True
    assert second.loai == "hoi_dap" and second.boc_tai_lieu is False
    assert "noi_dung" not in first.model_dump()
    assert passages_of(None) is None
    assert passages_of([{"doan": []}]) is None
    assert passages_of({"ghi_chu": "x"}) is None
    assert passages_of({"doan": []}) == []


def test_trace_groups_by_question(
    presentation: None, client: TestClient, student: NguoiDung, db: Session
) -> None:
    from datetime import datetime, timedelta

    from src.assistant_api.models import TinNhan

    headers = login(client, student.email)
    cid = client.post("/api/conversations", json={}, headers=headers).json()["id"]
    t0 = datetime(2026, 12, 16, 9, 0, 0)

    def at(sec: int) -> datetime:
        return t0 + timedelta(seconds=sec)

    def call(sec: int) -> LuotGoiCongCu:
        row = LuotGoiCongCu(
            hoi_thoai_id=cid,
            nguoi_dung_id=student.id,
            mcp_server="tai_chinh",
            ten_cong_cu="get_tuition_status",
            tham_so={"ma_sv": student.ma_sv},
            tham_so_llm={},
            trang_thai="thanh_cong",
            thoi_gian_ms=40,
            created_at=at(sec),
        )
        db.add(row)
        return row

    snap = {
        "dua": [{"ten": "get_tuition_status", "server": "tai_chinh", "tham_so_an": ["ma_sv"]}],
        "bi_loai": [],
    }
    q1 = TinNhan(
        hoi_thoai_id=cid,
        vai_tro="user",
        noi_dung="Học phí kỳ này?",
        cong_cu_dua_llm=snap,
        created_at=at(0),
    )
    db.add(q1)
    c1 = call(1)
    db.add(
        TinNhan(
            hoi_thoai_id=cid,
            vai_tro="assistant",
            noi_dung="",
            tool_calls=[{"id": "a"}],
            created_at=at(2),
        )
    )
    a1 = TinNhan(
        hoi_thoai_id=cid,
        vai_tro="assistant",
        noi_dung="Em còn nợ 0 đồng.",
        thoi_gian_ms=3200,
        so_token_vao=900,
        so_token_ra=50,
        mo_hinh="gemini/flash",
        kiem_chung={"tong": 2, "co_can_cu": 1, "y": [], "mo_hinh": "m", "thoi_gian_ms": 9},
        created_at=at(3),
    )
    db.add(a1)
    q2 = TinNhan(hoi_thoai_id=cid, vai_tro="user", noi_dung="x" * 300, created_at=at(10))
    db.add(q2)
    c2 = call(11)
    db.commit()

    r = client.get(f"/api/conversations/{cid}/trace", headers=headers)
    assert r.status_code == 200, r.text
    first, second = r.json()["cau_hoi"]
    assert first["tin_nhan_id"] == q1.id and first["luot_goi_ids"] == [c1.id]
    assert first["cong_cu_dua_llm"] == snap
    assert first["tra_loi"]["tin_nhan_id"] == a1.id
    assert first["tra_loi"]["mo_hinh"] == "gemini/flash"
    assert first["tra_loi"]["thoi_gian_ms"] == 3200
    assert first["tra_loi"]["kiem_chung"]["co_can_cu"] == 1
    assert second["luot_goi_ids"] == [c2.id]
    assert second["tra_loi"] is None
    assert second["cong_cu_dua_llm"] is None
    assert len(second["noi_dung"]) <= 200


# ---- Lượt gọi cần xác nhận: hiện ở câu gốc (chờ) VÀ câu "Xác nhận:" (thực thi) ----


def test_trace_confirmed_call_in_both_questions(
    presentation: None,
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    qlsv_mock.post("/internal/students/SV22001/registrations").respond(201, json=REGISTERED)
    headers = login(client, student.email)
    cid, events = start_register(client, headers, script, qlsv_mock)
    script(FakeResponse(text="Đã đăng ký xong lớp IT004.02 cho em."))
    assert confirm(client, headers, dict(events)["pending_action"]["ma"]).status_code == 200

    data = client.get(f"/api/conversations/{cid}/trace", headers=headers).json()
    asked, confirmed = data["cau_hoi"]
    (reg,) = llm_steps(data["luot_goi"], "register_course")
    assert reg["id"] in asked["luot_goi_ids"] and reg["id"] in confirmed["luot_goi_ids"]
    assert confirmed["noi_dung"].startswith("Xác nhận:")
    assert reg["xac_nhan"] == {"trang_thai": "da_xac_nhan", "tin_nhan_id": confirmed["tin_nhan_id"]}
    assert asked["tra_loi"] is not None and confirmed["tra_loi"] is not None


def test_trace_cancelled_call(
    presentation: None,
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    headers = login(client, student.email)
    cid, events = start_register(client, headers, script, qlsv_mock)
    ma = dict(events)["pending_action"]["ma"]
    assert client.post(f"/api/actions/{ma}/cancel", headers=headers).status_code == 200

    data = client.get(f"/api/conversations/{cid}/trace", headers=headers).json()
    asked, cancelled = data["cau_hoi"]
    (reg,) = llm_steps(data["luot_goi"], "register_course")
    assert reg["xac_nhan"] == {"trang_thai": "da_huy", "tin_nhan_id": cancelled["tin_nhan_id"]}
    assert reg["id"] in cancelled["luot_goi_ids"]


def test_trace_pending_call_has_no_confirm_message(
    presentation: None,
    client: TestClient,
    student: NguoiDung,
    script: Callable[..., FakeLLM],
    qlsv_mock: respx.MockRouter,
) -> None:
    headers = login(client, student.email)
    cid, _ = start_register(client, headers, script, qlsv_mock)
    data = client.get(f"/api/conversations/{cid}/trace", headers=headers).json()
    (reg,) = llm_steps(data["luot_goi"], "register_course")
    assert reg["xac_nhan"] == {"trang_thai": "cho", "tin_nhan_id": None}
    assert len(data["cau_hoi"]) == 1
