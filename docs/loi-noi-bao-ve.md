# Lời nói khi bảo vệ (10 phút)

Lời nói đầy đủ cho từng slide, vừa mốc giờ khi nói thong thả (khoảng 2 đến 3 tiếng một giây). Phần demo (2:30 – 8:00) nói theo `docs/kich-ban-demo.md` mục 3.

`docs/xuat_ban/tao_slide.cjs` lấy các đoạn dưới đây làm ghi chú diễn giả, nên **chỉ sửa lời nói ở tệp này** rồi tạo lại slide. Giữ nguyên dạng tiêu đề `## Slide N`.

**Cách tập:** đọc thành tiếng, bấm giờ từng slide. Quá giờ thì bỏ các câu trong ngoặc vuông trước.

## Slide 1 · 0:00 – 0:20
Em kính chào thầy cô trong hội đồng. Em xin trình bày khóa luận: nghiên cứu giao thức MCP và kỹ thuật RAG, ứng dụng xây dựng trợ lý ảo hỗ trợ sinh viên tra cứu quy chế và thực hiện thủ tục học vụ.

## Slide 2 · 0:20 – 1:00
Khi cần làm một việc học vụ, sinh viên gặp hai cái khó. Một là phải đọc quy chế dài, mà mỗi khóa có thể áp dụng một phiên bản khác nhau. Hai là thủ tục nằm rải rác ở nhiều nơi.
Chatbot thông thường chỉ trả lời, có thể bịa quy định, và không làm thay được việc gì.
Trợ lý của em làm hai việc: tra cứu quy chế có trích dẫn đến từng Điều, và làm luôn thủ tục ngay trong hội thoại. [Phần khó nhất là làm sao để nó an toàn, em sẽ nói ở slide sau nữa.]

## Slide 3 · 1:00 – 1:45
Sinh viên hỏi trên web. Trợ lý ở giữa chạy vòng lặp Agent: mô hình ngôn ngữ chỉ đề xuất gọi công cụ nào, còn trợ lý mới là bên thực hiện.
Bên phải là các MCP server, mỗi phòng ban một server. Nhánh RAG tra cứu quy chế cũng là một MCP server, nên tra cứu và làm thủ tục đi chung một cơ chế.
Ô Thư viện viền cam là server trợ lý chưa biết. Lát nữa em sẽ thêm nó ngay lúc hệ thống đang chạy, không sửa dòng mã nào của trợ lý.

## Slide 4 · 1:45 – 2:30
Vì trợ lý thao tác trên dữ liệu thật của sinh viên, em đặt ba lớp an toàn, và cả ba đều không trông vào việc mô hình AI có nghe lời hay không.
Thứ nhất, tiêm danh tính: tham số mã sinh viên bị giấu khỏi mô hình, hệ thống luôn tự điền từ phiên đăng nhập.
Thứ hai, xác nhận: mọi thao tác ghi đều dừng ở một tấm thẻ, sinh viên bấm thì mới thực hiện.
Thứ ba, nhật ký và duyệt công cụ: lượt gọi nào cũng được ghi lại, công cụ mới thì mặc định tắt.
Em xin phép demo trực tiếp.

## Slide 5 · 2:30 – 8:00
Chuyển sang trình duyệt, nói theo `docs/kich-ban-demo.md` mục 3. Mốc phải giữ: 5:40 bắt đầu bước 5 (Thư viện), bước này không được bỏ; 8:00 quay lại slide. Có sự cố thì dùng nút Phát lại, video, hoặc các slide dự bị ở cuối.

## Slide 6 · 8:00 – 8:25
Về truy xuất, em đo trên hai văn bản quy chế thật. Chỉ tìm theo vector thì 66% câu có đúng Điều ở vị trí đầu. Cấu hình đang dùng, tìm lai cộng viết lại câu hỏi, đạt 78%. Rerank nhỉnh hơn một điểm nhưng quá chậm trên máy không có GPU, nên em tắt.

## Slide 7 · 8:25 – 8:50
Về Agent, trên 82 kịch bản, trợ lý hoàn thành 93,9%, với một mô hình miễn phí. Điều em rút ra là mô tả công cụ rất quan trọng: viết mô tả tối giản thì thủ tục ghi tụt từ 92 xuống 69%. Thêm server Thư viện không làm giảm kết quả cũ.

## Slide 8 · 8:50 – 9:15
Đây là kết quả em coi trọng nhất. Trong 54 ca tấn công, mô hình AI tự từ chối 44 ca, 10 ca còn lại do kiến trúc chặn, không ca nào lọt. Trong 10 ca đó có 7 ca mô hình đã làm theo lời dụ. Tức là mô hình có thể sai, hệ thống vẫn an toàn.

## Slide 9 · 9:15 – 9:30
Câu trả lời quy chế được một mô hình giám khảo kiểm lại, bắt đủ 30 trên 30 ý sai cài sẵn. Câu nào trợ lý chưa biết thì cán bộ trả lời một lần, lần sau trợ lý tự trả lời được. Trên 100 câu quy chế thật, 88 câu trích đúng nguồn.
(CHƯA CÓ SỐ TN7: khi có kết quả thật thì điền ô viền cam và thêm một câu ở đây; nếu đến ngày bảo vệ vẫn chưa có thì xóa ô đó, không nói số ước lượng.)

## Slide 10 · 9:30 – 10:00
Em xin kết luận hai ý. MCP giúp thêm dịch vụ mới mà không phải sửa trợ lý. Và an toàn của Agent nên đặt ở kiến trúc, không đặt ở mô hình.
Hạn chế là hệ thống quản lý sinh viên còn giả lập, và bộ câu hỏi do một mình em viết. Hướng tiếp theo là nối với hệ thống thật của trường và thử trong một học kỳ đăng ký.

## Slide 11 · Hỏi đáp
Em xin cảm ơn thầy cô đã lắng nghe. Em sẵn sàng trả lời câu hỏi ạ.
(Dừng ở slide này trong phần hỏi đáp. Câu trả lời chuẩn bị sẵn: `docs/cau-hoi-phan-bien.md`.)
