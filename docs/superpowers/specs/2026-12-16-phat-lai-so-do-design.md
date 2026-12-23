# Phát lại sơ đồ luồng từ nhật ký — thiết kế (16/12/2026)

## Mục đích
Ngày bảo vệ có thể hết hạn mức LLM (Gemini Flash 20 lượt/ngày) hoặc mất mạng → sơ đồ trực tiếp
đứng im. Phát lại câu hỏi cũ từ nhật ký (`/trace`) cho phép trình bày trọn luồng mà không gọi LLM,
và trả lời "câu đó chạy thế nào" khi hội đồng hỏi lại.

## Cách đã cân nhắc
- Dựng khung hình phía web từ dữ liệu `/trace` sẵn có (ĐÃ CHỌN, không đổi backend).
- Backend ghi thêm mốc thời gian từng sự kiện SSE để phát đúng nhịp thật → thừa: nhịp đều dễ theo dõi hơn.

## Thiết kế
- `lib/flow.ts`:
  - thêm action nội bộ `{type: 'wait'}` → phase `waiting` (dùng cho phát lại; SSE vẫn dùng `pending_action`).
  - `interface ReplayFrame { state: FlowState; stepId: number | null }`
  - `replayFrames(group: TraceGroup): ReplayFrame[]` — chuỗi action: `start`; mỗi lượt gọi theo
    thứ tự: `bi_tu_choi` → không gọi server (khung "thinking" gắn stepId); `cho_xac_nhan`/`da_huy` → `wait`
    (gắn stepId); còn lại (`thanh_cong`, `loi`, lượt hệ thống tự gọi) → `tool_start{ten, server=mcp_server}`
    rồi `tool_end`; sau đó nếu có `tra_loi`: `token`, nếu có `kiem_chung`: `verifying`, cuối `done`.
    Mỗi action một khung (state sau reduce). Câu chờ xác nhận chưa trả lời → kết thúc ở `waiting`.
- `TracePanel`: nút ▶ "Phát lại" trên tiêu đề mỗi khối câu. Khi phát: sơ đồ hiện khung phát lại
  thay cho trạng thái trực tiếp, thanh điều khiển "Phát lại câu n · bước i/N" với ⏸/▶, ⏭ (bước kế),
  ✕ (thoát); tự sang khung sau mỗi 1,6 giây; thẻ lượt gọi ứng với khung đang phát được viền nổi bật.
  Sinh viên gửi câu mới (phase trực tiếp rời `idle`) → tự thoát phát lại. Hết khung → dừng ở khung cuối.

## Kiểm thử
vitest cho `replayFrames`: câu tra cứu + trả lời + giám khảo; câu chờ xác nhận (lượt hệ thống kiểm tra
rồi `cho_xac_nhan`) kết thúc `waiting`; `bi_tu_choi` không sáng server; câu không có lượt gọi; nhóm không
có câu hỏi. `tsc -b`, toàn bộ vitest. Docs: `docs/08-giao-dien.md`, `docs/kich-ban-demo.md` (mục xử lý sự cố).
