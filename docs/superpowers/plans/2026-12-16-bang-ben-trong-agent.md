# Nâng cấp bảng "Bên trong Agent" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bảng "Bên trong Agent" gom theo câu hỏi, hiện công cụ đưa LLM, claim token OAuth, đoạn quy chế tìm được, giám khảo, thời gian/token/mô hình.

**Architecture:** Agent ghi ảnh chụp danh sách công cụ vào dòng `tin_nhan` của sinh viên (cột mới). Endpoint `/trace` giữ `luot_goi` phẳng (thêm `token`, `doan` mỗi lượt) và thêm `cau_hoi` (nhóm theo tin user, kèm số liệu tin trả lời). Web gom lượt theo `luot_goi_ids` của từng câu.

**Tech Stack:** FastAPI, SQLAlchemy 2, SQL Server, pytest; React + TS + Tailwind, TanStack Query, vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-bang-ben-trong-agent-design.md`

## Global Constraints
- Endpoint vẫn 404 `KHONG_BAT_CHE_DO_TRINH_BAY` khi tắt chế độ trình bày; chỉ chủ hội thoại xem.
- Không trả chuỗi token, không trả `noi_dung` đoạn văn bản, không trả `ket_qua` công cụ.
- Không đổi dữ liệu gửi LLM (kết quả `search_regulations` giữ nguyên).
- Tên trường JSON/cột: tiếng Việt không dấu snake_case; code tiếng Anh; chuỗi hiển thị tiếng Việt có dấu.
- SQL: `NVARCHAR(MAX) NULL CHECK (ISJSON(...)=1)`; script nâng cấp chạy lại nhiều lần an toàn.

## Review Focus
- Hội thoại cũ (tin user `cong_cu_dua_llm` NULL) → câu vẫn hiện, khối công cụ ghi "không có dữ liệu (tin cũ)".
- Lượt gọi trước tin user đầu tiên (không có) / câu chưa có tin trả lời (đang chạy, chờ xác nhận) → `tra_loi` null, không lỗi.
- `MCP_AUTH_MODE=token` → `token.che_do = "token"`, không có aud/scope/sub.
- Lượt `bi_tu_choi` (không gọi server) → `token` null.
- `ket_qua` không phải dict hoặc thiếu `doan` → `doan` null.

---

### Task 1: Lưu danh sách công cụ đưa LLM theo câu hỏi

**Files:**
- Create: `database/17_nang_cap_cong_cu_dua_llm.sql`
- Modify: `database/02_assistant_schema.sql` (bảng `tin_nhan`), `backend/src/assistant_api/models/conversation.py` (`TinNhan`), `backend/src/assistant_api/agent/registry.py`, `backend/src/assistant_api/agent/loop.py` (`_loop`), `docs/03-co-so-du-lieu.md`
- Test: `backend/tests/assistant/test_trace.py`

**Interfaces:**
- Produces: `TinNhan.cong_cu_dua_llm: Mapped[dict[str, Any] | None]`; `ToolRegistry.tools_snapshot(policies) -> dict` (staticmethod) trả
  `{"dua": [{"ten", "server", "tham_so_an": list[str]}], "bi_loai": [{"ten", "server", "ly_do"}]}`, sắp theo tên;
  `tham_so_an` = các key của `HIDDEN_PARAMS` có trong `spec.input_schema.properties`; `ly_do`: `"tat"` khi `not policy.bat`, `"khong_cung_cap"` khi `spec is None`.

- [ ] Test `test_tools_snapshot` (đơn vị, dựng `ToolPolicy` tay): tool bật có `ma_sv` → `dua` chứa `{"ten":..., "server":..., "tham_so_an":["ma_sv"]}`; tool `bat=False` → `bi_loai` `ly_do="tat"`; `spec=None` → `"khong_cung_cap"`.
- [ ] Test `test_agent_records_tools_offered`: chạy một lượt chat bằng `script` FakeLLM (như `start_register`), đọc tin `user` cuối → `cong_cu_dua_llm["dua"]` có `register_course` với `tham_so_an == ["ma_sv"]`.
- [ ] Chạy → FAIL.
- [ ] Script 17 (`IF COL_LENGTH(N'dbo.tin_nhan', N'cong_cu_dua_llm') IS NULL ALTER TABLE ... ADD cong_cu_dua_llm NVARCHAR(MAX) NULL CONSTRAINT chk_tn_cong_cu CHECK (ISJSON(cong_cu_dua_llm)=1)`), thêm cột vào 02, model, `tools_snapshot`; trong `_loop` sau `tools = ...`: tin `user` mới nhất của hội thoại, nếu `cong_cu_dua_llm is None` thì gán snapshot rồi commit.
- [ ] Chạy script 17 lên `tlhv_assistant` (sqlcmd), chạy test → PASS; `pytest -q tests/assistant` không vỡ.

### Task 2: Endpoint `/trace` trả token, đoạn quy chế, nhóm câu hỏi

**Files:**
- Modify: `backend/src/assistant_api/schemas.py`, `backend/src/assistant_api/routers/conversations.py`, `docs/04-api.md`
- Test: `backend/tests/assistant/test_trace.py`

**Interfaces:**
- Consumes: `TinNhan.cong_cu_dua_llm` (Task 1); `tool_scope`, `normalize_resource` (`src/shared/oauth.py`); `McpServer.dia_chi`.
- Produces (schema):
  - `TraceTokenOut{che_do: "oauth"|"token", aud: str|None, scope: str|None, sub: str|None, song_giay: int|None}`
  - `TracePassageOut{so: int|None, van_ban: str|None, phien_ban: str|None, loai: str|None, dieu: str|None, khoan: str|None, trang: int|None, boc_tai_lieu: bool}`
  - `TraceStepOut` thêm `token: TraceTokenOut|None = None`, `doan: list[TracePassageOut]|None = None`
  - `TraceAnswerOut{tin_nhan_id, thoi_gian_ms, so_token_vao, so_token_ra, mo_hinh, kiem_chung: dict|None}`
  - `TraceQuestionOut{tin_nhan_id, noi_dung, thoi_diem, cong_cu_dua_llm: dict|None, luot_goi_ids: list[int], tra_loi: TraceAnswerOut|None}`
  - `TraceOut{luot_goi, cau_hoi: list[TraceQuestionOut] = []}`
  - Hàm thuần: `token_claims(step_status: str, server_url: str|None, tool: str, args: dict) -> TraceTokenOut|None`; `passages_of(result: Any) -> list[TracePassageOut]|None`; `group_questions(messages: list[TinNhan], calls: list[LuotGoiCongCu]) -> list[TraceQuestionOut]`.
- Quy tắc: token null khi `trang_thai == "bi_tu_choi"`; `sub` = `args["ma_sv"]` hoặc `"assistant_api"` (SERVICE_SUBJECT); `song_giay = oauth_token_ttl_seconds`. Lượt thuộc tin user gần nhất có `created_at <= call.created_at`; `tra_loi` = tin assistant cuối (không `tool_calls`, `noi_dung` khác rỗng) trước tin user kế. `noi_dung` câu hỏi cắt 200 ký tự.

- [ ] Test `test_token_claims`: oauth → `aud == normalize_resource(url)`, `scope == "mcp:tool:get_transcript"`, `sub == "SV22001"`, `song_giay == 60`; `bi_tu_choi` → None; monkeypatch `mcp_auth_mode="token"` → `che_do=="token"` và `aud is None`.
- [ ] Test `test_passages_of`: ket_qua có 2 đoạn (một `loai="hoi_dap"`, nội dung bắt đầu `<tai_lieu`) → 2 phần tử, `boc_tai_lieu` True, không có khóa `noi_dung`; `None`/list/dict thiếu `doan` → None.
- [ ] Test `test_trace_groups_by_question`: tạo 2 tin user + lượt gọi + tin assistant (có `kiem_chung`, `mo_hinh`) xen kẽ trong db → `cau_hoi` 2 phần tử, `luot_goi_ids` đúng, `tra_loi.mo_hinh`, `kiem_chung` khớp; câu cuối không có trả lời → `tra_loi is None`; `cong_cu_dua_llm` None với tin cũ.
- [ ] Sửa `test_trace_shows_rewritten_query_only`: vẫn không có `ket_qua`; `doan` giờ là list tóm tắt không có `noi_dung`.
- [ ] Chạy → FAIL; cài đặt; chạy `pytest -q tests/assistant/test_trace.py` → PASS; `ruff check src`.

### Task 3: Giao diện bảng gom theo câu hỏi

**Files:**
- Modify: `web/src/lib/types.ts`, `web/src/lib/presentation.ts`, `web/src/components/chat/TracePanel.tsx`, `docs/08-giao-dien.md`
- Test: `web/src/lib/presentation.test.ts` (tạo nếu chưa có)

**Interfaces:**
- Consumes: response Task 2.
- Produces: `groupTrace(res: TraceResponse): { question: TraceQuestion | null; steps: TraceStep[] }[]` — theo thứ tự câu; lượt không thuộc câu nào (id không nằm trong `luot_goi_ids` nào) gom vào nhóm `question: null` đặt đầu; `passageLabel(p: TracePassage): string` → `"Quy chế ĐT (2023) · Điều 12 · Khoản 2 · tr. 5"` (bỏ phần thiếu).

- [ ] Test vitest `groupTrace` (2 câu, 1 lượt mồ côi) và `passageLabel` (đủ / thiếu khoản, trang).
- [ ] Chạy `npx vitest run src/lib/presentation.test.ts` → FAIL; cài đặt.
- [ ] `TracePanel`: mỗi nhóm một khối `<details>` (câu cuối `open`), tiêu đề “Câu n: …”, dòng số liệu (⏱ giây kiểu Việt Nam, token, mô hình), khối “LLM được đưa N công cụ · ẩn: ma_sv, ma_khoa · bị loại: …” (tin cũ → “không có dữ liệu (tin cũ)”), mỗi bước thêm thời gian ms, dòng 🔑 token (oauth: aud/scope/sub/“sống 60 s”; token: “Bearer nội bộ”), danh sách đoạn với nhãn “hỏi đáp cán bộ” khi `loai==="hoi_dap"` và ghi chú “bọc trong <tai_lieu>”; cuối nhóm: “Giám khảo: x/y ý có căn cứ”.
- [ ] `npx vitest run`, `npx tsc --noEmit` (hoặc `npm run build`) → PASS. Mở web chế độ trình bày, hỏi một câu quy chế, chụp màn hình kiểm tra.
