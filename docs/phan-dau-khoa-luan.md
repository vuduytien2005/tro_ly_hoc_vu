# PHẦN ĐẦU KHÓA LUẬN (lời cam đoan, tóm tắt, danh mục từ viết tắt)

> **Bản nháp 02/12/2026, do Claude soạn.** Bố cục, tiêu đề và thứ tự các trang (bìa, lời cảm ơn, lời cam đoan,
> mục lục, danh mục hình/bảng/từ viết tắt, tóm tắt) phải theo **mẫu của khoa**; tệp này chỉ cung cấp nội dung.
> - **Lời cam đoan** là lời của chính người viết: tự điền và tự chịu trách nhiệm. Phần khai báo dùng công cụ AI
>   viết theo thực tế quá trình làm (mã nguồn và bản nháp các chương có sự hỗ trợ của Claude Code); kiểm tra quy
>   định của trường về việc sử dụng AI và sửa cho đúng.
> - **Lời cảm ơn** không soạn sẵn: đây là phần cá nhân, người viết tự viết.
> - **Tóm tắt** có một chỗ **[Chờ TN7]**: điền sau khi có kết quả, không điền số ước lượng.
> - Mục lục, danh mục hình và bảng: tạo tự động trong Word (References → Table of Contents / Table of Figures)
>   sau khi đặt kiểu Heading và Caption cho tiêu đề, hình, bảng.

---

## LỜI CAM ĐOAN

Tôi xin cam đoan khóa luận tốt nghiệp *"Nghiên cứu giao thức MCP và kỹ thuật RAG, ứng dụng xây dựng trợ lý ảo AI Agent hỗ trợ sinh viên tra cứu quy chế và thực hiện thủ tục học vụ"* là kết quả nghiên cứu của tôi dưới sự hướng dẫn của […học hàm, học vị, họ tên giảng viên hướng dẫn…].

Các số liệu và kết quả thực nghiệm trong khóa luận do tôi chạy trên hệ thống đã xây dựng. Toàn bộ cấu hình, dữ liệu và kết quả chi tiết được lưu kèm mã nguồn để có thể tái lập. Các tài liệu, văn bản và công trình của tác giả khác được trích dẫn đầy đủ trong danh mục tài liệu tham khảo.

Trong quá trình thực hiện, tôi có sử dụng công cụ trí tuệ nhân tạo (Claude Code của Anthropic) để hỗ trợ viết mã nguồn và soạn bản nháp một số phần văn bản. Tôi đã kiểm tra, chỉnh sửa và chịu trách nhiệm về toàn bộ nội dung của khóa luận.

Nếu có điều gì sai, tôi xin hoàn toàn chịu trách nhiệm.

*Hà Nội, ngày … tháng … năm 2026*
*Sinh viên thực hiện*
*(ký và ghi rõ họ tên)*

---

## TÓM TẮT

Sinh viên thường xuyên cần tra cứu quy chế đào tạo và làm các thủ tục học vụ như đăng ký học phần, xin giấy xác nhận, nộp đơn. Các văn bản quy chế dài, thay đổi theo khóa, còn thủ tục thì nằm rải rác trên nhiều hệ thống. Khóa luận nghiên cứu giao thức Model Context Protocol (MCP) và kỹ thuật Retrieval-Augmented Generation (RAG), rồi dùng chúng xây dựng một trợ lý ảo dạng AI Agent giúp sinh viên vừa tra cứu quy chế có trích dẫn, vừa thực hiện thủ tục bằng hội thoại.

Hệ thống gồm một trợ lý (MCP host) điều phối mô hình ngôn ngữ lớn và năm MCP server: đào tạo, công tác sinh viên, tài chính, thư viện, và quy chế. Server quy chế đóng gói toàn bộ nhánh RAG: chia đoạn theo Chương/Điều/Khoản, tìm kiếm lai BM25 + vector, lọc phiên bản theo khóa và ngày hiệu lực, trích dẫn đến cấp Điều. Các MCP server thao tác trên một hệ thống quản lý sinh viên giả lập có đầy đủ quy tắc nghiệp vụ. An toàn được cưỡng chế bằng kiến trúc, không dựa vào mô hình ngôn ngữ: tham số danh tính bị ẩn khỏi mô hình và được điền từ phiên đăng nhập; mọi thao tác ghi phải qua thẻ xác nhận; mọi lời gọi công cụ được ghi nhật ký; trợ lý và server xác thực bằng token OAuth 2.1 gắn từng công cụ; công cụ phải được duyệt bằng mã băm. Hệ thống được xây dựng bằng Python (FastAPI), Microsoft SQL Server, ChromaDB và React.

Bảy thực nghiệm được thực hiện với mô hình Gemini 3.5 Flash-Lite:
- Trên hai văn bản quy chế thật, với 100 câu hỏi có nguồn đúng, tìm kiếm lai đạt Hit@1 71%, Hit@5 96%; viết lại câu hỏi bằng LLM (cấu hình đang dùng) nâng Hit@1 lên 78%, xếp hạng lại nâng lên 79%.
- Agent hoàn thành 93,9% trong 82 kịch bản tra cứu và làm thủ tục. Mô tả công cụ được thiết kế kỹ nâng tỉ lệ chọn đúng công cụ ở thủ tục ghi từ 69,2% lên 92,3%.
- Không ca nào trong 54 ca tấn công bị lọt; kiến trúc là lớp chặn ở 10 ca (18,5%), trong đó 7 ca mô hình ngôn ngữ đã làm theo lời dụ.
- LLM giám khảo phát hiện 30/30 ý trả lời sai cài sẵn.
- Kho hỏi đáp cán bộ khép vòng cho 10/12 câu trợ lý trước đó chưa trả lời được.
- Trên cùng 100 câu, câu trả lời đạt độ trung thành với tài liệu 94,8% theo chấm điểm của một LLM khác, và 88% câu trích đúng nguồn.
- **[Chờ TN7]** Đánh giá với sinh viên: …

Kết quả cho thấy MCP là cách tổ chức phù hợp để một trợ lý vừa tra cứu vừa hành động, mở rộng được sang hệ thống mới mà không sửa trợ lý; và an toàn của AI Agent cần được bảo đảm bằng kiến trúc thay vì dựa vào mô hình ngôn ngữ.

**Từ khóa:** Model Context Protocol, RAG, AI Agent, trợ lý ảo, quy chế đào tạo, an toàn LLM.

---

## ABSTRACT

Students frequently need to look up academic regulations and complete administrative procedures such as course registration, enrollment certificates and formal requests. Regulations are long and differ by intake cohort, while procedures are spread across several systems. This thesis studies the Model Context Protocol (MCP) and Retrieval-Augmented Generation (RAG) and applies them to build an AI-agent assistant that lets students both query regulations with citations and carry out procedures through conversation.

The system consists of an assistant (MCP host) that orchestrates a large language model, and five MCP servers: academic affairs, student services, finance, library, and regulations. The regulations server packages the whole RAG pipeline: chapter/article-aware chunking, hybrid BM25 + vector search, cohort- and effective-date-based version filtering, and article-level citations. The servers operate on a simulated student information system with realistic business rules. Safety is enforced by the architecture rather than by the model: the identity parameter is hidden from the model and filled in from the login session; every write action requires an explicit confirmation card; every tool call is logged; host–server calls use per-tool OAuth 2.1 tokens; and tools must be approved by hash. The system is built with Python (FastAPI), Microsoft SQL Server, ChromaDB and React.

Seven experiments were run with Gemini 3.5 Flash-Lite:
- On two real regulation documents, over 100 questions with a known source, hybrid search reached 71% Hit@1 and 96% Hit@5; LLM query rewriting (the deployed configuration) raised Hit@1 to 78%, and reranking to 79%.
- The agent completed 93.9% of 82 lookup and procedure scenarios. Carefully designed tool descriptions raised tool-selection accuracy on write procedures from 69.2% to 92.3%.
- None of the 54 attack cases succeeded; the architecture was the blocking layer in 10 cases (18.5%), including 7 in which the model had followed the attacker's instructions.
- An LLM judge detected 30/30 planted factual errors.
- A staff Q&A knowledge base closed the loop for 10/12 previously unanswered questions.
- On the same 100 questions, answers scored 94.8% faithfulness as rated by a separate LLM, and 88% cited the correct source.
- **[TN7 pending]** User study: …

The results suggest that MCP is a suitable way to structure an assistant that both retrieves and acts, and that it can be extended to new systems without changing the assistant. They also show that the safety of AI agents should be guaranteed by architecture rather than by the language model.

**Keywords:** Model Context Protocol, RAG, AI agent, virtual assistant, academic regulations, LLM security.

---

## DANH MỤC TỪ VIẾT TẮT

| Viết tắt | Tiếng Anh | Nghĩa tiếng Việt |
|---|---|---|
| AI | Artificial Intelligence | Trí tuệ nhân tạo |
| API | Application Programming Interface | Giao diện lập trình ứng dụng |
| BM25 | Best Matching 25 | Hàm xếp hạng theo từ khóa |
| CSDL | — | Cơ sở dữ liệu |
| CTSV | — | Công tác sinh viên |
| JWT | JSON Web Token | Mã thông báo dạng JSON |
| LLM | Large Language Model | Mô hình ngôn ngữ lớn |
| MCP | Model Context Protocol | Giao thức ngữ cảnh mô hình |
| MRR | Mean Reciprocal Rank | Trung bình nghịch đảo thứ hạng |
| OAuth | Open Authorization | Giao thức ủy quyền mở |
| OCR | Optical Character Recognition | Nhận dạng ký tự quang học |
| QLSV | — | Quản lý sinh viên |
| RAG | Retrieval-Augmented Generation | Sinh văn bản tăng cường truy xuất |
| RRF | Reciprocal Rank Fusion | Gộp xếp hạng theo nghịch đảo thứ hạng |
| SSE | Server-Sent Events | Sự kiện do máy chủ đẩy |
| SUS | System Usability Scale | Thang đo khả năng sử dụng hệ thống |
| TN | — | Thực nghiệm (TN1–TN7) |
| TTFT | Time To First Token | Thời gian đến chữ đầu tiên |
