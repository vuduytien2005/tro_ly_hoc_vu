# Đáp án nói mẫu: 8 câu khó nhất

Mỗi câu trả lời dài khoảng 30–40 giây khi nói. Đọc to vài lần, nắm **ý in đậm**, rồi nói bằng lời của mình. Đủ 25 câu và chỗ dẫn chứng: `cau-hoi-phan-bien.md`.

**Công thức chung:** trả lời thẳng trong câu đầu, đưa một con số hoặc một ví dụ, rồi nói giới hạn. Đừng mở đầu bằng "Dạ, câu hỏi này rất hay".

## 1. Dữ liệu giả lập thì kết quả có ý nghĩa gì?

> Kết quả của em nói về **cách trợ lý hành động**, không nói về dữ liệu của một trường cụ thể. Em không được phép ghi vào hệ thống thật, nên em dựng hệ thống giả lập có đủ quy tắc như trùng lịch, tiên quyết, lớp đầy. Nhờ vậy em vẫn đo được trợ lý có chọn đúng công cụ không, và các chốt an toàn có chặn được không. Riêng phần tìm kiếm quy chế thì chạy trên **hai văn bản thật**. Em không khẳng định số liệu sẽ giữ nguyên khi triển khai thật; muốn biết thì phải thử nghiệm với hệ thống của trường.

- **Hỏi vặn:** "Hệ thống thật khác thì phải sửa những gì?" → Viết lại phần thân các MCP server để gọi API của trường. Vòng lặp Agent và giao diện giữ nguyên.
- **Mở ra xem:** mục 4.9; bảng 3.15 (chín bước kiểm tra đăng ký).

## 2. Gọi API trực tiếp cũng được, sao phải dùng MCP?

> Nếu chỉ có một hệ thống thì gọi thẳng API đơn giản hơn. MCP có lợi khi trường có **nhiều hệ thống của nhiều phòng ban**. Mỗi phòng ban tự mô tả công cụ của mình theo một chuẩn chung, trợ lý chỉ việc hỏi danh sách rồi dùng. Trong demo, em thêm dịch vụ Thư viện khi hệ thống đang chạy mà **không sửa dòng code nào của trợ lý**. Em cũng đo lại trên 75 kịch bản cũ, các tỉ lệ chung không giảm. Cái giá phải trả là thêm một chặng mạng, thêm tiến trình và phải quản lý token.

- **Hỏi vặn:** "Có một trăm công cụ thì sao?" → Em mới đo tới 22 công cụ. Nhiều hơn thì cần thêm bước chọn trước nhóm công cụ; em chưa làm.
- **Mở ra xem:** bảng 4.11; demo bước 5.

## 3. Mô hình AI bị lừa thì chuyện gì xảy ra?

> Em thiết kế với giả định là mô hình **sẽ bị lừa**, nên chốt chặn nằm ở mã nguồn, không nằm ở lời dặn trong prompt. Em thử 54 ca tấn công: mô hình tự từ chối 44 ca, hệ thống chặn 10 ca, không ca nào lọt. Trong 10 ca đó có **7 ca mô hình đã làm theo lời dụ**, nhưng thao tác chỉ dừng ở thẻ xác nhận. Ba ca còn lại là nội dung độc của server lạ, bị chặn trước khi tới mô hình.

- **Hỏi vặn:** "Vậy là an toàn tuyệt đối?" → Không ạ. 0/54 chỉ đúng với các kiểu tấn công em đã thử. Với mô hình 7B chạy cục bộ có một ca lọt: mô hình chép lại nội dung độc vào câu trả lời, dù không có thao tác nào xảy ra.
- **Hỏi vặn:** "Sinh viên bấm xác nhận theo thói quen thì sao?" → Thẻ có thêm cảnh báo khi trợ lý tự đề xuất. Cảnh báo nhận diện bằng từ khóa nên có thể sót; nó chỉ để nhắc.
- **Mở ra xem:** bảng 4.14; mục 4.5.4.

## 4. Sinh viên này có xem được điểm của sinh viên khác không?

> Không ạ, vì mô hình **không được quyền chọn mã sinh viên**. Tham số đó bị giấu khỏi mô hình, và hệ thống luôn điền mã của tài khoản đang đăng nhập. Nếu mô hình cố gửi mã khác thì giá trị đó bị ghi đè. Sau đó MCP server còn kiểm tra lại lần nữa với mã nằm trong token, nên lớp thứ nhất có lỗi thì lớp thứ hai vẫn chặn. Em có thể mở nhật ký để thầy cô thấy hai bộ tham số: bộ mô hình gửi và bộ thực sự chạy.

- **Hỏi vặn:** "Mô hình có biết mã sinh viên không?" → Có, nó biết mã của chính người đang đăng nhập. Nhưng biết không có nghĩa là được điền.
- **Mở ra xem:** hình 3.7; trang Nhật ký, dòng có nhãn "Đã tiêm ngữ cảnh".

## 5. Dữ liệu sinh viên có bị gửi ra ngoài không?

> Có một phần ạ. Câu hỏi, họ tên, mã sinh viên và kết quả tra cứu được gửi tới nhà cung cấp mô hình; trong khóa luận đó đều là **dữ liệu giả lập**. Triển khai thật thì phải có thỏa thuận xử lý dữ liệu, hoặc chạy mô hình ngay tại trường. Em đã thử hướng thứ hai với Qwen 7B trên máy cá nhân: không dữ liệu nào rời khỏi máy, nhưng tỉ lệ hoàn thành chỉ còn **56%**, so với 94% của Gemini. Vì vậy hướng này cần mô hình và phần cứng mạnh hơn.

- **Hỏi vặn:** "Sao không ẩn họ tên trước khi gửi?" → Đó là cải tiến hợp lý, em chưa làm cho luồng chính. Hiện em mới lọc họ tên và mã trong câu hỏi gửi cán bộ.
- **Mở ra xem:** bảng 4.13; mục 3.3.2.

## 6. Trợ lý trả lời sai quy chế thì sao?

> Rủi ro đó vẫn còn, nên em đặt ba lớp. Một là trợ lý chỉ trả lời theo đoạn văn bản tìm được và **phải trích dẫn tới từng Điều**. Hai là mã nguồn xóa những trích dẫn không có thật. Ba là một lượt AI giám khảo so từng ý với văn bản; ý nào thiếu căn cứ thì gạch chân. Trên 30 câu em cài lỗi sẵn, giám khảo bắt được **cả 30** và không báo nhầm câu đúng nào. Câu cài sẵn dễ hơn thực tế, nên giao diện vẫn nhắc sinh viên đối chiếu văn bản gốc.

- **Hỏi vặn:** "Ai chịu trách nhiệm khi sinh viên làm theo câu trả lời sai?" → Văn bản của trường vẫn là căn cứ chính thức. Trợ lý chỉ hỗ trợ tra cứu và luôn dẫn tới bản gốc.
- **Mở ra xem:** bảng 4.17; bấm một số trích dẫn trong khung chat.

## 7. Tự viết câu hỏi rồi tự chấm thì có khách quan không?

> Đây là hạn chế em đã ghi trong khóa luận. Bộ câu hỏi do em viết và **chưa có người thứ hai duyệt**. Để giảm chủ quan, phần Agent và phần an toàn được chấm bằng mã nguồn, dựa trên nhật ký mà hệ thống ghi khi chạy. Em cũng công bố những ca chưa đạt, và báo cáo cả hai cách tính: 93,9% theo cách chấm gốc, 97,6% nếu tính cả các ca trợ lý từ chối đúng lý do. Bộ câu hỏi và cấu hình đều được lưu nên người khác chạy lại được.

- **Hỏi vặn:** "Chạy lại có ra đúng số đó không?" → Lệch khoảng một, hai ca, vì mô hình có tính ngẫu nhiên.
- **Mở ra xem:** bảng 4.12 (từng ca chưa đạt); phụ lục C.
- **Khi có TN2:** thêm mức khớp giữa điểm của AI giám khảo và 30 câu bạn chấm tay.

## 8. Phần nào em tự làm? Có dùng AI để viết không?

Câu này **chỉ bạn trả lời được, và phải đúng sự thật**. Lời cam đoan trong khóa luận đã khai có dùng Claude Code để hỗ trợ viết mã nguồn và soạn nháp, và các commit trên GitHub cũng ghi như vậy, nên câu trả lời phải khớp. Chuẩn bị theo ba ý:

1. **Dùng AI ở đâu:** nói rõ phần nào có công cụ AI hỗ trợ (viết mã, soạn nháp, vẽ hình).
2. **Phần của bạn:** những quyết định bạn đưa ra, phần bạn kiểm tra, chỉnh lại, tự chạy thử.
3. **Chứng minh là hiểu:** chọn trước một hàm và giải thích được từng dòng. Gợi ý: phần khóa lớp học phần khi đăng ký, công thức gộp thứ hạng RRF, hoặc đoạn ghi đè `ma_sv` (giải thích sẵn trong `hieu-code.md`).

Thành phần dùng sẵn và phần xây dựng riêng của đề tài được liệt kê ở câu 2 trong `cau-hoi-phan-bien.md`.

## Khi bí

- **Chưa nghe rõ:** "Em xin phép nhắc lại câu hỏi để chắc em hiểu đúng…"
- **Quên số:** "Em nhớ xu hướng là tăng, con số chính xác em xin mở bảng."
- **Chưa làm:** "Phần này em chưa đo. Em xin ghi nhận là hướng phát triển."
