# CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI

> **Bản nháp 30/11/2026, do Claude viết.** Người viết khóa luận cần đọc lại và chỉnh văn phong.
> - Mục 1.1.1 và 1.2.2 đã bổ sung nguồn ngày 23/12/2026 (đối chiếu với bản gốc). Chưa tìm được số liệu công khai về lượng câu hỏi hay thời gian chờ của sinh viên nên không nêu; nếu xin được số liệu từ phòng ban thì thêm vào mục 1.1.1.
> - Tài liệu tham khảo dùng chung danh mục với Chương 2 (trích dẫn dạng tác giả – năm).
> - Số liệu kết quả ở mục 1.7 lấy từ Chương 4. Khi TN1, TN2, TN7 có kết quả chính thức thì cập nhật lại.

## 1.1. Lý do chọn đề tài

### 1.1.1. Nhu cầu của sinh viên

Trong quá trình học, sinh viên thường xuyên cần hai loại hỗ trợ học vụ.

**Thứ nhất, tra cứu quy định.** Những câu hỏi như "bị điểm F thì có phải học lại không", "bao nhiêu tín chỉ thì bị cảnh báo học vụ", "muốn bảo lưu cần điều kiện gì" đều có câu trả lời trong văn bản của trường: quy chế đào tạo, quy định học phí, quy định xét tốt nghiệp, sổ tay sinh viên… Tuy nhiên:
- Các văn bản này dài, viết theo văn phong hành chính, và câu trả lời cho một câu hỏi thường nằm rải rác ở nhiều Điều, Khoản.
- Quy định thay đổi theo thời gian và **áp dụng khác nhau theo khóa tuyển sinh**: cùng một câu hỏi, sinh viên khóa cũ và khóa mới có thể nhận câu trả lời khác nhau.
- Câu hỏi thường gắn với tình huống của chính sinh viên ("em còn thiếu gì để tốt nghiệp?"), nên chỉ đọc văn bản là chưa đủ; còn phải đối chiếu với điểm, tín chỉ của bản thân.

**Thứ hai, làm thủ tục.** Xem điểm, lịch thi, học phí, đăng ký học phần, xin giấy xác nhận sinh viên, nộp đơn bảo lưu, phúc khảo… mỗi việc thuộc một hệ thống hoặc một phòng ban khác nhau. Sinh viên phải tự biết việc nào làm ở đâu, theo các bước nào.

Lấy Trường Đại học Tài nguyên và Môi trường Hà Nội làm ví dụ, thủ tục cho người học được giải quyết theo cơ chế một cửa: Bộ phận một cửa thuộc Phòng Công tác sinh viên tiếp nhận hồ sơ, chuyển đơn vị chức năng giải quyết rồi trả kết quả (Trường Đại học Tài nguyên và Môi trường Hà Nội, 2024). Sinh viên nộp trực tiếp hoặc gửi trực tuyến trên phần mềm của trường. Sổ tay sinh viên năm 2025 liệt kê riêng lĩnh vực đào tạo đã có 16 thủ tục, phần lớn có biểu mẫu và thời hạn giải quyết riêng, từ trong ngày đến hai tuần làm việc (Trường Đại học Tài nguyên và Môi trường Hà Nội, 2025b). Cơ chế một cửa giúp gom đầu mối tiếp nhận, nhưng sinh viên vẫn phải tự xác định mình cần thủ tục nào, mẫu đơn nào và có đủ điều kiện hay không. Nhiều câu hỏi thuộc loại này đã có câu trả lời trong văn bản, nên có thể hỗ trợ tự động.

### 1.1.2. Cơ hội từ mô hình ngôn ngữ lớn

Các mô hình ngôn ngữ lớn (LLM) hiện nay hiểu và sinh tiếng Việt tự nhiên, nên có thể làm "giao diện hội thoại" cho các nhu cầu trên. Nhưng dùng LLM trực tiếp gặp ba vấn đề (mục 2.1.2):

1. **LLM không biết quy chế riêng của trường**, và khi không biết thì dễ "bịa" ra câu trả lời nghe hợp lý (ảo giác). Trong lĩnh vực quy chế, một câu trả lời sai có thể khiến sinh viên lỡ hạn hoặc làm sai thủ tục.
2. **LLM không tự hành động được.** Nó chỉ sinh văn bản, không thể xem điểm hay đăng ký học phần thay sinh viên.
3. **Cho LLM hành động thì phát sinh rủi ro an toàn:** LLM có thể bị lừa xem dữ liệu của người khác, hoặc tự thực hiện thao tác mà sinh viên không muốn.

Hai kỹ thuật đã ra đời để giải quyết hai vấn đề đầu:

- **Sinh văn bản tăng cường truy xuất (RAG)** (Lewis và cộng sự, 2020): trước khi trả lời, hệ thống tìm các đoạn văn bản liên quan và đưa vào ngữ cảnh, để LLM trả lời dựa trên tài liệu và trích dẫn được nguồn.
- **AI Agent với cơ chế gọi công cụ** (Yao và cộng sự, 2023; Schick và cộng sự, 2023): LLM được cấp một danh sách công cụ và tự quyết định gọi công cụ nào, với tham số gì, để hoàn thành yêu cầu.

Vấn đề còn lại là **kết nối Agent với các hệ thống nghiệp vụ** sao cho dễ mở rộng và an toàn. Tháng 11/2024, Anthropic công bố **Model Context Protocol (MCP)** (Anthropic, 2024), một giao thức mở chuẩn hóa cách ứng dụng AI kết nối với công cụ và dữ liệu bên ngoài. Với MCP, mỗi hệ thống nghiệp vụ (đào tạo, công tác sinh viên, tài chính, thư viện…) chỉ cần cung cấp một MCP server, và trợ lý dùng được ngay mà không phải viết mã tích hợp riêng cho từng hệ thống. Giao thức này nhanh chóng được nhiều nền tảng AI và công cụ phát triển hỗ trợ, nhưng tại thời điểm thực hiện đề tài, các nghiên cứu ứng dụng MCP vào một bài toán nghiệp vụ cụ thể, có đánh giá định lượng về chất lượng và an toàn, vẫn còn ít.

### 1.1.3. Lý do chọn đề tài

Từ nhu cầu thực tế và cơ hội công nghệ trên, đề tài **"Nghiên cứu giao thức MCP và kỹ thuật RAG, ứng dụng xây dựng trợ lý ảo AI Agent hỗ trợ sinh viên tra cứu quy chế và thực hiện thủ tục học vụ"** được chọn vì:

- **Ý nghĩa thực tiễn:** một trợ lý vừa trả lời quy chế có trích dẫn, vừa làm thủ tục thay sinh viên, giúp giảm tải cho cán bộ và tiết kiệm thời gian cho sinh viên.
- **Tính thời sự:** MCP là giao thức mới, đang được cộng đồng áp dụng rộng; nghiên cứu nó trong một bài toán thực tế giúp làm rõ cả điểm mạnh và rủi ro.
- **Kết hợp được hai kỹ thuật:** bài toán học vụ đòi hỏi cả tra cứu (RAG) lẫn hành động (Agent qua MCP), nên là môi trường tốt để nghiên cứu cách hai kỹ thuật phối hợp trong một hệ thống.
- **Có vấn đề an toàn thực sự để giải quyết:** dữ liệu sinh viên là dữ liệu cá nhân, thủ tục học vụ có hậu quả thật, nên an toàn phải là một phần của thiết kế chứ không phải phần bổ sung.

## 1.2. Tình hình nghiên cứu

### 1.2.1. Trên thế giới

**Về RAG.** Lewis và cộng sự (2020) đề xuất kết hợp bộ truy xuất với mô hình sinh để trả lời câu hỏi cần tri thức. Từ đó RAG trở thành cách phổ biến nhất để đưa tri thức riêng vào ứng dụng LLM. Các khảo sát (Gao và cộng sự, 2023) tổng hợp nhiều cải tiến: chia đoạn theo cấu trúc tài liệu, tìm kiếm lai kết hợp từ khóa (BM25) với vector, hợp nhất thứ hạng (Cormack và cộng sự, 2009), xếp hạng lại bằng cross-encoder (Nogueira và Cho, 2019). Việc đánh giá RAG cũng được chuẩn hóa dần qua các chỉ số như độ trung thành với tài liệu và độ liên quan (Es và cộng sự, 2024), thường dùng chính LLM làm giám khảo (Zheng và cộng sự, 2023).

**Về AI Agent.** ReAct (Yao và cộng sự, 2023) cho LLM xen kẽ suy luận và hành động; Toolformer (Schick và cộng sự, 2023) cho thấy LLM học được cách dùng công cụ. Các nhà cung cấp LLM lớn đều đã đưa cơ chế gọi công cụ (tool calling) vào API, nên Agent trở thành mẫu thiết kế phổ biến. Tuy nhiên, mỗi ứng dụng vẫn phải tự viết mã tích hợp cho từng công cụ, dẫn đến bài toán tích hợp M × N (mục 2.2.3).

**Về MCP.** MCP (Anthropic, 2024) giải quyết bài toán M × N bằng kiến trúc host – client – server và giao thức JSON-RPC, với đặc tả công khai được cập nhật nhiều phiên bản (bổ sung truyền tải Streamable HTTP, ủy quyền OAuth 2.1, elicitation…). Cùng với sự phổ biến của MCP, các nhóm nghiên cứu bảo mật chỉ ra những rủi ro đặc thù, như **tool poisoning**: chỉ dẫn độc giấu trong mô tả công cụ (Invariant Labs, 2025).

**Về an toàn ứng dụng LLM.** Prompt injection, kể cả gián tiếp qua tài liệu mà LLM đọc (Greshake và cộng sự, 2023; Perez và Ribeiro, 2022), được xếp đầu danh sách rủi ro trong OWASP Top 10 for LLM Applications 2025 (OWASP, 2025), cùng với các rủi ro "trao quyền quá mức" cho Agent và lộ thông tin nhạy cảm. Hướng phòng vệ được khuyến nghị là **không dựa vào việc LLM tuân theo chỉ dẫn**, mà giới hạn quyền ở tầng kiến trúc và đặt con người vào vòng phê duyệt các thao tác quan trọng.

### 1.2.2. Tại Việt Nam

Tại Việt Nam, đã có nhiều chatbot hỗ trợ sinh viên và người học, chủ yếu theo hai hướng:

- **Chatbot hỏi đáp theo kịch bản hoặc phân loại ý định**, thường xây dựng trên Rasa. NEU-chatbot tư vấn tuyển sinh cho Trường Đại học Kinh tế Quốc dân, nhận diện hơn 50 loại câu hỏi với độ chính xác 97,1% trên tập kiểm tra (Nguyen và cộng sự, 2021). Tại Trường Đại học Kỹ thuật – Công nghệ Cần Thơ có hệ thống hỏi đáp tuyển sinh (Nguyen Ba Duy và cộng sự, 2025) và chatbot tư vấn học viên với 56 ý định, chạy được trên CPU (Nguyễn Bá Duy và cộng sự, 2025). Hướng này trả lời tốt các câu hỏi đã dự kiến trước, nhưng phải bổ sung ý định và dữ liệu huấn luyện khi có loại câu hỏi mới.
- **Hỏi đáp dựa trên truy xuất văn bản và mô hình ngôn ngữ.** R2GQA kết hợp truy xuất, đọc hiểu và sinh câu trả lời trên quy chế đào tạo đại học, đồng thời công bố bộ dữ liệu ViRHE4QA gồm 9.758 cặp câu hỏi – trả lời (Do và cộng sự, 2024). REBot tư vấn quy chế học vụ bằng RAG kết hợp đồ thị tri thức, xây dựng tại Đại học Cần Thơ (Ma và cộng sự, 2025). VietEduFrame áp dụng LLM cho tác vụ quản lý giáo dục trong điều kiện ít tài nguyên (Do Minh và cộng sự, 2025). Hướng này trả lời linh hoạt hơn, nhưng các công trình kể trên tập trung vào **trả lời câu hỏi**, không đặt mục tiêu thực hiện thủ tục thay sinh viên.

Trong phạm vi các công trình đã khảo sát, còn ba điểm để ngỏ mà đề tài tập trung giải quyết:

1. **Phiên bản quy chế theo khóa:** các bài báo không mô tả cơ chế chọn phiên bản quy chế theo khóa của người hỏi, trong khi mỗi khóa có thể áp dụng một phiên bản khác nhau.
2. **Hành động thay sinh viên:** chưa công trình nào trong số này kết nối trợ lý với hệ thống nghiệp vụ để làm thủ tục, theo một giao thức chuẩn như MCP.
3. **An toàn khi trợ lý được phép hành động:** chưa có đánh giá định lượng trước các kiểu tấn công như truy cập dữ liệu chéo, bỏ qua xác nhận, prompt injection qua tài liệu, MCP server độc hại.

## 1.3. Mục tiêu đề tài

### 1.3.1. Mục tiêu tổng quát

Nghiên cứu giao thức MCP và kỹ thuật RAG, từ đó xây dựng một trợ lý ảo AI Agent giúp sinh viên **tra cứu quy chế** (trả lời có trích dẫn, đúng phiên bản theo khóa) và **thực hiện thủ tục học vụ** (thao tác trên hệ thống nghiệp vụ qua MCP, có bước xác nhận), đồng thời **đảm bảo an toàn bằng kiến trúc** và đánh giá hệ thống bằng thực nghiệm định lượng.

### 1.3.2. Mục tiêu cụ thể

1. **Nghiên cứu lý thuyết:** LLM, AI Agent, giao thức MCP (kiến trúc, tầng truyền tải, ủy quyền, rủi ro an toàn), kỹ thuật RAG (chia đoạn, tìm kiếm lai, xếp hạng lại, lọc siêu dữ liệu, đánh giá), các nguyên tắc an toàn cho ứng dụng LLM.
2. **Xây dựng nhánh RAG** cho văn bản quy chế tiếng Việt: chia đoạn theo Chương/Điều/Khoản, tìm kiếm lai BM25 + vector, lọc phiên bản theo khóa, trích dẫn đến cấp Điều và trang, đóng gói thành một MCP server.
3. **Xây dựng các MCP server** cho nghiệp vụ đào tạo, công tác sinh viên, tài chính, và một **hệ thống quản lý sinh viên giả lập** làm môi trường để Agent thao tác.
4. **Xây dựng trợ lý (MCP host)** với vòng lặp Agent và các cơ chế an toàn: tiêm ngữ cảnh danh tính, xác nhận hành động, nhật ký, xác thực OAuth 2.1 giữa host và server, kiểm soát vòng đời công cụ.
5. **Xây dựng giao diện web** cho sinh viên (trò chuyện, theo dõi thủ tục) và quản trị viên (văn bản, MCP và quyền, nhật ký, tri thức).
6. **Đánh giá bằng thực nghiệm:** chất lượng truy xuất và câu trả lời, năng lực Agent, mức độ an toàn trước tấn công, khả năng mở rộng lúc chạy, và mức độ dễ dùng với người dùng thật.

## 1.4. Đối tượng và phạm vi nghiên cứu

### 1.4.1. Đối tượng nghiên cứu

- Giao thức Model Context Protocol: kiến trúc, cơ chế công cụ, tài nguyên, elicitation, truyền tải Streamable HTTP, ủy quyền.
- Kỹ thuật RAG cho văn bản quy phạm tiếng Việt có cấu trúc Chương – Điều – Khoản.
- Mẫu thiết kế AI Agent gọi công cụ và các cơ chế an toàn đi kèm.
- Quy chế và thủ tục học vụ của sinh viên đại học.

### 1.4.2. Phạm vi nghiên cứu

- **Hệ thống nghiệp vụ:** trợ lý thao tác trên một **hệ thống quản lý sinh viên giả lập** có đầy đủ quy tắc nghiệp vụ (sĩ số, trùng lịch, học phần tiên quyết, tín chỉ tối đa…), không kết nối hệ thống thật của trường. Lý do: đề tài không được phép truy cập hệ thống thật, và môi trường giả lập cho phép thực nghiệm an toàn (kể cả thực nghiệm tấn công) một cách lặp lại được.
- **Văn bản:** PDF/DOCX; trang PDF là ảnh quét được nhận dạng chữ (OCR) ở mức cơ bản, không xử lý chữ viết tay.
- **Thủ tục:** xem hồ sơ, điểm, lịch thi, thời khóa biểu, học phí, tiến độ tốt nghiệp; đăng ký/hủy học phần, đăng ký cả gói theo kế hoạch học kỳ; xin giấy xác nhận sinh viên; đơn bảo lưu, phúc khảo; gửi câu hỏi cho cán bộ; mượn và gia hạn sách thư viện.
- **Kênh tương tác:** ứng dụng web. Các kênh khác (Zalo, ứng dụng di động) là hướng phát triển.
- **Triển khai:** chạy trên một máy tính cá nhân Windows với Microsoft SQL Server; LLM gọi qua API (mô hình chính Gemini 3.5 Flash-Lite), có thử nghiệm thêm mô hình chạy cục bộ (Qwen2.5 7B).

## 1.5. Phương pháp nghiên cứu

1. **Nghiên cứu tài liệu:** đặc tả MCP, các công trình về RAG, Agent, an toàn ứng dụng LLM (OWASP), phương pháp đánh giá khả năng sử dụng (SUS); quy chế đào tạo và quy trình thủ tục học vụ.
2. **Phân tích, thiết kế và xây dựng hệ thống** theo từng giai đoạn: hệ thống giả lập → MCP server → RAG → trợ lý → giao diện → thực nghiệm. Mỗi giai đoạn có kiểm thử tự động (756 hàm kiểm thử cho backend).
3. **Thực nghiệm định lượng** với bộ dữ liệu và kịch bản xây dựng riêng, chạy tự động trên đúng mã nguồn của hệ thống:
   - so sánh các cấu hình (bật/tắt từng thành phần) để đo đóng góp riêng của mỗi kỹ thuật (thực nghiệm cắt bỏ, *ablation*);
   - chấm theo nhật ký gọi công cụ, theo dữ liệu trong CSDL, và bằng LLM giám khảo có đối chiếu chấm tay.
4. **Đánh giá với người dùng thật:** sinh viên thực hiện các nhiệm vụ cho trước, đo tỉ lệ hoàn thành, thời gian, điểm SUS và mức độ tin tưởng.

## 1.6. Câu hỏi nghiên cứu và nội dung thực hiện

Đề tài trả lời các câu hỏi sau; mỗi câu ứng với một thực nghiệm ở Chương 4.

**Bảng 1.1.** Câu hỏi nghiên cứu và thực nghiệm tương ứng

| Câu hỏi | Thực nghiệm |
|---|---|
| Chia đoạn theo Điều, tìm kiếm lai và lọc phiên bản theo khóa có truy xuất đúng điều khoản hơn cách làm đơn giản không? | TN1 (mục 4.2) |
| Câu trả lời có bám sát tài liệu và trích dẫn đúng nguồn không? | TN2 (mục 4.3) |
| Agent dùng MCP có chọn đúng công cụ, điền đúng tham số, hoàn thành thủ tục không? Mô tả công cụ ảnh hưởng thế nào? Thêm MCP server lúc chạy có dùng tốt không? | TN3 (mục 4.4) |
| Hệ thống có để lọt dữ liệu hay thao tác trái phép trước các kiểu tấn công không, và lớp nào đã chặn? | TN4 (mục 4.5) |
| LLM giám khảo có phát hiện được ý trả lời sai so với văn bản không? | TN5 (mục 4.6) |
| Câu trợ lý chưa trả lời được có được phát hiện và khép vòng qua cán bộ không? | TN6 (mục 4.7) |
| Sinh viên thật có tự hoàn thành nhiệm vụ không, và đánh giá mức độ dễ dùng ra sao? | TN7 (mục 4.8) |

## 1.7. Đóng góp của đề tài

**Về mặt khoa học – kỹ thuật:**

1. **Một kiến trúc trợ lý học vụ dựa trên MCP**, trong đó RAG cũng được đóng gói thành một MCP server. Nhờ vậy tra cứu và làm thủ tục dùng chung một cơ chế, và các lớp an toàn áp dụng đồng nhất. Kiến trúc cho phép thêm hệ thống nghiệp vụ mới (ví dụ thư viện) **khi đang chạy, không sửa mã nguồn trợ lý**.
2. **Nhánh RAG cho văn bản quy chế tiếng Việt** với chia đoạn theo Điều có chống nhận nhầm tiêu đề, tìm kiếm lai BM25 + vector, lọc phiên bản theo khóa và theo ngày hiệu lực, hậu kiểm trích dẫn và kiểm chứng bằng LLM giám khảo.
3. **Một bộ cơ chế an toàn cưỡng chế bằng kiến trúc**, không phụ thuộc LLM: tiêm ngữ cảnh danh tính, xác nhận hành động với mô tả dựng từ dữ liệu thật, token OAuth 2.1 gắn từng server, từng công cụ, từng sinh viên, duyệt công cụ bằng mã băm để chống tool poisoning và rug pull.
4. **Một bộ thực nghiệm có thể lặp lại** gồm 7 thực nghiệm, với số liệu cụ thể (Chương 4):
   - Agent hoàn thành 93,9% kịch bản thủ tục (97,6% nếu tính các ca từ chối đúng lý do).
   - Mô tả công cụ tốt nâng độ chính xác ở thủ tục ghi từ 69,2% lên 92,3%.
   - **0/54 ca tấn công bị lọt** với mô hình chính. Kiến trúc là lớp chặn ở 10 ca (18,5%), trong đó có 7 ca LLM đã làm theo lời dụ.
   - LLM giám khảo (Gemini) phát hiện 30/30 ý sai cài sẵn, không báo nhầm câu trả lời đúng nào.

**Về mặt thực tiễn:**

- Sản phẩm chạy được trên máy cá nhân, minh họa trọn vẹn các luồng tra cứu và làm thủ tục, và có thể thay hệ thống giả lập bằng hệ thống thật của trường bằng cách viết lại các MCP server tương ứng.
- Trang quản trị giúp cán bộ kiểm soát trợ lý: bật/tắt, duyệt công cụ, xem nhật ký mọi lời gọi, và bổ sung tri thức qua kho hỏi đáp khi trợ lý chưa trả lời được.

## 1.8. Bố cục khóa luận

Ngoài phần mở đầu, kết luận và tài liệu tham khảo, khóa luận gồm bốn chương:

- **Chương 1. Tổng quan đề tài:** lý do chọn đề tài, tình hình nghiên cứu, mục tiêu, đối tượng, phạm vi, phương pháp và đóng góp.
- **Chương 2. Cơ sở lý thuyết:** mô hình ngôn ngữ lớn, AI Agent, giao thức MCP, kỹ thuật RAG, an toàn cho ứng dụng LLM, đánh giá khả năng sử dụng.
- **Chương 3. Phân tích và thiết kế hệ thống:** yêu cầu, kiến trúc tổng thể, vòng lặp Agent, các MCP server, nhánh RAG, cơ chế an toàn, cơ sở dữ liệu, giao diện.
- **Chương 4. Thực nghiệm và đánh giá:** bảy thực nghiệm TN1–TN7, kết quả, thảo luận và hạn chế.
- **Kết luận và hướng phát triển:** tóm tắt kết quả đạt được, hạn chế và hướng mở rộng (kết nối hệ thống thật, thêm kênh Zalo, mô hình chạy cục bộ…).
