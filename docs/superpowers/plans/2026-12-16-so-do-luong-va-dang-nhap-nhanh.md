# Sơ đồ luồng + đăng nhập nhanh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Sơ đồ luồng trực tiếp trong bảng "Bên trong Agent" và nút đăng nhập nhanh lấy từ `.env`.
**Spec:** `docs/superpowers/specs/2026-12-16-so-do-luong-va-dang-nhap-nhanh-design.md`
**Tech Stack:** FastAPI/pytest; React/TS/Tailwind/vitest.

## Global Constraints
- Không hard-code mật khẩu; không thêm API đăng nhập mới.
- Code tiếng Anh, chuỗi hiển thị tiếng Việt có dấu. Sơ đồ chỉ ở chế độ trình bày.

## Review Focus
- Sự kiện đến khi state đang nghỉ / sau `done` (vd `tool_end` trễ) → không vỡ, không sáng sai.
- Server không có trong danh sách 5 server (quản trị thêm server mới) → hiện ô "server khác".
- Nhiều công cụ liên tiếp trong một câu → các server đã gọi đều giữ dấu "đã gọi".
- `VITE_DEMO_ACCOUNTS` có mục thiếu `|`, khoảng trắng thừa → bỏ mục sai, cắt khoảng trắng.
- Hủy giữa chừng (abort) → sơ đồ về nghỉ.

### Task 1: `tool_start` mang tên server
**Files:** `backend/src/assistant_api/agent/loop.py`, `backend/tests/assistant/test_agent_loop.py`, `docs/04-api.md`, `web/src/lib/types.ts`
- [ ] Test: trong test có sẵn ở dòng ~346 (`starts = ...`), thêm assert mỗi `tool_start` có `server` đúng tên server của công cụ. Chạy → FAIL.
- [ ] `tool_start` payload thêm `"server": policy.server`. Chạy → PASS; `pytest -q tests`.

### Task 2: `flowReducer`
**Files:** create `web/src/lib/flow.ts`, `web/src/lib/flow.test.ts`
**Interfaces (produces):**
- `FLOW_SERVERS = ['dao_tao','ctsv','tai_chinh','quy_che','thu_vien'] as const`
- `type FlowPhase = 'idle'|'thinking'|'tool'|'answering'|'verifying'|'waiting'|'error'`
- `interface FlowState { phase; server: string|null; tool: string|null; used: string[] }`
- `type FlowAction = {type:'start'} | {type:'reset'} | AgentEvent`
- `initialFlow: FlowState`; `flowReducer(s, a): FlowState`; `flowCaption(s): string`
- `downstream(server): 'qlsv'|'rag'` (quy_che → rag)
- [ ] Tests: start→thinking (used reset); tool_start→tool + server + tool + used thêm (không trùng); tool_end→thinking; token→answering; verifying→verifying; pending_action→waiting; done→idle giữ used; error→error; sự kiện ở idle (tool_end) giữ idle; caption cho tool chứa `mcp:tool:<ten>`.
- [ ] Cài đặt; vitest PASS.

### Task 3: `FlowDiagram` + nối vào ChatPage/TracePanel
**Files:** create `web/src/components/chat/FlowDiagram.tsx`; modify `TracePanel.tsx` (prop `flow?: FlowState`), `ChatPage.tsx` (`useReducer(flowReducer, initialFlow)`; dispatch `start` trong runStream, mỗi event trong onEvent, `reset` khi abort/đổi hội thoại), `docs/08-giao-dien.md`
- [ ] SVG; cạnh đang chạy tô màu primary + nét đứt chạy (tắt khi reduced motion); server đã gọi viền xanh; dòng caption dưới sơ đồ.
- [ ] `tsc -b`, vitest, xem thử trên web.

### Task 4: Đăng nhập nhanh
**Files:** create `web/src/lib/demoAccounts.ts` + test; modify `web/src/pages/LoginPage.tsx`, `web/vite.config.ts` (`envDir: '..'`), `web/src/vite-env.d.ts` (khai báo biến), `.env.example`, `README.md`, `docs/08-giao-dien.md`
**Interfaces:** `interface DemoAccount {label: string; email: string; password: string}`; `parseDemoAccounts(raw: string|undefined): DemoAccount[]`
- [ ] Tests: chuỗi rỗng/undefined → []; 2 mục hợp lệ; mục thiếu phần → bỏ; cắt khoảng trắng.
- [ ] LoginPage: hàng nút "Đăng nhập nhanh (demo)" dưới form; bấm → điền + đăng nhập. `tsc -b`, vitest.
