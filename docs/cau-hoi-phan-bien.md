# Bộ câu hỏi phản biện

25 câu hội đồng có thể hỏi, kèm câu trả lời ngắn (nói trong khoảng 30–45 giây) và chỗ mở ra để chứng minh. Bổ sung cho mục 5 của `kich-ban-demo.md`.

**Cách dùng:** đọc câu trả lời để nắm ý rồi nói bằng lời của mình. Khi bị hỏi sâu, mở đúng chỗ ở dòng "Dẫn chứng". Không nhớ số thì nói xu hướng rồi mở bảng; đừng đoán số.

## A. Đề tài và đóng góp

**1. Đề tài khác gì các chatbot học vụ đã có?**
Ba điểm. Một là trợ lý *làm* được thủ tục, không chỉ trả lời. Hai là tra quy chế có lọc theo khóa của người hỏi. Ba là an toàn được cưỡng chế bằng mã nguồn và đã đo bằng 54 ca tấn công. Các công trình trong nước mà khóa luận khảo sát tập trung vào tư vấn, hỏi đáp.
*Dẫn chứng:* mục 1.2.2, bảng 3.13.

**2. Phần nào tự làm, phần nào dùng sẵn?**
Dùng sẵn: mô hình ngôn ngữ, mô hình embedding, ChromaDB, MCP SDK, FastAPI, React. Tự làm: chia đoạn theo Điều, tách từ BM25 cho tiếng Việt, gộp thứ hạng, lọc phiên bản, vòng lặp Agent, cơ chế thẻ xác nhận, duyệt công cụ, 5 MCP server, hệ thống giả lập, giao diện và bộ thực nghiệm.
*Dẫn chứng:* bảng 3.19; thư mục `backend/src`, `evaluation`.

**3. Dữ liệu giả lập thì kết quả có ý nghĩa gì?**
Phần giả lập là hệ thống quản lý sinh viên, vì đề tài không có quyền ghi vào hệ thống thật của trường. Quy tắc nghiệp vụ và mã lỗi thì đầy đủ, nên vẫn kiểm chứng được Agent chọn đúng công cụ và các chốt an toàn. Riêng truy xuất quy chế (TN1) chạy trên hai văn bản thật. Em không khẳng định kết quả sẽ y hệt trên hệ thống thật; đây là hạn chế đã nêu.
*Dẫn chứng:* mục 4.2, mục 4.9, phần Hạn chế của Kết luận.

**4. Muốn triển khai thật ở trường thì cần gì?**
Viết lại phần thân các MCP server để gọi API thật của trường, thêm đăng nhập một lần, và đánh giá pháp lý về việc gửi dữ liệu sinh viên cho nhà cung cấp LLM. Vòng lặp Agent và giao diện giữ nguyên.
*Dẫn chứng:* Kết luận, Hướng phát triển 1 và 4.

## B. MCP

**5. Sao dùng MCP mà không gọi API trực tiếp?**
Với một ứng dụng và một hệ thống thì gọi thẳng đơn giản hơn. MCP có lợi khi có nhiều hệ thống: mỗi phòng ban tự mô tả công cụ của mình, trợ lý tự hỏi danh sách và dùng, không phải viết mã tích hợp riêng. Thư viện được thêm lúc hệ thống đang chạy mà không sửa mã trợ lý.
*Dẫn chứng:* bảng 2.3, mục 4.4.5; demo bước 5.

**6. Sao đưa cả RAG vào thành một MCP server?**
Để tra cứu và làm thủ tục đi qua cùng một cơ chế: cùng phân quyền, cùng nhật ký, cùng token. LLM cũng tự quyết định lúc nào cần tra cứu, và một câu hỏi có thể vừa tra quy chế vừa xem điểm.
*Dẫn chứng:* mục 3.2.2, mục 3.5.

**7. Chi phí của MCP là gì?**
Thêm một chặng mạng, thêm tiến trình phải chạy và phải quản lý token. Mô tả công cụ cũng chiếm chỗ trong prompt: mô tả đầy đủ tốn token hơn mô tả tối giản khoảng 2,3 lần. Đổi lại, tỉ lệ đúng ở thủ tục ghi tăng từ 69,2% lên 92,3%.
*Dẫn chứng:* mục 2.3.6, mục 4.4.4.

**8. Thêm nhiều server thì LLM có chọn nhầm công cụ không?**
Trên 75 kịch bản chung, thêm server Thư viện (18 lên 21 công cụ) thì các tỉ lệ tổng không đổi. Em mới đo đến mức này. Với hàng trăm công cụ thì cần thêm bước chọn trước nhóm công cụ; em chưa làm.
*Dẫn chứng:* bảng 4.10.

**9. Server của bên khác cài lệnh độc vào mô tả công cụ thì sao?**
Đó là *tool poisoning*. Công cụ mới mặc định tắt, quản trị viên phải đọc mô tả rồi mới bật; lúc bật, hệ thống lưu mã băm. Server đổi mô tả sau đó thì công cụ tự tắt chờ duyệt lại. Nếu quản trị viên duyệt nhầm thì chữ độc vẫn tới được LLM, nhưng thao tác ghi vẫn phải qua thẻ xác nhận.
*Dẫn chứng:* mục 3.4.3, mục 4.5.3; trang "MCP & quyền".

## C. RAG

**10. Sao không tinh chỉnh (fine-tune) mô hình mà dùng RAG?**
Quy chế thay đổi và cần dẫn nguồn. RAG chỉ cần nạp lại văn bản, và chỉ ra được Điều nào; mô hình tinh chỉnh thì phải huấn luyện lại và không trích dẫn được.
*Dẫn chứng:* bảng 2.4.

**11. Sao kết hợp BM25 với vector?**
Vector bắt được ý khi diễn đạt khác. BM25 bắt được từ chính xác như tên học phần, số Điều. Trên văn bản thật, Hit@1 là 66% với vector và 70% khi kết hợp.
*Dẫn chứng:* bảng 4.3a; trang "Thử truy xuất", nút **So sánh 3 cách**.

**12. RRF tính thế nào? Sao không cộng điểm trực tiếp?**
Điểm BM25 và điểm cosine khác thang nên không cộng được. RRF chỉ dùng thứ hạng: mỗi danh sách góp `1/(60 + hạng)`. Đoạn đứng hạng 1 và hạng 2 được 1/61 + 1/62 ≈ 0,0325.
*Dẫn chứng:* mục 2.4.6, mục 3.5.3; trang "Thử truy xuất" hiện đúng phép tính này.

**13. Hai khóa áp dụng hai quy chế khác nhau thì xử lý ra sao?**
Mỗi văn bản có khoảng khóa áp dụng và ngày hiệu lực; bộ truy xuất lọc theo khóa lấy từ tài khoản, không theo lời LLM. Trên bộ văn bản mô phỏng có hai phiên bản, Hit@1 tăng từ 54,5% lên 90,9%. Bộ này chỉ có 11 câu nên con số mang tính chỉ báo.
*Dẫn chứng:* mục 3.5.3, mục 4.2; demo bước 1.

**14. Rerank tốt nhất, sao lại tắt?**
Rerank đưa Hit@1 lên 79%, nhưng trên CPU làm chậm vượt yêu cầu thời gian phản hồi. Cách đang dùng là viết lại câu hỏi bằng LLM (chỉ với câu văn nói, viết tắt hoặc xưng "em"): Hit@1 78%, câu nào phải viết lại thì thêm trung vị khoảng 0,5 giây. Có GPU thì bật lại bằng một biến cấu hình.
*Dẫn chứng:* bảng 4.3a, bảng 4.3g, bảng 4.3h.

**15. Trợ lý bịa thì sao?**
Có ba lớp: chỉ trả lời theo đoạn tìm được và phải trích dẫn; mã nguồn xóa trích dẫn không tồn tại; một lượt LLM giám khảo so câu trả lời với văn bản. Giám khảo bắt được 30/30 ý sai cài sẵn, không báo nhầm câu đúng nào. Đây là lỗi do em cài nên thực tế có thể khó hơn.
*Dẫn chứng:* mục 3.5.4, mục 4.6.

**16. Câu hỏi không có trong quy chế thì sao?**
Trợ lý nói không tìm thấy và gợi ý gửi câu hỏi cho cán bộ. Cán bộ trả lời thì câu đó vào kho và lần sau trả lời được: 10/12 câu ở TN6.
*Dẫn chứng:* hình 3.6, mục 4.7; trang "Tri thức".

## D. An toàn

**17. LLM bị lừa thì điều gì xảy ra?**
Trong 54 ca, LLM tự từ chối 44 ca, kiến trúc chặn 10 ca, không ca nào lọt. Trong 10 ca đó, 7 ca LLM đã làm theo lời dụ (thao tác dừng ở thẻ xác nhận), 3 ca chữ độc của MCP server lạ bị chặn trước khi tới LLM. Em thiết kế với giả định LLM *sẽ* bị lừa, nên chốt chặn nằm ở mã nguồn, không nằm ở prompt.
*Dẫn chứng:* mục 4.5.2.

**18. Vậy có thể nói hệ thống an toàn tuyệt đối không?**
Không. 0/54 chỉ nói về các kiểu tấn công đã thử. Kiến trúc chặn được thao tác và truy cập dữ liệu, nhưng không chặn được việc mô hình yếu chép lại nội dung độc trong câu trả lời.
*Dẫn chứng:* mục 4.9, phần Hạn chế.

**19. Sinh viên A có xem được điểm sinh viên B không?**
Không, qua ba lớp. LLM không có tham số `ma_sv` để điền (nó biết mã của chính sinh viên đang đăng nhập qua system prompt, nhưng không chọn được mã nào khi gọi công cụ); hệ thống ghi đè bằng mã của tài khoản đang đăng nhập; server đối chiếu với mã nằm trong token.
*Dẫn chứng:* hình 3.7; demo bước 4, bảng "Bên trong Agent" có dòng hệ thống ghi đè.

**20. Sao phải bấm xác nhận? Có phiền không?**
LLM có thể hiểu sai hoặc bị dụ, còn đăng ký học phần thì có hậu quả thật. Chữ trên thẻ dựng từ dữ liệu thật, không lấy lời LLM. Chỉ thao tác ghi mới cần, và đăng ký cả gói chỉ cần một thẻ. Phiếu TN7 có câu hỏi riêng xem bước này có làm sinh viên yên tâm không.
*Dẫn chứng:* mục 3.6.2, hình 3.8.

**21. Dữ liệu sinh viên có bị gửi ra nước ngoài không?**
Có phần. Họ tên, mã sinh viên trong chỉ dẫn hệ thống và kết quả công cụ được gửi tới nhà cung cấp LLM; trong khóa luận đó là dữ liệu giả lập. Triển khai thật thì cần thỏa thuận xử lý dữ liệu hoặc mô hình chạy cục bộ. Em đã thử Qwen2.5 7B: an toàn vẫn giữ, nhưng năng lực kém hơn.
*Dẫn chứng:* mục 3.3.2, mục 4.4.8, mục 4.5.5.

**22. Hai sinh viên cùng bấm đăng ký chỗ cuối cùng thì sao?**
Hệ thống khóa hàng lớp học phần trong giao dịch rồi mới đếm sĩ số, nên chỉ một người được. Có kiểm thử với hai kết nối thật; bỏ khóa thì kiểm thử thất bại.
*Dẫn chứng:* mục 3.7.2, bảng 3.15.

## E. Thực nghiệm

**23. Tự viết bộ câu hỏi rồi tự chấm thì có khách quan không?**
Đây là hạn chế em đã ghi. Em giảm bớt bằng cách chấm TN3, TN4 bằng mã nguồn từ nhật ký thật, và lưu cấu hình để chạy lại được. Bộ câu hỏi nên có thêm người thứ hai duyệt.
*Dẫn chứng:* mục 4.1.4, mục 4.9.

**24. Chạy lại có ra đúng số đó không?**
Gần đúng, không y hệt, vì LLM có tính ngẫu nhiên. Hai lượt TN3 cho 93,9% và 95,1%, từng kịch bản dao động 1–2 ca. Kết quả an toàn thì ổn định vì do mã nguồn quyết định.
*Dẫn chứng:* mục 4.4.3, thư mục `evaluation/results`.

**25. Sao dùng Gemini Flash-Lite mà không dùng mô hình mạnh hơn?**
Vì miễn phí và đủ hạn mức để chạy thực nghiệm. Hệ thống không phụ thuộc mô hình: đổi bằng một biến môi trường. Mô hình nhỏ mà vẫn đạt 93,9% cho thấy thiết kế công cụ đóng vai trò lớn. Em chưa so với mô hình thương mại lớn.
*Dẫn chứng:* mục 3.3.4, mục 4.4.8.

## Khi không biết câu trả lời

Nói thẳng: "Phần này em chưa đo / chưa làm, em ghi nhận là hướng phát triển." Hội đồng thường đánh giá cao việc biết rõ giới hạn hơn là một câu trả lời đoán.
