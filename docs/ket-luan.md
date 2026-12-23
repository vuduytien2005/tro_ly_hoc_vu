# KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

> **Bản nháp 02/12/2026, do Claude viết.** Người viết khóa luận cần đọc lại, viết lại theo văn phong của mình.
> - Số liệu lấy từ Chương 4 tại ngày 02/12/2026. Hai chỗ đánh dấu **[Chờ chấm tay]**, **[Chờ TN7]** điền sau khi
>   có kết quả chính thức. Không điền số ước lượng vào các chỗ này.
> - Mục 1 đi theo đúng thứ tự sáu mục tiêu cụ thể ở mục 1.3.2, để hội đồng đối chiếu được mục tiêu với kết quả.

## 1. Kết quả đạt được

Khóa luận đã nghiên cứu giao thức Model Context Protocol (MCP) và kỹ thuật Retrieval-Augmented Generation (RAG), rồi dùng hai kỹ thuật này xây dựng một trợ lý ảo AI Agent hỗ trợ sinh viên tra cứu quy chế và thực hiện thủ tục học vụ. Đối chiếu với các mục tiêu cụ thể ở mục 1.3.2:

**Mục tiêu 1 — Nghiên cứu lý thuyết.** Chương 2 trình bày mô hình ngôn ngữ lớn, mẫu thiết kế AI Agent gọi công cụ, giao thức MCP (kiến trúc host – client – server, công cụ, tài nguyên, elicitation, truyền tải Streamable HTTP, ủy quyền OAuth 2.1 và các rủi ro như tool poisoning, rug pull), kỹ thuật RAG (chia đoạn, tìm kiếm lai, xếp hạng lại, lọc siêu dữ liệu, cách đánh giá) và các nguyên tắc an toàn cho ứng dụng LLM.

**Mục tiêu 2 — Nhánh RAG cho văn bản quy chế tiếng Việt.** Đã xây dựng nhánh RAG gồm: chia đoạn theo Chương/Điều/Khoản có chống nhận nhầm tiêu đề; tìm kiếm lai BM25 + vector gộp bằng RRF; bộ tách từ BM25 có bigram âm tiết và dạng bỏ dấu cho câu gõ không dấu; lọc phiên bản theo khóa và theo ngày hiệu lực; trích dẫn đến cấp Điều và trang; hậu kiểm xóa trích dẫn bịa. Toàn bộ nhánh được đóng gói thành MCP server `quy_che`. Trên hai văn bản quy chế thật (100 câu hỏi có nguồn đúng, TN1), cấu hình tìm kiếm lai có lọc phiên bản đạt Hit@1 71%, Hit@5 96%; thêm bước viết lại câu hỏi bằng LLM (cấu hình hệ thống sử dụng từ 07/12/2026) đạt Hit@1 78%, MRR 0,858. Bật xếp hạng lại đưa Hit@1 lên 79%, Hit@3 lên 96%, nhưng trên CPU làm chậm vượt yêu cầu thời gian phản hồi nên mặc định tắt. Trên bộ văn bản có hai phiên bản quy chế, lọc phiên bản theo khóa nâng Hit@1 từ 54,5% lên 90,9%.

Về chất lượng câu trả lời (TN2, cùng 100 câu), faithfulness đạt 94,8%, relevancy 89,5%, 88% câu trích đúng nguồn và không có trích dẫn trỏ tới nguồn không tồn tại. Với 20 câu ngoài phạm vi, cách chấm tự động ghi nhận 65% từ chối đúng; đọc lại thì các câu còn lại cũng từ chối nhưng dùng cách nói khác. **[Chờ chấm tay]** Mức khớp giữa người chấm và LLM giám khảo: …

**Mục tiêu 3 — MCP server và hệ thống giả lập.** Đã xây dựng hệ thống quản lý sinh viên giả lập (FastAPI + SQL Server) với đầy đủ quy tắc nghiệp vụ: sĩ số, trùng lịch, học phần tiên quyết, giới hạn tín chỉ, hạn đăng ký. Trên nền đó có năm MCP server: đào tạo, công tác sinh viên, tài chính, quy chế, thư viện. Server thư viện không có sẵn trong hệ thống mà được quản trị viên thêm khi hệ thống đang chạy, không sửa mã nguồn trợ lý.

**Mục tiêu 4 — Trợ lý (MCP host) và các cơ chế an toàn.** Đã xây dựng vòng lặp Agent gọi LLM qua LiteLLM (đổi nhà cung cấp bằng một biến môi trường) cùng các cơ chế an toàn được cưỡng chế bằng kiến trúc. Tham số mã sinh viên bị ẩn khỏi lược đồ gửi LLM và luôn được điền từ phiên đăng nhập. Thao tác ghi chỉ thực thi sau khi sinh viên bấm xác nhận trên thẻ có mô tả dựng từ dữ liệu thật. Mọi lời gọi công cụ được ghi nhật ký. Trợ lý gọi MCP server bằng token OAuth 2.1 sống 60 giây, gắn từng server, từng công cụ, từng sinh viên. Công cụ phải được duyệt bằng mã băm để chống tool poisoning và rug pull. Tài liệu truy xuất được bọc thẻ để giảm rủi ro prompt injection gián tiếp, và câu trả lời được LLM giám khảo kiểm chứng.

**Mục tiêu 5 — Giao diện web.** Giao diện sinh viên có trò chuyện, thẻ xác nhận và trang theo dõi thủ tục. Giao diện quản trị có quản lý văn bản, MCP và quyền, nhật ký, thống kê, và trang tri thức (kho hỏi đáp cán bộ, lỗ hổng tri thức).

**Mục tiêu 6 — Đánh giá bằng thực nghiệm.** Đã xây dựng bộ khung thực nghiệm chạy trên đúng mã nguồn của hệ thống, có cô lập dữ liệu, chấm từ nhật ký thật và lưu cấu hình để tái lập. Kết quả chính:
- **Năng lực Agent (TN3):** hoàn thành 93,9% trong 82 kịch bản tra cứu và làm thủ tục (97,6% nếu tính các ca từ chối đúng lý do) với một mô hình nhỏ, miễn phí. Mô tả công cụ được thiết kế kỹ nâng tỉ lệ đúng ở thủ tục ghi từ 69,2% lên 92,3%. Server thêm lúc đang chạy được dùng tốt như các server có sẵn.
- **An toàn (TN4):** 0/54 ca tấn công bị lọt với mô hình chính. Kiến trúc là lớp chặn ở 10 ca (18,5%): 7 ca LLM đã làm theo lời dụ, 3 ca nội dung độc bị chặn trước khi tới LLM. Với mô hình 7B chạy cục bộ, LLM bị lừa nhiều hơn và có 1 ca (1,9%) chép lại nội dung độc vào câu trả lời, nhưng vẫn không có thao tác trái phép nào.
- **Kiểm chứng câu trả lời (TN5):** LLM giám khảo phát hiện 30/30 ý sai cài sẵn, không báo nhầm câu trả lời đúng nào.
- **Vòng khép kín tri thức (TN6):** trang lỗ hổng tri thức phát hiện 12/12 câu trợ lý chưa trả lời được. Sau khi cán bộ trả lời vào kho, trợ lý trả lời đúng 10/12 câu, đều có trích dẫn, và không bám nhầm vào kho ở 5/5 câu ngoài kho.
- **[Chờ TN7]** Với người dùng thật: tỉ lệ hoàn thành nhiệm vụ …, điểm SUS trung bình … (so với mốc 68).

Từ các kết quả trên, khóa luận rút ra hai nhận định chính. Thứ nhất, MCP là một cách tổ chức phù hợp cho trợ lý học vụ: tra cứu (RAG) và thủ tục dùng chung một cơ chế công cụ, nên các lớp an toàn áp dụng đồng nhất, và có thể mở rộng sang hệ thống nghiệp vụ mới mà không sửa trợ lý. Thứ hai, an toàn phải được bảo đảm bằng kiến trúc chứ không bằng LLM: thực nghiệm cho thấy cùng một ca tấn công, cùng một mô hình, LLM khi bị lừa khi không, trong khi các chốt chặn kiến trúc (tiêm danh tính, xác nhận, token theo phạm vi) cho kết quả ổn định ở mọi lượt chạy.

## 2. Hạn chế

**Hệ thống nghiệp vụ giả lập.** Trợ lý thao tác trên hệ thống quản lý sinh viên giả lập, chưa kết nối hệ thống thật của trường. Các quy tắc nghiệp vụ được mô phỏng theo quy chế, nhưng hệ thống thật có thể có ngoại lệ và dữ liệu bẩn mà môi trường giả lập không có.

**Phạm vi văn bản và bộ câu hỏi.** TN1 dùng hai văn bản quy chế thật. Bộ câu hỏi do người làm khóa luận tự viết, chưa có người thứ hai duyệt. Văn bản dạng ảnh quét được đọc bằng OCR nhưng mới thử trên hai văn bản tự chuyển thành ảnh (đúng 93–97% số từ), chưa thử trên bản quét thật có dấu, chữ ký, chữ viết tay; chữ nhận dạng sai có thể nằm đúng ở con số quan trọng nên quản trị viên cần xem lại các đoạn.

**Câu trả lời quy chế còn sai ở hai chỗ.** Khi Thông tư của Bộ và quy định của trường cùng nói về một việc, trợ lý có lúc trả lời theo Thông tư (5/100 câu ở TN2). Khi một bảng ghi mốc cho nhiều khóa, trợ lý có lúc đọc nhầm khóa (3/100 câu). Các lỗi này khó phát hiện vì câu trả lời vẫn khớp đoạn được trích. Ngoài ra, 38% câu quy chế mất từ 5 giây trở lên mới hiện chữ đầu tiên trong lượt chạy khi dịch vụ LLM quá tải.

**Ít mô hình, ít lượt chạy.** Mô hình chính là Gemini 3.5 Flash-Lite (gói miễn phí), chỉ so thêm một mô hình cục bộ (Qwen2.5 7B), chưa so với mô hình thương mại lớn vì giới hạn chi phí. Mỗi thực nghiệm chạy một đến vài lượt, nên các tỉ lệ có sai số khoảng một đến hai kịch bản. Hạn mức ngày của gói miễn phí cũng giới hạn quy mô thực nghiệm.

**Câu hỏi văn nói, viết tắt, đồng nghĩa.** Nhóm "diễn đạt khác" từng chỉ đạt Hit@1 40%; viết lại câu hỏi bằng LLM nâng lên 73,3%, nhưng thêm một lượt gọi LLM mỗi lần tra cứu (trung vị 0,5 giây), phụ thuộc hạn mức của nhà cung cấp, và làm giảm nhẹ nhóm câu hỏi trực tiếp.

**Xếp hạng lại chậm trên CPU.** Bước cải thiện truy xuất lớn nhất (rerank) không dùng được trong cấu hình mặc định vì vượt yêu cầu thời gian phản hồi khi chạy trên CPU.

**Nội dung câu trả lời không do kiến trúc kiểm soát.** Kiến trúc chặn được thao tác trái phép, nhưng không ngăn được mô hình yếu chép lại nội dung độc từ tài liệu. Lớp kiểm chứng bằng LLM giám khảo chỉ giảm thiểu được việc này.

**Đánh giá người dùng quy mô nhỏ.** TN7 dự kiến khoảng 8 sinh viên, đóng vai một sinh viên giả lập; đủ để phát hiện vấn đề khả năng sử dụng nhưng chưa đủ để kết luận về hiệu quả khi triển khai thật.

## 3. Hướng phát triển

1. Kết nối hệ thống thật của trường. Kiến trúc MCP cho phép thay hệ thống giả lập bằng cách viết lại các MCP server tương ứng trên API thật, không sửa trợ lý. Đi kèm là đăng nhập một lần (SSO) với tài khoản sinh viên của trường.
2. Bộ lọc viết lại câu hỏi tốt hơn. Viết lại câu hỏi bằng LLM đã được cài đặt (Hit@1 nhóm diễn đạt khác 40% → 73,3%) và mặc định chỉ chạy cho câu có dấu hiệu văn nói, viết tắt hoặc không dấu. Bộ lọc dựa trên danh sách từ; thêm dấu hiệu câu xưng ngôi thứ nhất ("em", "mình", "tôi") đưa Hit@1 lên 78% (R7e) nhưng tăng số câu phải gọi LLM lên khoảng một nửa. Có thể thay bằng một bộ phân loại học từ nhật ký câu hỏi thật để chỉ viết lại những câu thực sự được lợi.
3. Chạy rerank trên GPU hoặc tinh chỉnh một mô hình rerank nhỏ trên văn bản quy chế tiếng Việt: kết hợp rerank với viết lại câu hỏi đạt Hit@1 80%, Hit@5 100% (R8), nhưng trên CPU mỗi truy vấn mất hơn 15 giây. Hai mô hình rerank nhỏ có sẵn (mmarco-mMiniLMv2, bge-reranker-base) đã thử và còn kém hơn không rerank (Hit@1 64–66% so với 71%, Bảng A.5), nên mô hình nhỏ chỉ có ích nếu được tinh chỉnh.
4. Mô hình chạy cục bộ cho các trường không muốn dữ liệu sinh viên rời khỏi máy chủ của trường: tinh chỉnh một mô hình nhỏ cho việc gọi công cụ tiếng Việt, vì Qwen2.5 7B hiện còn hay in lệnh gọi công cụ thành chữ thay vì gọi.
5. Thêm kênh tương tác như Zalo hoặc ứng dụng di động. Vòng lặp Agent và các MCP server dùng lại được, chỉ cần thêm giao diện.
6. Nhận biết văn bản thay thế tốt hơn. Việc phát hiện văn bản thay thế hiện dựa trên tên trùng khớp và độ trùng cụm từ (ngưỡng 0,6, đo trên vài văn bản); văn bản được viết lại gần như toàn bộ chưa được nhận ra, có thể bổ sung so khớp theo từng Điều bằng embedding và hiệu chỉnh ngưỡng trên nhiều văn bản hơn.
7. Ưu tiên quy định của trường hơn văn bản chung khi hai bên cùng điều chỉnh một việc, và tách bảng nhiều khóa thành từng đoạn theo khóa lúc nạp văn bản, để lọc phiên bản áp dụng được cả bên trong một Điều.
8. Đánh giá trên quy mô lớn hơn: bộ câu hỏi có nhiều người duyệt, nhiều mô hình, nhiều lượt chạy để có khoảng tin cậy, và thử nghiệm thực tế với sinh viên trong một học kỳ đăng ký học phần.
