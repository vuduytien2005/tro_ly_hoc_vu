# Sơ đồ luồng trực tiếp + đăng nhập nhanh — thiết kế (16/12/2026)

## Mục đích
Demo trước hội đồng: (1) nhìn thấy kiến trúc chạy thật — yêu cầu đi qua những thành phần nào,
token OAuth gắn ở đâu, khi nào dừng chờ sinh viên xác nhận; (2) đổi tài khoản nhanh khi demo.

## Cách đã cân nhắc
- Sơ đồ: chạy theo sự kiện SSE có sẵn (ĐÃ CHỌN) vs. phát lại từ nhật ký `/trace` (để sau nếu cần).
- Đăng nhập nhanh: (a) danh sách từ `.env` (`VITE_DEMO_ACCOUNTS`), nút chỉ điền form và gọi API
  đăng nhập thường (ĐÃ CHỌN — không hard-code mật khẩu, không cửa sau); (b) ghi cứng trong code
  (trái quy tắc "không hard-code mật khẩu"); (c) API `demo-login` không mật khẩu (cửa sau nếu quên tắt).

## Sơ đồ luồng
- Đặt ở đầu bảng "Bên trong Agent" (chỉ chế độ trình bày). SVG cố định, các nút:
  Sinh viên · assistant_api · LLM · 5 MCP server (dao_tao, ctsv, tai_chinh, quy_che, thu_vien) ·
  qlsv_api · RAG (ChromaDB + BM25).
- Trạng thái là hàm thuần `flowReducer(state, action)` (`web/src/lib/flow.ts`), action = sự kiện SSE
  + `start` (sinh viên gửi) + `reset`:
  - `start` → sv→api→llm, "LLM đang đọc câu hỏi và chọn công cụ"
  - `tool_start{ten, server}` → api→server; server→qlsv_api (quy_che → RAG); nhãn 🔑 `mcp:tool:<ten>`
  - `tool_end` → quay lại api→llm (server đã dùng tô nhạt "đã gọi")
  - `pending_action` → api→sv "Chờ sinh viên bấm Xác nhận" (dừng)
  - `token` → llm→api→sv "Đang trả lời"
  - `verifying` → api→llm "Giám khảo kiểm chứng câu trả lời"
  - `done` → nghỉ, giữ các server đã gọi; `error` → nghỉ, dòng trạng thái báo lỗi
- Backend: sự kiện `tool_start` thêm `server` (tên MCP server). Thiếu `server` (bản cũ) → chỉ sáng api→MCP chung.
- Tôn trọng `prefers-reduced-motion` (không nhấp nháy, chỉ đổi màu).

## Đăng nhập nhanh
- `VITE_DEMO_ACCOUNTS="Nhãn|email|mật khẩu;..."` trong `.env` gốc dự án (Vite `envDir: '..'`; chỉ
  biến `VITE_` lộ ra trình duyệt). Trống/không có → không hiện gì. `.env.example` ghi mẫu, để trống.
- Hàm thuần `parseDemoAccounts(raw)` bỏ mục sai định dạng. Bấm nút → điền email/mật khẩu → gọi
  `login` như submit (vẫn qua rate limit, khóa tài khoản, nhật ký).
- Ghi rõ trong docs: biến này nằm trong bản build → chỉ đặt trên máy demo.

## Kiểm thử
pytest: `tool_start` có `server`. vitest: `flowReducer` (từng sự kiện, server lạ, thiếu server,
done giữ server đã gọi), `parseDemoAccounts`. `tsc -b`, toàn bộ vitest/pytest.
Docs: `docs/08-giao-dien.md`, `docs/04-api.md` (sự kiện SSE), `README`/`.env.example`.
