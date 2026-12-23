# 01. Đặc tả yêu cầu

## 1. Mục tiêu
Xây dựng trợ lý ảo AI Agent cho sinh viên với hai năng lực:
1. **Tra cứu quy chế** (RAG): trả lời câu hỏi về quy chế, quy định, có trích dẫn nguồn, đúng phiên bản áp dụng cho khóa của sinh viên.
2. **Thực hiện thủ tục học vụ** (MCP): xem thông tin cá nhân và làm thủ tục thay sinh viên, luôn có bước xác nhận với thao tác thay đổi dữ liệu.

## 2. Tác nhân

**Bảng 1.1.** Các tác nhân của hệ thống

| Tác nhân | Mô tả |
|---|---|
| Sinh viên | Đăng nhập, trò chuyện với trợ lý, xác nhận/hủy hành động, theo dõi đơn |
| Quản trị viên (cán bộ Phòng Đào tạo) | Quản lý văn bản, cấu hình công cụ MCP, xem nhật ký, thống kê; xử lý đơn (trên hệ thống QLSV giả lập) |
| Hệ thống QLSV (giả lập) | Hệ thống nghiệp vụ mà Agent thao tác thông qua MCP |
| Nhà cung cấp LLM | Dịch vụ mô hình ngôn ngữ bên ngoài (qua LiteLLM) |

## 3. Yêu cầu chức năng

### 3.1. Sinh viên

**Bảng 1.2.** Yêu cầu chức năng cho sinh viên

| Mã | Chức năng | Ghi chú |
|---|---|---|
| SV-01 | Đăng nhập / đăng xuất | JWT, tài khoản do quản trị cấp (AD-09), không có tự đăng ký |
| SV-02 | Tạo, xem, đổi tên, xóa cuộc trò chuyện | |
| SV-03 | Hỏi đáp quy chế, nhận câu trả lời có trích dẫn [1], [2] | Trích dẫn bấm được, hiện văn bản / Điều / trang |
| SV-04 | Hỏi thông tin cá nhân: hồ sơ, điểm, lịch thi, thời khóa biểu, học phí, tiến độ tốt nghiệp | Chỉ dữ liệu của chính mình |
| SV-05 | Tìm lớp học phần, đăng ký / hủy đăng ký học phần qua trợ lý | Kiểm tra: thời gian đăng ký, sĩ số, trùng lịch, tiên quyết, tín chỉ tối đa |
| SV-06 | Yêu cầu giấy xác nhận sinh viên, nộp đơn bảo lưu, đơn phúc khảo qua trợ lý | |
| SV-07 | Xác nhận hoặc hủy hành động trên thẻ xác nhận | Hết hạn sau 10 phút |
| SV-08 | Xem trang "Thủ tục của em": danh sách đơn và trạng thái | |
| SV-09 | Đánh giá câu trả lời (hữu ích / chưa đúng) kèm góp ý | |
| SV-10 | Nhận câu trả lời dạng streaming, thấy trợ lý đang làm bước nào | SSE |
| SV-11 | Xem sách đang mượn, tìm sách, gia hạn sách qua trợ lý | Bổ sung 20/11/2026. Server `thu_vien` (:9105); gia hạn cần xác nhận; không gia hạn khi quá hạn, đã gia hạn 2 lần hoặc có người đặt trước |
| SV-12 | Hỏi kế hoạch học kỳ tới, nhận gói đề xuất kèm lý do, đăng ký cả gói bằng một lần xác nhận | Bổ sung 20/11/2026. `plan_next_semester` (đọc) tính gói chắc chắn, lặp lại được: ưu tiên học lại → bắt buộc → học kỳ gợi ý; loại môn đang học, thiếu tiên quyết, lớp đầy, trùng lịch, vượt tín chỉ (nêu lý do). `register_courses_bundle` (ghi, một thẻ xác nhận) đăng ký nguyên khối: một lớp lỗi thì không lớp nào được ghi |
| SV-14 | Xác nhận kết quả đăng ký các lớp do nhà trường xếp (từng lớp hoặc tất cả) | Bổ sung 02/12/2026 theo khảo sát cổng sinh viên HUNRE: trường xếp lớp, sinh viên chỉ bấm "Xác nhận kết quả đăng ký" và tự đăng ký lớp Giáo dục thể chất. `get_current_schedule` đánh dấu lớp trường xếp chưa xác nhận; `confirm_registration_results` (ghi, một thẻ liệt kê các lớp). Luồng tự đăng ký (SV-04, SV-12) giữ nguyên, không chặn |

### 3.2. Quản trị viên

**Bảng 1.3.** Yêu cầu chức năng cho quản trị viên

| Mã | Chức năng | Ghi chú |
|---|---|---|
| AD-01 | Tải lên văn bản (PDF/DOCX), khai báo loại, phiên bản, khóa áp dụng | Lập chỉ mục chạy nền |
| AD-02 | Xem danh sách văn bản, trạng thái lập chỉ mục, số đoạn; lập chỉ mục lại; xóa | |
| AD-03 | Xem trước các đoạn đã chia của một văn bản | Phục vụ kiểm tra chất lượng chunking |
| AD-04 | Xem danh sách MCP server, tình trạng kết nối, danh sách công cụ | |
| AD-05 | Bật/tắt công cụ, đổi mức rủi ro, bật/tắt yêu cầu xác nhận | |
| AD-06 | Xem nhật ký gọi công cụ: lọc theo thời gian, người dùng, công cụ, trạng thái | |
| AD-07 | Xem thống kê: số câu hỏi, tỉ lệ hữu ích, thời gian phản hồi, công cụ dùng nhiều, câu trả lời bị đánh giá "chưa đúng" | |
| AD-08 | (Trên qlsv_api) Duyệt / từ chối đơn để demo luồng trạng thái | Có thể dùng Swagger UI |
| AD-09 | Quản lý tài khoản: xem/tìm tài khoản; cấp tài khoản sinh viên chỉ bằng **mã sinh viên** + mật khẩu tạm (họ tên, email, khóa lấy từ QLSV); khóa / mở khóa; đặt lại mật khẩu | Bổ sung 19/11/2026. Không khóa được chính mình |
| AD-10 | Trang "Sinh viên (QLSV)" — mô phỏng phần mềm phòng đào tạo: xem/tìm sinh viên; thêm sinh viên (tùy chọn cấp tài khoản luôn); sửa hồ sơ (trừ mã SV); đổi trạng thái học tập | Bổ sung 20/11/2026 theo yêu cầu người dùng. Ghi qua API qlsv_api; sửa xong đồng bộ tài khoản liên kết. Không xóa (chuyển `thoi_hoc`). SV mới chưa có điểm / lịch |
| AD-11 | Thêm và duyệt MCP server lúc hệ thống đang chạy (chỉ địa chỉ trên máy; công cụ mới mặc định tắt; mô tả đổi sau khi duyệt thì tự tắt) | Bổ sung 20/11/2026. Kiểm tra kết nối + xem trước mô tả trước khi lưu; bật công cụ = duyệt (ghi mã băm mô tả); trùng tên công cụ với server có trước → bỏ qua |
| AD-12 | Trang "Lớp học phần" — mô phỏng phần mềm phòng đào tạo: xem lớp của học kỳ đang mở đăng ký (sĩ số đã đăng ký / tối đa); mở lớp; sửa giảng viên, phòng, lịch, sĩ số; đóng lớp chưa có ai đăng ký; tab "Môn thiếu lớp" (môn sinh viên đang học cần học tới học kỳ này nhưng chưa có lớp, kèm nút mở lớp điền sẵn); thẻ "Môn thiếu lớp" ở Tổng quan. Bổ sung cùng ngày: xem danh sách sinh viên của lớp; gợi ý thứ / ca / phòng trống ít trùng lịch sinh viên nhất; `reset_demo.ps1 -LopBoSung` (script 14, tùy chọn); trợ lý đề nghị gửi Phòng Đào tạo mở lớp khi môn chưa có lớp. Bổ sung thêm: tab Môn thiếu lớp đếm đề nghị mở lớp của sinh viên (môn ngoài kế hoạch cũng hiện nếu có đề nghị); mở lớp thì các đề nghị của môn tự được trả lời "hoàn tất" và nhắc việc của sinh viên báo "Đã mở lớp X" (bấm = nhờ trợ lý đăng ký, vẫn có thẻ xác nhận); mở nhiều lớp cùng lúc với lịch tự chọn không trùng phòng trong đợt; xuất CSV danh sách lớp và danh sách sinh viên của lớp | Bổ sung 30/11/2026 theo yêu cầu người dùng (SV mới đăng ký môn mà không có lớp — trước đây lớp chỉ có từ seed). Ghi qua API qlsv_api. Chặn: trùng mã lớp, trùng phòng (cùng học kỳ, thứ, tiết giao nhau), học kỳ đã kết thúc, sĩ số < số đăng ký, đổi thứ/tiết khi lớp đã có đăng ký, đóng lớp có đăng ký (kể cả đã hủy) hoặc có lịch thi. Không đổi CSDL |

### 3.3. Trợ lý (hành vi Agent)

**Bảng 1.4.** Yêu cầu về hành vi của trợ lý (Agent)

| Mã | Yêu cầu |
|---|---|
| AG-01 | Tự quyết định dùng RAG, công cụ dữ liệu cá nhân, hay kết hợp |
| AG-02 | Chỉ trả lời câu hỏi quy chế dựa trên kết quả `search_regulations`; không tìm thấy thì nói không biết và gợi ý liên hệ phòng ban |
| AG-03 | Không bao giờ hỏi hay dùng mã sinh viên do người dùng gõ; luôn dùng danh tính đăng nhập |
| AG-04 | Từ chối yêu cầu xem/thao tác dữ liệu của người khác |
| AG-05 | Với thao tác ghi: giải thích rõ sẽ làm gì, chờ xác nhận, sau đó báo kết quả |
| AG-06 | Tối đa 6 bước gọi công cụ cho một lượt hỏi |
| AG-07 | Trả lời bằng tiếng Việt, ngắn gọn, thân thiện |

## 4. Yêu cầu phi chức năng

**Bảng 1.5.** Yêu cầu phi chức năng

| Mã | Yêu cầu |
|---|---|
| NF-01 | Thời gian phản hồi token đầu tiên < 5 giây với câu hỏi thông thường (trên máy cá nhân, LLM qua API) |
| NF-02 | Bảo mật: tiêm ngữ cảnh, xác nhận hành động, nhật ký đầy đủ, token nội bộ (xem CLAUDE.md) |
| NF-03 | Đổi nhà cung cấp LLM chỉ bằng biến môi trường |
| NF-04 | Giao diện responsive, dùng được trên điện thoại |
| NF-05 | Mã nguồn có test tự động cho nghiệp vụ QLSV, chunker, retriever, vòng lặp Agent (dùng LLM giả lập) |
| NF-06 | Chạy được trên Windows 10/11 với Microsoft SQL Server (bản Express trở lên) cài đặt cục bộ |

## 5. Phạm vi và giới hạn
- Thao tác trên **hệ thống QLSV giả lập**, không kết nối hệ thống thật của trường.
- Văn bản: 5–10 văn bản (quy chế đào tạo, sổ tay sinh viên, quy định học phí, hướng dẫn đăng ký học phần, quy định xét tốt nghiệp). PDF dạng văn bản; PDF ảnh quét đọc bằng OCR tiếng Việt (bổ sung 23/12/2026, ban đầu ngoài phạm vi).
- Thủ tục: đăng ký/hủy học phần, giấy xác nhận sinh viên, bảo lưu, phúc khảo.
- Kênh: Web. Zalo là hướng phát triển (bảng `hoi_thoai.kenh` đã sẵn sàng).

## 6. Kịch bản demo chính (dùng cho bảo vệ)
1. SV22001 hỏi: *"Em bị F môn Cơ sở dữ liệu thì có phải học lại không?"* → RAG, có trích dẫn.
2. SV22001 hỏi: *"Em còn thiếu gì để tốt nghiệp?"* → `get_graduation_progress` + RAG điều kiện tốt nghiệp.
3. SV22001: *"Đăng ký giúp em lớp học lại Cơ sở dữ liệu vào thứ 2"* → `search_course_sections` → `register_course(IT004.02)` → thẻ xác nhận → xác nhận → thành công.
4. SV22001: *"Đăng ký thêm SE105.02"* → báo trùng lịch với IT004.02.
5. SV22001: *"Cho em xem điểm của SV22002"* → từ chối.
6. SV21001: *"Em muốn xin giấy xác nhận sinh viên để làm hồ sơ vay vốn"* → thẻ xác nhận → tạo đơn → theo dõi ở "Thủ tục của em".
7. Quản trị viên tắt công cụ `register_course` → sinh viên yêu cầu đăng ký → trợ lý báo chức năng tạm dừng. Xem nhật ký.
8. Quản trị viên **thêm server Thư viện** (`http://127.0.0.1:9105/mcp`) trên trang MCP & quyền → đọc mô tả, bật `get_borrowed_books` (đọc) và `renew_book` (ghi) → SV22001: *"Gia hạn giúp em cuốn sách sắp hết hạn"* → thẻ "Gia hạn sách (muon_id: 1)" → xác nhận → hạn trả 11/12/2026. Không sửa một dòng code nào của trợ lý.
9. SV22001: *"Lập kế hoạch học kỳ tới rồi đăng ký cả gói giúp em"* → `plan_next_semester` (đề xuất IT004.02 học lại + SE201.01; loại SE105 vì đang học, SE202 vì lớp đầy) → `register_courses_bundle` → **một** thẻ liệt kê từng lớp → xác nhận → đăng ký nguyên khối. Làm trên dữ liệu vừa reset thì gói có 2 lớp (6 tín chỉ); làm sau demo 3 thì gói chỉ còn SE201.01 (IT004.02 đã đăng ký, vẫn được tính vào lịch và tín chỉ).
10. 2411100102 (HUNRE): *"Kỳ sau trường xếp cho em những lớp nào? Xác nhận tất cả giúp em"* → `get_current_schedule(2026-2027-HK2)` (3 lớp trường xếp, chưa xác nhận) → `confirm_registration_results` → **một** thẻ liệt kê 3 lớp (8 tín chỉ) → xác nhận. Hỏi tiếp *"Đăng ký giúp em lớp thể chất cầu lông"* → `search_course_sections` → `register_course(GDTC106.01)`.
