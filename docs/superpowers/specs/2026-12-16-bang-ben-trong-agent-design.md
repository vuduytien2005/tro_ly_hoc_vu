# Nâng cấp bảng "Bên trong Agent" — thiết kế (16/12/2026)

## Mục đích
Bảng "Bên trong Agent" (chế độ trình bày, `CHE_DO_TRINH_BAY=true`) giúp hội đồng *nhìn thấy* MCP,
RAG và các quy tắc bảo mật khi demo. Hiện bảng là một danh sách phẳng các lượt gọi công cụ
(nhãn, tham số LLM gửi, tham số hệ thống điền/ghi đè, câu viết lại). Còn thiếu: tách theo câu hỏi,
danh sách công cụ LLM được đưa, token OAuth, đoạn quy chế tìm được, kết quả giám khảo,
thời gian/token/mô hình.

## Mục tiêu
1. Gom lượt gọi theo câu hỏi của sinh viên (câu mới nhất mở, câu cũ thu gọn).
2. Mỗi câu hỏi: tổng thời gian, token vào/ra, mô hình, kết quả giám khảo (lấy từ tin trả lời).
3. Mỗi câu hỏi: danh sách công cụ đã đưa cho LLM (tên, server, tham số ẩn đã giấu) và công cụ bị
   loại (lý do: tắt / server không cung cấp).
4. Mỗi lượt gọi: thời gian (ms), claim token OAuth (`aud`, `scope`, `sub`, thời gian sống),
   với `search_regulations`: danh sách đoạn tìm được (văn bản, phiên bản, Điều/Khoản/trang, loại
   `hoi_dap`) và chỉ báo nội dung được bọc `<tai_lieu>`.

## Không làm
- Sơ đồ luồng trực tiếp (hướng B) — để sau.
- Không đổi giao diện sinh viên ở chế độ thường; endpoint vẫn 404 khi tắt chế độ trình bày.
- Không lưu/hiện chuỗi token; không thêm điểm số vào kết quả `search_regulations` (giữ nguyên dữ
  liệu gửi LLM).

## Cách đã cân nhắc
- **A. Nâng cấp bảng hiện có (ĐÃ CHỌN):** bổ sung dữ liệu vào endpoint `/trace`, hiển thị gom theo câu.
- **B. Sơ đồ luồng trực tiếp:** ấn tượng hơn nhưng tốn công, và vẫn cần dữ liệu của A → làm sau.

## Quyết định thiết kế
- **Gom nhóm:** lượt gọi thuộc tin `user` gần nhất có `created_at` ≤ `created_at` lượt gọi (cùng
  hội thoại). Tin trả lời của câu = tin `assistant` cuối có `noi_dung` khác rỗng/không có tool_calls
  trước tin `user` kế tiếp. Không đổi CSDL cho phần này.
- **Công cụ đưa LLM:** cột mới `tin_nhan.cong_cu_dua_llm NVARCHAR(MAX) NULL CHECK ISJSON` (script
  `database/17_nang_cap_cong_cu_dua_llm.sql`, cập nhật cả script tạo mới), ghi vào dòng tin `user`
  ở đầu `_loop` của agent. Dạng:
  `{"dua": [{"ten", "server", "tham_so_an": [...]}], "bi_loai": [{"ten", "server", "ly_do"}]}`.
  Lưu theo câu (không đọc danh sách hiện tại) để bước demo "thêm Thư viện" thấy khác biệt giữa hai
  câu. Tin cũ: `null` → bảng hiện "không có dữ liệu (tin cũ)".
- **Token OAuth:** dựng lại ở endpoint theo đúng quy tắc `src/shared/oauth.py`
  (`aud` = URL server chuẩn hoá, `scope` = `tool_scope(tên)`, `sub` = `ma_sv` đã tiêm, TTL =
  `oauth_token_ttl_seconds`). Chỉ khi `MCP_AUTH_MODE=oauth`; chế độ `token` hiện "Bearer nội bộ".
  Lượt bị từ chối trước khi gọi server (không cấp token) → không hiện.
- **Đoạn quy chế:** đọc từ `luot_goi_cong_cu.ket_qua.doan` của `search_regulations`: `so`,
  `van_ban`, `phien_ban`, `loai`, `dieu`, `khoan`, `trang`; `boc_tai_lieu` = nội dung bắt đầu bằng
  `<tai_lieu`. Không trả nội dung đầy đủ.

## Để người làm tự quyết
Bố cục chi tiết, biểu tượng, màu; tên trường JSON phụ trong response (theo quy ước tiếng Việt
không dấu như các trường hiện có).

## Kiểm thử
pytest cho endpoint `/trace` (gom nhóm, claim token, đoạn quy chế, công cụ bị loại, tin cũ null),
pytest cho việc agent ghi `cong_cu_dua_llm`; vitest cho hàm hiển thị phía web.
Cập nhật `docs/03-co-so-du-lieu.md`, `docs/04-api.md`, `docs/08-giao-dien.md`.
