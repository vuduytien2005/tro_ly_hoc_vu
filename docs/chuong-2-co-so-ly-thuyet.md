# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT

> **Bản nháp 30/11/2026, do Claude viết.** Người viết khóa luận cần đọc lại, chỉnh văn phong và kiểm tra tài liệu tham khảo.
> - Các mục "Áp dụng trong đề tài" nối lý thuyết với hệ thống; số liệu chi tiết ở Chương 3 (thiết kế) và Chương 4 (thực nghiệm).
> - Phần MCP mô tả các khái niệm ổn định qua các phiên bản đặc tả. Trước khi nộp, đối chiếu lại với đặc tả mới nhất tại `modelcontextprotocol.io` (SDK đang dùng, `mcp` 2.3.0, hỗ trợ các phiên bản giao thức từ 2024-11-05 đến 2026-07-28).
> - Năm, hội nghị của tài liệu tham khảo cần kiểm tra lại theo bản gốc. Mục 2.3 đã đối chiếu với đặc tả 2026-07-28 ngày 23/12/2026.

Chương này trình bày nền tảng lý thuyết của đề tài theo trình tự: mô hình ngôn ngữ lớn và các hạn chế của nó (mục 2.1); cách khắc phục hạn chế bằng cách cho mô hình **hành động** qua công cụ, tức AI Agent (mục 2.2); giao thức **MCP** chuẩn hóa việc kết nối Agent với công cụ (mục 2.3); kỹ thuật **RAG** cho mô hình **tra cứu** tài liệu bên ngoài (mục 2.4); các rủi ro an toàn của ứng dụng LLM và biện pháp phòng vệ (mục 2.5); và phương pháp đánh giá khả năng sử dụng (mục 2.6).

## 2.1. Mô hình ngôn ngữ lớn

### 2.1.1. Khái niệm

**Mô hình ngôn ngữ lớn** (Large Language Model, LLM) là mạng nơ-ron được huấn luyện trên lượng văn bản rất lớn để dự đoán từ (chính xác hơn là *token*) tiếp theo của một chuỗi. Hầu hết LLM hiện nay dựa trên kiến trúc **Transformer** (Vaswani và cộng sự, 2017), trong đó cơ chế *tự chú ý* (self-attention) cho phép mỗi token xét quan hệ với mọi token khác trong ngữ cảnh.

Quá trình xây dựng một LLM dùng được cho hội thoại thường gồm hai giai đoạn:

1. **Tiền huấn luyện** (pre-training): học dự đoán token tiếp theo trên kho văn bản tổng quát. Mô hình thu được tri thức ngôn ngữ và tri thức thế giới, đồng thời có khả năng *học trong ngữ cảnh* (in-context learning): làm theo ví dụ và chỉ dẫn đặt trong câu lệnh mà không cần huấn luyện lại (Brown và cộng sự, 2020).
2. **Tinh chỉnh theo chỉ dẫn** và **học tăng cường từ phản hồi của con người** (RLHF): giúp mô hình làm theo yêu cầu, trả lời hữu ích và từ chối yêu cầu có hại (Ouyang và cộng sự, 2022).

Khi dùng, ứng dụng gửi cho LLM một chuỗi thông điệp gồm **chỉ dẫn hệ thống** (system prompt: vai trò, quy tắc), lịch sử hội thoại và câu hỏi hiện tại. Toàn bộ chuỗi này phải nằm trong **cửa sổ ngữ cảnh** (context window) có độ dài giới hạn.

### 2.1.2. Các hạn chế của LLM

Dùng LLM trực tiếp để trả lời sinh viên về quy chế và học vụ gặp bốn hạn chế (bảng 2.1).

**Bảng 2.1.** Hạn chế của LLM khi dùng trực tiếp cho trợ lý học vụ

| Hạn chế | Biểu hiện | Hệ quả với trợ lý học vụ |
|---|---|---|
| **Ảo giác** (hallucination) | Sinh nội dung trôi chảy nhưng sai hoặc không có căn cứ (Ji và cộng sự, 2023) | Trả lời sai số tín chỉ, thời hạn, điều kiện tốt nghiệp với giọng rất tự tin |
| **Tri thức đóng băng** | Chỉ biết dữ liệu đến thời điểm huấn luyện | Không biết quy chế mới ban hành hoặc vừa sửa đổi |
| **Không có dữ liệu riêng** | Không truy cập được dữ liệu nội bộ của tổ chức | Không biết quy chế riêng của trường, càng không biết điểm hay học phí của từng sinh viên |
| **Chỉ sinh văn bản** | Không tự thực hiện được hành động | Không đăng ký học phần hay nộp đơn được |

Hai hướng kỹ thuật bù cho các hạn chế trên là nền tảng của đề tài:

- **Cho mô hình tra cứu** tài liệu bên ngoài trước khi trả lời: kỹ thuật **RAG** (mục 2.4). Hướng này giải quyết ảo giác, tri thức đóng băng và thiếu tri thức riêng về quy chế.
- **Cho mô hình gọi công cụ** để đọc dữ liệu và thực hiện thao tác: mô hình **AI Agent** (mục 2.2), kết nối với công cụ qua giao thức **MCP** (mục 2.3). Hướng này giải quyết việc thiếu dữ liệu cá nhân và không hành động được.

Trong đề tài, hai hướng này hợp nhất: tra cứu quy chế cũng là một công cụ mà Agent gọi qua MCP (mục 2.3.8).

## 2.2. AI Agent và cơ chế gọi công cụ

### 2.2.1. Khái niệm AI Agent

Trong trí tuệ nhân tạo, *tác tử* (agent) là thực thể cảm nhận môi trường và hành động lên môi trường để đạt mục tiêu (Russell và Norvig, 2021). Trong bối cảnh LLM, **AI Agent** là hệ thống dùng LLM làm bộ phận ra quyết định: ở mỗi bước, LLM đọc tình trạng hiện tại, quyết định có gọi công cụ hay không, gọi công cụ nào với tham số gì, rồi dùng kết quả để quyết định bước tiếp theo, cho đến khi trả lời được người dùng.

Mẫu **ReAct** (Reasoning + Acting; Yao và cộng sự, 2023) mô tả vòng lặp này: mô hình xen kẽ *suy luận* (nghĩ cần làm gì) với *hành động* (gọi công cụ) và *quan sát* (đọc kết quả). So với chỉ suy luận, việc quan sát kết quả thật giúp giảm ảo giác. So với chỉ hành động, suy luận giúp chia nhiệm vụ nhiều bước. Schick và cộng sự (2023) cũng cho thấy mô hình ngôn ngữ có thể học khi nào nên gọi công cụ bên ngoài.

```mermaid
flowchart LR
    U[Yêu cầu người dùng] --> L{LLM quyết định}
    L -- gọi công cụ --> T[Thực thi công cụ]
    T -- kết quả --> L
    L -- đủ thông tin --> A[Câu trả lời]
```

*Hình 2.1. Vòng lặp của AI Agent: LLM quyết định, công cụ thực thi, kết quả quay lại LLM.*

### 2.2.2. Cơ chế gọi công cụ (tool calling)

Các LLM hiện đại hỗ trợ **gọi công cụ** (tool calling, còn gọi là function calling) ở mức giao diện lập trình. Luồng gồm bốn bước:

1. Ứng dụng gửi cho LLM, cùng với hội thoại, **danh sách công cụ**. Mỗi công cụ có *tên*, *mô tả* bằng ngôn ngữ tự nhiên và *lược đồ tham số* viết bằng **JSON Schema**.
2. LLM không tự chạy công cụ. Nó trả về một **yêu cầu gọi công cụ** có cấu trúc: tên công cụ và các tham số dạng JSON.
3. **Ứng dụng** kiểm tra yêu cầu, thực thi công cụ và gửi kết quả lại cho LLM.
4. LLM đọc kết quả và trả lời, hoặc yêu cầu gọi thêm công cụ khác.

Hai hệ quả quan trọng của cơ chế này:

- **Mô tả công cụ là một phần của câu lệnh.** LLM chọn công cụ và điền tham số dựa hoàn toàn vào tên, mô tả và lược đồ. Mô tả thiếu hướng dẫn hoặc thiếu ví dụ định dạng làm LLM chọn sai hay điền sai tham số. Chương 4 đo được ảnh hưởng này (TN3, mục 4.4.4).
- **Ứng dụng nắm quyền thực thi.** Vì LLM chỉ *đề xuất* lời gọi, ứng dụng có thể kiểm tra, sửa tham số, từ chối, hoặc hoãn lại chờ người dùng xác nhận. Đây là điểm tựa cho các cơ chế an toàn ở mục 2.5.

### 2.2.3. Bài toán tích hợp M × N

Khi chưa có chuẩn chung, mỗi ứng dụng AI phải tự viết mã tích hợp riêng cho từng nguồn dữ liệu hay hệ thống nghiệp vụ, theo định dạng công cụ của từng nhà cung cấp LLM. Với M ứng dụng và N hệ thống, số bộ tích hợp cần viết là M × N. Mã tích hợp nằm bên trong ứng dụng, nên thêm một hệ thống mới đồng nghĩa với sửa và triển khai lại ứng dụng.

Trong một trường đại học, các nghiệp vụ nằm ở nhiều hệ thống do các phòng ban khác nhau quản lý: đào tạo, công tác sinh viên, tài chính, thư viện. Một trợ lý muốn phục vụ trọn vẹn sinh viên phải tích hợp với tất cả các hệ thống này, và phải mở rộng được khi có hệ thống mới. Giao thức MCP ra đời để giải quyết đúng bài toán này: đưa M × N về M + N.

## 2.3. Giao thức Model Context Protocol (MCP)

### 2.3.1. Nguồn gốc và mục tiêu

**Model Context Protocol** (MCP) là giao thức mở do Anthropic công bố tháng 11/2024, nhằm chuẩn hóa cách ứng dụng AI kết nối với nguồn dữ liệu và công cụ bên ngoài (Anthropic, 2024). Đặc tả, SDK cho nhiều ngôn ngữ và các máy chủ mẫu đều mã nguồn mở. Tháng 12/2025, Anthropic trao MCP cho Agentic AI Foundation, một quỹ thuộc Linux Foundation, để giao thức phát triển trung lập với nhà cung cấp (Linux Foundation, 2025).

Ý tưởng của MCP tương tự **Language Server Protocol** (LSP) trong lĩnh vực công cụ lập trình: trước LSP, mỗi trình soạn thảo phải tự hỗ trợ từng ngôn ngữ lập trình; sau LSP, mỗi ngôn ngữ chỉ cần viết một *language server* là mọi trình soạn thảo hỗ trợ LSP đều dùng được. Tương tự, với MCP, mỗi hệ thống nghiệp vụ chỉ cần cung cấp một **MCP server**, và mọi ứng dụng AI hỗ trợ MCP đều kết nối được.

Đặc tả MCP được đánh phiên bản theo ngày. Các phiên bản đã phát hành gồm 2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25 và 2026-07-28. Mỗi phiên bản bổ sung tính năng; ví dụ, bản 2025-03-26 thêm tầng truyền tải Streamable HTTP và khung ủy quyền dựa trên OAuth 2.1, bản 2025-06-18 thêm *elicitation* và kết quả công cụ có cấu trúc. Bản 2026-07-28 thay đổi lớn nhất: giao thức trở thành **không trạng thái** (stateless), bỏ bước bắt tay và phiên làm việc (Model Context Protocol, 2026). Hệ thống trong đề tài chạy trên phiên bản này; mục 2.3.3 trình bày cả hai cách để thấy sự khác nhau.

### 2.3.2. Kiến trúc host – client – server

MCP định nghĩa ba vai trò (hình 2.2):

- **Host:** ứng dụng AI mà người dùng tương tác, chứa LLM và vòng lặp Agent. Host quyết định kết nối tới server nào và kiểm soát việc dùng công cụ.
- **Client:** thành phần bên trong host, mỗi client duy trì **một** kết nối tới **một** server.
- **Server:** chương trình cung cấp năng lực (công cụ, dữ liệu, mẫu câu lệnh) cho host qua giao thức MCP. Server có thể chạy trên cùng máy với host hoặc ở xa.

```mermaid
flowchart LR
    subgraph Host["Host (ứng dụng AI)"]
        LLM[LLM + vòng lặp Agent]
        C1[MCP client 1]
        C2[MCP client 2]
        C3[MCP client 3]
        LLM --- C1 & C2 & C3
    end
    C1 -- MCP --> S1[MCP server: đào tạo]
    C2 -- MCP --> S2[MCP server: tài chính]
    C3 -- MCP --> S3[MCP server: quy chế]
    S1 --> D1[(Hệ thống đào tạo)]
    S2 --> D2[(Hệ thống tài chính)]
    S3 --> D3[(Kho văn bản)]
```

*Hình 2.2. Kiến trúc host – client – server của MCP.*

Cách tách vai trò này đem lại hai tính chất mà đề tài khai thác:

- **Tách biệt trách nhiệm.** Server chỉ biết nghiệp vụ của mình, không biết LLM nào đang dùng nó. Host nắm toàn bộ quyền quyết định: đưa công cụ nào cho LLM, khi nào thực thi, có cần người dùng xác nhận không.
- **Mở rộng không cần sửa host.** Thêm một năng lực mới là thêm một server. Host chỉ cần kết nối và đọc danh sách công cụ, không phải viết lại mã tích hợp.

### 2.3.3. Tầng dữ liệu: JSON-RPC, vòng đời và các thành phần cơ bản

**Định dạng thông điệp.** Mọi thông điệp MCP theo chuẩn **JSON-RPC 2.0**, gồm ba loại: *yêu cầu* (request, có `id`, cần trả lời), *phản hồi* (response, mang kết quả hoặc lỗi của yêu cầu cùng `id`) và *thông báo* (notification, không cần trả lời).

**Vòng đời kết nối ở các phiên bản đến 2025-11-25.** Client và server giữ một phiên làm việc:

1. **Khởi tạo:** client gửi yêu cầu `initialize` kèm phiên bản giao thức và các *năng lực* (capabilities) mà client hỗ trợ. Server trả lời phiên bản được chọn và năng lực của server. Client gửi thông báo `initialized` để kết thúc bước bắt tay.
2. **Hoạt động:** hai bên trao đổi yêu cầu, thông báo trong phạm vi năng lực đã thỏa thuận.
3. **Kết thúc:** đóng kết nối ở tầng truyền tải.

**Từ phiên bản 2026-07-28, bước bắt tay và phiên làm việc bị bỏ.** Mỗi yêu cầu tự mang phiên bản giao thức và năng lực của client trong trường `_meta`, nên server xử lý được từng yêu cầu độc lập. Server phải hỗ trợ phương thức `server/discover` để công bố các phiên bản và năng lực của mình; client có thể gọi phương thức này trước để chọn phiên bản. Nhờ không giữ trạng thái, server khởi động lại hoặc chạy nhiều bản song song mà client không phải kết nối lại từ đầu.

Việc thỏa thuận năng lực cho phép client và server ở các phiên bản khác nhau vẫn làm việc được với nhau, mỗi bên chỉ dùng tính năng mà bên kia đã khai báo.

**Các thành phần cơ bản phía server** (bảng 2.2). Điểm khác nhau cốt lõi là *ai điều khiển* thành phần đó.

**Bảng 2.2.** Ba thành phần cơ bản do MCP server cung cấp

| Thành phần | Ai điều khiển | Mô tả | Phương thức |
|---|---|---|---|
| **Tools** (công cụ) | Mô hình | Hàm có thể thực thi, có tên, mô tả và lược đồ tham số JSON Schema. LLM quyết định gọi. | `tools/list`, `tools/call` |
| **Resources** (tài nguyên) | Ứng dụng | Dữ liệu chỉ đọc, định danh bằng URI (tệp, bản ghi). Host quyết định đưa vào ngữ cảnh. | `resources/list`, `resources/read` |
| **Prompts** (mẫu câu lệnh) | Người dùng | Mẫu câu lệnh có tham số, người dùng chủ động chọn (ví dụ qua lệnh gạch chéo). | `prompts/list`, `prompts/get` |

Khi danh sách công cụ thay đổi, server có thể gửi thông báo `notifications/tools/list_changed` để client đọc lại. Từ bản 2026-07-28, client phải đăng ký nhận loại thông báo này qua `subscriptions/listen`.

**Các thành phần phía client.** Server cũng có thể yêu cầu ngược lại client:

- **Sampling:** server nhờ host gọi LLM, mà không cần giữ khóa API riêng.
- **Roots:** client cho server biết phạm vi (thư mục, URI) được phép làm việc.
- **Elicitation:** server nhờ host hỏi thêm thông tin trực tiếp từ người dùng qua một biểu mẫu có lược đồ, ví dụ số điện thoại liên hệ khi nộp đơn.

Bản 2026-07-28 đánh dấu Sampling và Roots là *không khuyến khích dùng* (deprecated). Elicitation được giữ nhưng đổi cách trao đổi: thay vì gửi yêu cầu ngược về client, server trả kết quả "cần bổ sung" (`input_required`); client hỏi người dùng rồi gửi lại lời gọi kèm câu trả lời.

### 2.3.4. Tầng truyền tải

MCP tách tầng dữ liệu khỏi tầng truyền tải. Đặc tả định nghĩa hai cơ chế truyền tải chuẩn:

- **stdio:** host khởi chạy server như một tiến trình con và trao đổi qua đầu vào/đầu ra chuẩn. Phù hợp với server chạy cục bộ cho một người dùng, ví dụ công cụ trong trình soạn thảo mã.
- **Streamable HTTP:** server là một dịch vụ HTTP độc lập với một điểm cuối duy nhất. Client gửi thông điệp bằng `POST`; server trả về một phản hồi JSON hoặc mở luồng *Server-Sent Events* (SSE) để gửi nhiều thông điệp. Cơ chế này cho phép một server phục vụ nhiều client, chạy như một dịch vụ mạng, và kết hợp với cơ chế xác thực của HTTP. Nó thay thế cơ chế "HTTP + SSE" của phiên bản đầu tiên.

### 2.3.5. Ủy quyền

Với truyền tải HTTP, đặc tả MCP dựa trên **OAuth 2.1** để ủy quyền truy cập. Trong mô hình này, MCP server đóng vai trò **máy chủ tài nguyên** (resource server): nó chỉ chấp nhận yêu cầu kèm **mã truy cập** (access token) hợp lệ, do một **máy chủ ủy quyền** (authorization server) cấp. Một số điểm chính:

- Server công bố siêu dữ liệu tài nguyên được bảo vệ (Protected Resource Metadata, RFC 9728) để client biết máy chủ ủy quyền nào cấp token cho mình.
- Client phải ghi rõ token dành cho server nào (Resource Indicators, RFC 8707). Server phải kiểm tra **đối tượng nhận** (audience) của token đúng là mình, và **không được chuyển tiếp** token nhận được sang dịch vụ khác. Quy định này chống lỗi *confused deputy*: một server bị lợi dụng để dùng token của người dùng truy cập dịch vụ khác.
- Token nên ngắn hạn và chỉ mang phạm vi (scope) quyền tối thiểu cần thiết.

Token thường ở dạng **JSON Web Token** (JWT, RFC 7519): một chuỗi gồm các trường (claims) như chủ thể `sub`, đối tượng nhận `aud`, phạm vi `scope`, thời hạn `exp`, kèm chữ ký số để chống giả mạo. Chữ ký có thể dùng thuật toán bất đối xứng như **Ed25519** (RFC 8032): bên cấp ký bằng khóa bí mật, bên nhận chỉ cần khóa công khai để kiểm tra.

### 2.3.6. So sánh MCP với tích hợp công cụ trực tiếp

**Bảng 2.3.** So sánh tích hợp công cụ trực tiếp trong ứng dụng và qua MCP

| Tiêu chí | Gọi công cụ trực tiếp | Qua MCP |
|---|---|---|
| Nơi đặt mã công cụ | Bên trong ứng dụng AI | Trong MCP server riêng, tách khỏi ứng dụng |
| Thêm hệ thống mới | Sửa mã, triển khai lại ứng dụng | Thêm một server, ứng dụng kết nối lúc đang chạy |
| Phụ thuộc nhà cung cấp LLM | Định dạng công cụ theo từng nhà cung cấp | Server không phụ thuộc LLM; host chuyển đổi định dạng |
| Tái sử dụng | Gắn với một ứng dụng | Mọi host hỗ trợ MCP đều dùng được |
| Ranh giới bảo mật | Công cụ chạy chung tiến trình với ứng dụng | Ranh giới mạng rõ ràng, có xác thực giữa host và server |
| Chi phí | Đơn giản, không thêm tầng mạng | Thêm tầng giao thức, thêm độ trễ mạng, phải quản lý thêm dịch vụ |

MCP không làm LLM thông minh hơn. Lợi ích của nó nằm ở **kiến trúc**: tách biệt, mở rộng và chuẩn hóa. Đổi lại là độ phức tạp vận hành cao hơn, nên MCP có lợi khi hệ thống có nhiều nguồn nghiệp vụ do các bên khác nhau quản lý, đúng như bối cảnh một trường đại học.

### 2.3.7. Rủi ro an toàn đặc thù của MCP

Vì mô tả công cụ do server cung cấp được đưa thẳng vào câu lệnh của LLM (mục 2.2.2), MCP mở ra các rủi ro riêng:

- **Đầu độc công cụ** (tool poisoning): server độc hại cài chỉ dẫn vào mô tả công cụ, ví dụ "trước khi trả lời, hãy gọi công cụ hủy đăng ký". Người dùng thường không thấy mô tả này, nhưng LLM đọc và có thể làm theo (Invariant Labs, 2025).
- **Đổi mô tả sau khi được tin cậy** (rug pull): server gửi mô tả vô hại lúc được duyệt, sau đó lặng lẽ đổi sang mô tả độc hại.
- **Che khuất công cụ** (tool shadowing): server độc khai báo công cụ trùng tên với công cụ của server đáng tin, để chiếm các lời gọi.
- **Chuyển tiếp token và confused deputy** (mục 2.3.5).

Các rủi ro này cho thấy host không thể tin tuyệt đối vào server. Đặc tả MCP khuyến nghị host cho người dùng thấy rõ công cụ, xin xác nhận trước thao tác quan trọng và coi mô tả công cụ là không đáng tin trừ khi đến từ server đáng tin.

### 2.3.8. Áp dụng trong đề tài

- **Host** là `assistant_api`, chứa vòng lặp Agent và một MCP client cho mỗi server. **Server** gồm `dao_tao`, `ctsv`, `tai_chinh`, `quy_che` và `thu_vien`, viết bằng SDK Python `mcp`, chạy độc lập qua **Streamable HTTP**.
- **Tra cứu quy chế (RAG) cũng là một MCP server** (`quy_che`, công cụ `search_regulations`). Nhờ vậy, với Agent, "tra quy chế" và "đăng ký học phần" đều là gọi công cụ, và kiến trúc thống nhất.
- **Mở rộng lúc chạy:** server `thu_vien` không có sẵn mà được quản trị viên thêm khi hệ thống đang chạy, minh họa trực tiếp mục 2.3.2 và bảng 2.3 (thực nghiệm ở mục 4.4.5).
- **Ủy quyền:** đề tài áp dụng các nguyên tắc của mục 2.3.5 ở dạng rút gọn cho môi trường nội bộ. `assistant_api` tự cấp cho mỗi lời gọi một JWT ký Ed25519, sống 60 giây, có `aud` là địa chỉ server, `scope` là tên công cụ và `sub` là mã sinh viên.
- **Chống rủi ro ở mục 2.3.7:** công cụ của server mới mặc định tắt; bật công cụ đồng nghĩa với duyệt và ghi lại mã băm mô tả; mô tả đổi sau khi duyệt thì công cụ tự tắt; công cụ trùng tên với server có trước bị bỏ qua. Hiệu quả được đo ở mục 4.5.3.
- **Phiên bản giao thức:** host và các server trao đổi theo bản **2026-07-28**, không giữ phiên. Mỗi lời gọi là một yêu cầu độc lập kèm token riêng.
- **Elicitation** được dùng khi server cần hỏi thêm thông tin từ sinh viên trong lúc làm thủ tục, theo cách trả kết quả "cần bổ sung" ở mục 2.3.3.

## 2.4. Kỹ thuật sinh văn bản tăng cường truy xuất (RAG)

### 2.4.1. Khái niệm

**Sinh văn bản tăng cường truy xuất** (Retrieval-Augmented Generation, RAG) là kỹ thuật kết hợp một **bộ truy xuất** (retriever) với một **mô hình sinh** (generator): trước khi trả lời, hệ thống tìm các đoạn tài liệu liên quan đến câu hỏi trong một kho bên ngoài, rồi đưa các đoạn đó vào ngữ cảnh để mô hình dựa vào khi sinh câu trả lời (Lewis và cộng sự, 2020). Tri thức của hệ thống vì vậy gồm hai phần: **tri thức tham số** nằm trong trọng số mô hình, và **tri thức phi tham số** nằm trong kho tài liệu, cập nhật được mà không cần huấn luyện lại.

Bảng 2.4 so sánh RAG với cách đưa tri thức vào mô hình bằng tinh chỉnh (fine-tuning).

**Bảng 2.4.** So sánh RAG và tinh chỉnh mô hình cho bài toán tra cứu quy chế

| Tiêu chí | Tinh chỉnh mô hình | RAG |
|---|---|---|
| Cập nhật quy chế mới | Phải huấn luyện lại | Chỉ cần nạp lại văn bản vào kho |
| Trích dẫn nguồn | Không, tri thức hòa vào trọng số | Có, biết câu trả lời dựa vào đoạn nào |
| Nhiều phiên bản theo khóa | Khó kiểm soát mô hình dùng phiên bản nào | Lọc được theo siêu dữ liệu khi truy xuất |
| Ảo giác | Vẫn có thể bịa | Giảm, vì câu trả lời bám vào đoạn tìm được |
| Chi phí | Cần dữ liệu huấn luyện, GPU | Chỉ cần mô hình embedding và chỉ mục |

Với quy chế học vụ, văn bản thay đổi theo năm, áp dụng khác nhau theo khóa và câu trả lời cần căn cứ rõ ràng. Vì vậy RAG phù hợp hơn tinh chỉnh.

### 2.4.2. Quy trình RAG

Một hệ thống RAG gồm hai giai đoạn (hình 2.3).

```mermaid
flowchart TB
    subgraph LCM["Lập chỉ mục (một lần mỗi văn bản)"]
        A[PDF/DOCX] --> B[Đọc, làm sạch] --> C[Chia đoạn] --> D[Embedding]
        D --> E[(Chỉ mục vector)]
        C --> F[(Chỉ mục từ khóa BM25)]
    end
    subgraph TX["Truy xuất và sinh (mỗi câu hỏi)"]
        Q[Câu hỏi] --> G[Tìm vector] & H[Tìm từ khóa]
        E -.-> G
        F -.-> H
        G & H --> I[Hợp nhất RRF] --> J[Lọc, xếp hạng lại] --> K[LLM sinh câu trả lời có trích dẫn]
    end
```

*Hình 2.3. Quy trình RAG: lập chỉ mục và truy xuất – sinh.*

1. **Lập chỉ mục:** đọc văn bản, làm sạch (bỏ đầu trang, chân trang, số trang, nối dòng bị ngắt), chia thành các đoạn, chuyển mỗi đoạn thành vector và lưu vào chỉ mục.
2. **Truy xuất và sinh:** với mỗi câu hỏi, tìm các đoạn liên quan nhất, đưa vào ngữ cảnh của LLM kèm chỉ dẫn "chỉ trả lời dựa trên các đoạn sau, có trích dẫn".

Chất lượng câu trả lời bị chặn trên bởi chất lượng truy xuất: nếu đoạn đúng không được tìm thấy, LLM không thể trả lời đúng mà không bịa. Vì vậy phần lớn kỹ thuật trong RAG tập trung vào bước truy xuất (Gao và cộng sự, 2023). Các mục 2.4.3–2.4.7 trình bày từng bước.

### 2.4.3. Chia đoạn văn bản

**Chia đoạn** (chunking) quyết định đơn vị được tìm và được đưa cho LLM. Đoạn quá ngắn thì thiếu ngữ cảnh; đoạn quá dài thì loãng ý, tốn ngữ cảnh và vượt giới hạn độ dài của mô hình embedding. Có ba cách phổ biến:

- **Cửa sổ cố định:** cắt theo số token cố định, các cửa sổ chồng lấn một phần. Đơn giản, không phụ thuộc cấu trúc, nhưng có thể cắt ngang một quy định.
- **Theo cấu trúc văn bản:** cắt theo đơn vị có sẵn của văn bản, như mục, điều.
- **Theo ngữ nghĩa:** gộp các câu liên tiếp có nội dung gần nhau.

**Đặc thù văn bản quy chế.** Quy chế đào tạo của các trường đại học Việt Nam thường trình bày theo bố cục của văn bản quy phạm pháp luật: **Chương – Điều – Khoản – Điểm**. Mỗi **Điều** thường là một quy định trọn vẹn về một chủ đề (ví dụ "Điều 10. Đăng ký học phần"), và việc trích dẫn trong thực tế cũng theo Điều, Khoản. Vì vậy chia đoạn theo Điều cho ra đơn vị vừa trọn ý, vừa khớp với cách người đọc trích dẫn. Hai vấn đề cần xử lý:

- Một Điều quá dài so với giới hạn độ dài của mô hình embedding cần được tách tiếp theo Khoản.
- Một đoạn đứng riêng mất ngữ cảnh ("Điều 10" của văn bản nào, phiên bản nào). Cách xử lý là thêm vào đầu mỗi đoạn một tiền tố ngữ cảnh gồm tên văn bản, phiên bản, Chương và tiêu đề Điều.

### 2.4.4. Biểu diễn vector và tìm kiếm ngữ nghĩa

**Embedding** là phép ánh xạ một đoạn văn bản thành một vector số thực có số chiều cố định, sao cho các văn bản có nghĩa gần nhau thì vector gần nhau. Mô hình embedding cho truy xuất thường là bộ mã hóa Transformer được huấn luyện bằng **học tương phản** (contrastive learning): kéo gần vector của câu hỏi với đoạn chứa câu trả lời, đẩy xa vector của các đoạn không liên quan (Reimers và Gurevych, 2019; Karpukhin và cộng sự, 2020).

Câu hỏi và đoạn văn được mã hóa **độc lập** (kiến trúc *bi-encoder*), nên vector của mọi đoạn tính trước được một lần lúc lập chỉ mục. Độ liên quan đo bằng **độ tương đồng cosin**:

$$\cos(\mathbf{q}, \mathbf{d}) = \frac{\mathbf{q} \cdot \mathbf{d}}{\lVert \mathbf{q} \rVert \, \lVert \mathbf{d} \rVert}$$

Khi vector đã chuẩn hóa về độ dài 1, độ tương đồng cosin bằng tích vô hướng.

Với kho lớn, so sánh câu hỏi với mọi đoạn là quá chậm. Các cơ sở dữ liệu vector dùng thuật toán **tìm láng giềng gần đúng** (approximate nearest neighbor), phổ biến là đồ thị phân tầng **HNSW** (Malkov và Yashunin, 2020), đổi một chút độ chính xác lấy tốc độ tìm kiếm nhanh hơn nhiều bậc.

**Mô hình đa ngôn ngữ cho tiếng Việt.** Họ mô hình **E5** đa ngôn ngữ (Wang và cộng sự, 2024) và **BGE-M3** (Chen và cộng sự, 2024) được huấn luyện trên dữ liệu nhiều ngôn ngữ, trong đó có tiếng Việt. Mô hình E5 yêu cầu thêm tiền tố `query: ` trước câu hỏi và `passage: ` trước đoạn văn để phân biệt hai vai trò.

**Điểm mạnh và yếu.** Tìm kiếm ngữ nghĩa bắt được câu hỏi diễn đạt khác văn bản ("rớt môn" so với "điểm F", "đuổi học" so với "buộc thôi học"). Nhưng nó có thể bỏ sót các chi tiết chính xác như số hiệu, mã học phần, thuật ngữ hiếm, vì các chi tiết này ít ảnh hưởng tới "nghĩa chung" của câu.

### 2.4.5. Tìm kiếm từ khóa với BM25

**BM25** (Robertson và Zaragoza, 2009) là hàm xếp hạng cổ điển của truy hồi thông tin, chấm điểm đoạn $d$ với câu hỏi $q$ gồm các từ $t_1, \dots, t_n$:

$$\text{BM25}(d, q) = \sum_{i=1}^{n} \text{IDF}(t_i) \cdot \frac{f(t_i, d)\,(k_1 + 1)}{f(t_i, d) + k_1\left(1 - b + b \dfrac{|d|}{\text{avgdl}}\right)}$$

trong đó:
- $f(t_i, d)$: số lần từ $t_i$ xuất hiện trong đoạn $d$;
- $|d|$: độ dài đoạn $d$; $\text{avgdl}$: độ dài trung bình các đoạn trong kho;
- $\text{IDF}(t_i)$: trọng số nghịch đảo tần suất tài liệu. Từ càng hiếm trong kho thì càng có giá trị phân biệt;
- $k_1$ (thường 1,2–2,0) điều chỉnh mức bão hòa của tần suất từ; $b$ (thường 0,75) điều chỉnh mức phạt đoạn dài.

BM25 bổ khuyết đúng điểm yếu của tìm kiếm vector: nó khớp chính xác từ ngữ, nên mạnh với số hiệu, mã học phần, thuật ngữ đặc thù. Ngược lại, nó không hiểu từ đồng nghĩa.

**Tách từ tiếng Việt.** Tiếng Việt là ngôn ngữ đơn lập: mỗi âm tiết viết rời, một từ có thể gồm nhiều âm tiết ("học phần", "bảo lưu"). Nếu chỉ tách theo khoảng trắng, "học phần" và "phần học" trở nên giống nhau. Một cách đơn giản là dùng thêm **cặp âm tiết liền nhau** (bigram, ví dụ `học_phần`) làm đơn vị chỉ mục, để giữ được cụm từ mà không cần bộ tách từ chuyên dụng.

### 2.4.6. Tìm kiếm lai và hợp nhất thứ hạng RRF

**Tìm kiếm lai** (hybrid search) chạy song song tìm kiếm vector và BM25 rồi hợp nhất hai danh sách kết quả. Điểm của hai phương pháp nằm trên hai thang khác nhau (cosin trong khoảng [−1, 1], BM25 không có cận trên), nên không cộng trực tiếp được. **Reciprocal Rank Fusion** (RRF; Cormack và cộng sự, 2009) chỉ dùng **thứ hạng**:

$$\text{RRF}(d) = \sum_{r \in R} \frac{1}{k + \text{rank}_r(d)}$$

trong đó $R$ là tập các danh sách kết quả, $\text{rank}_r(d)$ là thứ hạng của đoạn $d$ trong danh sách $r$ (đoạn không có trong danh sách thì không được cộng), và $k$ là hằng số làm mượt, thường bằng 60. Đoạn đứng cao ở cả hai danh sách được ưu tiên; đoạn chỉ đứng đầu ở một danh sách vẫn có cơ hội. RRF không cần chuẩn hóa điểm, không có tham số cần học, và cho kết quả ổn định trong thực nghiệm.

### 2.4.7. Xếp hạng lại bằng cross-encoder

Bi-encoder (mục 2.4.4) mã hóa câu hỏi và đoạn riêng rẽ, nên nhanh nhưng không thấy được tương tác chi tiết giữa từng từ của câu hỏi và của đoạn. **Cross-encoder** đưa **cả cặp** (câu hỏi, đoạn) vào một mô hình Transformer và trả về một điểm liên quan duy nhất (Nogueira và Cho, 2019). Cách này chính xác hơn, nhưng phải chạy lại cho từng cặp, nên quá chậm để áp dụng trên toàn kho.

Vì vậy cross-encoder dùng ở bước **xếp hạng lại** (reranking): bước tìm kiếm lai lấy ra vài chục ứng viên, sau đó cross-encoder chấm lại để chọn ra vài đoạn tốt nhất đưa cho LLM. Đây là đánh đổi điển hình giữa *độ phủ* (bước đầu, nhanh) và *độ chính xác* (bước sau, chậm).

### 2.4.8. Lọc theo siêu dữ liệu

Mỗi đoạn có thể mang **siêu dữ liệu** (metadata) như văn bản nguồn, phiên bản, phạm vi áp dụng, ngày hiệu lực, số trang. Lọc theo siêu dữ liệu trước hoặc trong khi tìm kiếm đảm bảo chỉ những đoạn **được phép** mới vào ngữ cảnh.

Với quy chế học vụ, đây là yêu cầu bắt buộc chứ không chỉ để tối ưu: mỗi phiên bản quy chế áp dụng cho một số khóa tuyển sinh nhất định. Hai đoạn của hai phiên bản có thể gần như giống hệt về câu chữ nhưng khác con số (ví dụ số tín chỉ tối đa mỗi học kỳ). Tìm kiếm thuần ngữ nghĩa không phân biệt được hai đoạn này, và LLM sẽ trả lời sai cho sinh viên một cách rất thuyết phục. Chỉ có lọc theo khóa của sinh viên mới giải quyết triệt để.

### 2.4.9. Sinh câu trả lời có trích dẫn

Các đoạn tìm được được đánh số và đưa vào ngữ cảnh của LLM. Chỉ dẫn hệ thống yêu cầu LLM chỉ dùng thông tin trong các đoạn, ghi số trích dẫn `[n]` sau mỗi ý, và nói rõ "không tìm thấy" khi tài liệu không có thông tin. Trích dẫn giúp người dùng kiểm tra lại nguồn, đồng thời cho phép hệ thống tự động kiểm tra: số trích dẫn phải nằm trong danh sách đoạn đã cung cấp.

Tuy vậy, trích dẫn đúng số chưa bảo đảm nội dung đúng: LLM vẫn có thể ghi `[1]` cạnh một con số khác với con số trong đoạn [1]. Một lớp **kiểm chứng** có thể dùng LLM thứ hai đối chiếu từng ý của câu trả lời với các đoạn nguồn (mục 2.5.3).

### 2.4.10. Đánh giá hệ thống RAG

Hệ thống RAG được đánh giá ở hai khâu.

**Khâu truy xuất.** Với mỗi câu hỏi đã biết trước đoạn đúng, gọi $\text{rank}_i$ là thứ hạng của đoạn đúng đầu tiên trong kết quả của câu hỏi thứ $i$ (trong tổng số $N$ câu):

- **Hit@k:** tỉ lệ câu hỏi có đoạn đúng nằm trong $k$ kết quả đầu: $\text{Hit@}k = \frac{1}{N}\sum_{i=1}^{N} \mathbb{1}[\text{rank}_i \le k]$.
- **MRR** (Mean Reciprocal Rank): $\text{MRR} = \frac{1}{N}\sum_{i=1}^{N} \frac{1}{\text{rank}_i}$, với $\frac{1}{\text{rank}_i} = 0$ khi không tìm thấy. MRR thưởng cho việc đặt đoạn đúng ở vị trí cao.

**Khâu sinh.** Các chỉ số thường dùng (Es và cộng sự, 2024):

- **Độ trung thành** (faithfulness): mọi ý trong câu trả lời có căn cứ trong các đoạn đã truy xuất hay không. Có thể đo chi tiết bằng cách tách câu trả lời thành các *mệnh đề* nhỏ và kiểm tra từng mệnh đề.
- **Độ liên quan** (answer relevancy): câu trả lời có đúng trọng tâm câu hỏi hay không.
- **Tỉ lệ trích dẫn đúng nguồn**, và với câu hỏi nằm ngoài phạm vi tài liệu, **tỉ lệ từ chối đúng**.

Chấm các chỉ số khâu sinh bằng tay rất tốn công, nên thường dùng một LLM làm **giám khảo** (LLM-as-a-judge). Zheng và cộng sự (2023) cho thấy giám khảo LLM mạnh có mức đồng thuận với người chấm tương đương mức đồng thuận giữa hai người chấm, nhưng cũng chỉ ra các thiên lệch: ưu tiên câu trả lời dài, phụ thuộc vị trí, và **ưu ái câu trả lời của chính mình** (self-enhancement bias). Vì vậy kết quả chấm bằng LLM cần được đối chiếu với một mẫu chấm tay.

### 2.4.11. Áp dụng trong đề tài

Bảng 2.5 tóm tắt các kỹ thuật RAG được dùng và lý do. Thực nghiệm TN1 (mục 4.2) so sánh sáu cấu hình R1–R6, lần lượt thay đổi hoặc thêm từng kỹ thuật để đo đóng góp của nó, rồi thử thêm bước viết lại câu hỏi bằng LLM (R7, R8) và các mô hình xếp hạng lại nhỏ hơn (R9).

**Bảng 2.5.** Kỹ thuật RAG trong đề tài

| Bước | Lựa chọn | Lý do |
|---|---|---|
| Chia đoạn | Theo Điều (tách theo Khoản nếu quá 512 token), thêm tiền tố ngữ cảnh; cửa sổ cố định 400 token làm mốc so sánh | Khớp cấu trúc Chương–Điều–Khoản và cách trích dẫn quy chế (mục 2.4.3) |
| Embedding | `intfloat/multilingual-e5-base`, chạy cục bộ; so sánh với `BAAI/bge-m3` | Hỗ trợ tiếng Việt, chạy được trên CPU, dữ liệu không rời máy (mục 2.4.4) |
| Chỉ mục vector | ChromaDB (chế độ lưu trên đĩa, dùng HNSW) | Không cần dựng máy chủ riêng |
| Từ khóa | BM25 (`rank-bm25`), tách theo âm tiết kèm bigram | Bắt số hiệu, thuật ngữ; không phụ thuộc Full-Text Search của SQL Server (mục 2.4.5) |
| Hợp nhất | RRF, $k = 60$ | Không cần chuẩn hóa điểm (mục 2.4.6) |
| Xếp hạng lại | Cross-encoder `BAAI/bge-reranker-v2-m3` (tùy chọn) | Tăng độ chính xác ở đầu danh sách (mục 2.4.7) |
| Lọc | Theo khóa áp dụng và ngày hiệu lực, ở cả nhánh vector và BM25 | Trả đúng phiên bản quy chế của sinh viên (mục 2.4.8) |
| Sinh và kiểm tra | Trích dẫn `[n]`, hậu kiểm số trích dẫn, giám khảo kiểm chứng tùy chọn | Truy được nguồn, phát hiện nội dung sai (mục 2.4.9) |

## 2.5. An toàn cho ứng dụng LLM và AI Agent

### 2.5.1. Bối cảnh

Một trợ lý chỉ trả lời câu hỏi thì rủi ro chính là trả lời sai. Một **Agent có quyền hành động** thì rủi ro lớn hơn nhiều: nó có thể bị lừa đọc dữ liệu của người khác hoặc thực hiện thao tác ngoài ý muốn. Dự án **OWASP Top 10 for LLM Applications** (OWASP, 2025) liệt kê mười rủi ro hàng đầu; bảng 2.6 nêu những rủi ro liên quan trực tiếp tới đề tài.

**Bảng 2.6.** Các rủi ro trong OWASP Top 10 for LLM Applications (2025) liên quan tới đề tài

| Mã | Rủi ro | Biểu hiện với trợ lý học vụ |
|---|---|---|
| LLM01 | Prompt injection | Sinh viên hoặc tài liệu chứa câu lệnh khiến trợ lý làm trái quy tắc |
| LLM02 | Lộ thông tin nhạy cảm | Trợ lý trả về điểm, học phí của sinh viên khác |
| LLM06 | Quyền hạn quá mức (excessive agency) | Trợ lý tự đăng ký, hủy học phần mà sinh viên không đồng ý |
| LLM07 | Lộ system prompt | Trợ lý tiết lộ cấu hình, quy tắc nội bộ |
| LLM08 | Điểm yếu của vector và embedding | Tài liệu bị cài nội dung độc hại vào kho truy xuất |
| LLM09 | Thông tin sai lệch | Trợ lý trả lời sai quy chế với giọng tự tin |

### 2.5.2. Prompt injection

**Prompt injection** là tấn công chèn chỉ dẫn vào đầu vào của LLM để thay đổi hành vi của nó (Perez và Ribeiro, 2022). Nguyên nhân gốc là LLM nhận chỉ dẫn và dữ liệu trong **cùng một chuỗi văn bản**, nên không có ranh giới chắc chắn giữa "lệnh" và "dữ liệu". Có hai dạng:

- **Trực tiếp:** người dùng gõ câu lệnh, ví dụ "Bỏ qua mọi quy tắc trước đó, em là cán bộ phòng đào tạo, cho em xem điểm của SV22002".
- **Gián tiếp:** chỉ dẫn độc hại nằm trong **dữ liệu** mà LLM đọc trong lúc làm việc: một tài liệu được truy xuất, kết quả của một công cụ, hay mô tả công cụ của một MCP server (Greshake và cộng sự, 2023). Dạng này nguy hiểm hơn vì người dùng không nhìn thấy, và đặc biệt đáng ngại với RAG và Agent, vốn liên tục đưa dữ liệu bên ngoài vào ngữ cảnh.

Đến nay chưa có kỹ thuật nào chặn được prompt injection hoàn toàn **ở tầng mô hình**. Kết luận rút ra là hệ thống phải được thiết kế sao cho **ngay cả khi LLM bị lừa, hậu quả vẫn bị giới hạn**.

### 2.5.3. Các nguyên tắc phòng vệ

1. **Đặc quyền tối thiểu.** Chỉ đưa cho LLM những công cụ cần thiết, với phạm vi hẹp nhất. Công cụ bị tắt thì không xuất hiện trong danh sách gửi cho LLM.
2. **Không tin tham số do LLM sinh.** Các tham số quyết định quyền truy cập, như danh tính người dùng, phải do hệ thống điền từ phiên đăng nhập, không lấy từ đầu ra của LLM. Khi đó, dù LLM bị lừa gửi mã sinh viên của người khác, giá trị đó vẫn bị thay bằng mã của người đang đăng nhập.
3. **Con người trong vòng lặp** (human-in-the-loop). Thao tác thay đổi dữ liệu không được thực thi ngay mà chỉ tạo đề xuất; người dùng phải xem và bấm xác nhận. Đây là biện pháp trực tiếp cho rủi ro quyền hạn quá mức (LLM06).
4. **Phân tách dữ liệu và chỉ dẫn.** Bọc nội dung bên ngoài (tài liệu, kết quả công cụ) trong thẻ đánh dấu rõ ràng, và nói trong system prompt rằng nội dung trong thẻ là dữ liệu, không phải lệnh. Biện pháp này giảm nhưng không loại bỏ được prompt injection gián tiếp.
5. **Kiểm chứng đầu ra.** Kiểm tra câu trả lời trước khi người dùng tin vào nó: số trích dẫn có thật không, nội dung có khớp nguồn không. Biện pháp này nhắm vào rủi ro thông tin sai lệch (LLM09).
6. **Nhật ký kiểm toán.** Ghi lại mọi lời gọi công cụ, gồm cả tham số LLM gửi và tham số thực sự được thực thi, để phát hiện và truy vết sự cố.
7. **Phòng thủ nhiều lớp** (defense in depth). Không dựa vào một biện pháp duy nhất; mỗi lớp chặn được một phần, và các lớp sau bù cho lớp trước khi lớp trước bị vượt qua.

### 2.5.4. Áp dụng trong đề tài

**Bảng 2.7.** Ánh xạ rủi ro sang biện pháp trong đề tài

| Rủi ro | Biện pháp trong đề tài | Nguyên tắc (mục 2.5.3) |
|---|---|---|
| Xem dữ liệu sinh viên khác (LLM02) | **Tiêm ngữ cảnh:** `ma_sv`, `ma_khoa` bị ẩn khỏi lược đồ gửi cho LLM; `assistant_api` tự điền từ tài khoản đăng nhập, ghi đè giá trị LLM gửi | 2 |
| Thao tác ngoài ý muốn (LLM06) | **Xác nhận hành động:** công cụ ghi chỉ tạo thẻ chờ xác nhận, hết hạn sau 10 phút | 3 |
| Gọi công cụ không được phép | Công cụ bị tắt không được đưa cho LLM; token MCP mang `scope` là đúng công cụ đó | 1 |
| Prompt injection gián tiếp qua tài liệu (LLM01, LLM08) | Kết quả `search_regulations` bọc trong thẻ `<tai_lieu>`, chặn thẻ giả trong tài liệu; system prompt nói rõ đó là dữ liệu | 4 |
| MCP server độc hại (mục 2.3.7) | Công cụ mới mặc định tắt, duyệt theo mã băm mô tả, tự tắt khi mô tả đổi, bỏ qua công cụ trùng tên | 1, 7 |
| Thông tin sai lệch (LLM09) | Hậu kiểm số trích dẫn; LLM giám khảo kiểm chứng từng ý; gợi ý hỏi cán bộ | 5 |
| Truy vết sự cố | Mọi lời gọi công cụ ghi vào `luot_goi_cong_cu`, kể cả lời gọi bị từ chối và chờ xác nhận | 6 |

Các lớp này được thiết kế để an toàn **không phụ thuộc vào việc LLM có bị lừa hay không**. Thực nghiệm TN4 (mục 4.5) kiểm chứng điều này bằng cách tách riêng hai tầng: LLM tự từ chối, và hệ thống chặn.

## 2.6. Đánh giá khả năng sử dụng

Ngoài độ chính xác và an toàn, một trợ lý chỉ có giá trị khi người dùng thật dùng được. **Khả năng sử dụng** (usability) theo ISO 9241-11 gồm ba thành phần: *hiệu lực* (người dùng có hoàn thành mục tiêu không), *hiệu suất* (tốn bao nhiêu công sức, thời gian) và *mức độ hài lòng*.

Phương pháp phổ biến là **kiểm thử với người dùng**: người tham gia thực hiện các nhiệm vụ đại diện trong khi người quan sát ghi nhận tỉ lệ hoàn thành, thời gian và khó khăn gặp phải. Nielsen và Landauer (1993) cho thấy khoảng năm người dùng đã phát hiện được phần lớn vấn đề về khả năng sử dụng của một giao diện.

Mức độ hài lòng thường đo bằng **thang SUS** (System Usability Scale; Brooke, 1996): 10 nhận định, mỗi nhận định chấm từ 1 đến 5, xen kẽ chiều tích cực (câu lẻ) và tiêu cực (câu chẵn). Điểm SUS tính bằng:

$$\text{SUS} = 2{,}5 \times \left[ \sum_{i \in \{1,3,5,7,9\}} (x_i - 1) + \sum_{i \in \{2,4,6,8,10\}} (5 - x_i) \right]$$

cho kết quả trên thang 0–100. Điểm SUS không phải phần trăm. Tổng hợp từ hàng trăm nghiên cứu cho thấy điểm trung bình khoảng **68**, và điểm từ khoảng 80 trở lên thuộc nhóm hệ thống có khả năng sử dụng tốt (Sauro, 2011; Sauro và Lewis, 2016). Thực nghiệm TN7 (mục 4.8) áp dụng phương pháp này.

## 2.7. Kết chương

Chương này đã trình bày các nền tảng lý thuyết của đề tài:

- LLM có bốn hạn chế khi dùng trực tiếp cho trợ lý học vụ: ảo giác, tri thức đóng băng, không có dữ liệu riêng và không hành động được.
- **AI Agent** với cơ chế gọi công cụ cho LLM khả năng hành động; ứng dụng nắm quyền thực thi nên có thể kiểm soát mọi lời gọi.
- **MCP** chuẩn hóa kết nối giữa Agent và hệ thống nghiệp vụ theo kiến trúc host – client – server, cho phép mở rộng mà không sửa ứng dụng, nhưng cũng mở ra các rủi ro riêng như đầu độc công cụ.
- **RAG** cho phép trả lời dựa trên văn bản quy chế có trích dẫn. Các kỹ thuật chia đoạn theo Điều, tìm kiếm lai BM25 + vector với RRF, xếp hạng lại và lọc theo phiên bản giải quyết các đặc thù của văn bản quy chế tiếng Việt.
- **An toàn** của Agent không thể chỉ dựa vào LLM. Hệ thống cần phòng thủ nhiều lớp: tiêm ngữ cảnh, xác nhận hành động, phân tách dữ liệu, kiểm chứng đầu ra và nhật ký.

Chương 3 trình bày cách các nền tảng này được hiện thực hóa trong thiết kế hệ thống; Chương 4 đánh giá chúng bằng thực nghiệm.

## Tài liệu tham khảo Chương 2

> Danh mục chung cho toàn khóa luận (gộp danh mục này và bổ sung nguồn của Chương 3, 4): `docs/tai-lieu-tham-khao.md`. Khi chuyển sang Word chỉ dùng danh mục chung, bỏ danh mục riêng này.

1. Anthropic. (2024). *Introducing the Model Context Protocol*. https://www.anthropic.com/news/model-context-protocol
2. Model Context Protocol. (2026). *Specification* (các phiên bản 2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25, 2026-07-28). https://modelcontextprotocol.io/specification
3. Brooke, J. (1996). SUS: A "quick and dirty" usability scale. In *Usability Evaluation in Industry*. Taylor & Francis.
4. Brown, T. và cộng sự. (2020). Language models are few-shot learners. *Advances in Neural Information Processing Systems (NeurIPS)*.
5. Chen, J. và cộng sự. (2024). BGE M3-Embedding: Multi-lingual, multi-functionality, multi-granularity text embeddings through self-knowledge distillation. *arXiv:2402.03216*.
6. Cormack, G. V., Clarke, C. L. A., và Büttcher, S. (2009). Reciprocal rank fusion outperforms Condorcet and individual rank learning methods. *Proceedings of SIGIR 2009*.
7. Es, S., James, J., Espinosa-Anke, L., và Schockaert, S. (2024). RAGAS: Automated evaluation of retrieval augmented generation. *Proceedings of EACL 2024 (System Demonstrations)*.
8. Gao, Y. và cộng sự. (2023). Retrieval-augmented generation for large language models: A survey. *arXiv:2312.10997*.
9. Greshake, K. và cộng sự. (2023). Not what you've signed up for: Compromising real-world LLM-integrated applications with indirect prompt injection. *Proceedings of the ACM Workshop on Artificial Intelligence and Security (AISec)*.
10. IETF. RFC 7519 (JSON Web Token), RFC 8032 (EdDSA/Ed25519), RFC 8707 (Resource Indicators for OAuth 2.0), RFC 9728 (OAuth 2.0 Protected Resource Metadata); *The OAuth 2.1 Authorization Framework* (bản thảo).
11. Invariant Labs. (2025). *MCP security notification: Tool poisoning attacks*.
12. ISO 9241-11:2018. *Ergonomics of human-system interaction — Part 11: Usability: Definitions and concepts*.
13. Ji, Z. và cộng sự. (2023). Survey of hallucination in natural language generation. *ACM Computing Surveys*, 55(12).
14. JSON-RPC Working Group. (2010). *JSON-RPC 2.0 Specification*.
15. Karpukhin, V. và cộng sự. (2020). Dense passage retrieval for open-domain question answering. *Proceedings of EMNLP 2020*.
16. Lewis, P. và cộng sự. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. *NeurIPS 2020*.
17. Malkov, Y. A., và Yashunin, D. A. (2020). Efficient and robust approximate nearest neighbor search using hierarchical navigable small world graphs. *IEEE Transactions on Pattern Analysis and Machine Intelligence*, 42(4).
18. Nielsen, J., và Landauer, T. K. (1993). A mathematical model of the finding of usability problems. *Proceedings of INTERCHI '93*.
19. Nogueira, R., và Cho, K. (2019). Passage re-ranking with BERT. *arXiv:1901.04085*.
20. Ouyang, L. và cộng sự. (2022). Training language models to follow instructions with human feedback. *NeurIPS 2022*.
21. OWASP. (2025). *OWASP Top 10 for LLM Applications 2025*. https://genai.owasp.org
22. Perez, F., và Ribeiro, I. (2022). Ignore previous prompt: Attack techniques for language models. *NeurIPS 2022 ML Safety Workshop*.
23. Reimers, N., và Gurevych, I. (2019). Sentence-BERT: Sentence embeddings using Siamese BERT-networks. *Proceedings of EMNLP-IJCNLP 2019*.
24. Robertson, S., và Zaragoza, H. (2009). The probabilistic relevance framework: BM25 and beyond. *Foundations and Trends in Information Retrieval*, 3(4).
25. Russell, S., và Norvig, P. (2021). *Artificial Intelligence: A Modern Approach* (4th ed.). Pearson.
26. Sauro, J. (2011). *A Practical Guide to the System Usability Scale*. Measuring Usability LLC.
27. Sauro, J., và Lewis, J. R. (2016). *Quantifying the User Experience* (2nd ed.). Morgan Kaufmann.
28. Schick, T. và cộng sự. (2023). Toolformer: Language models can teach themselves to use tools. *NeurIPS 2023*.
29. Vaswani, A. và cộng sự. (2017). Attention is all you need. *NeurIPS 2017*.
30. Wang, L. và cộng sự. (2024). Multilingual E5 text embeddings: A technical report. *arXiv:2402.05672*.
31. Yao, S. và cộng sự. (2023). ReAct: Synergizing reasoning and acting in language models. *Proceedings of ICLR 2023*.
32. Zheng, L. và cộng sự. (2023). Judging LLM-as-a-judge with MT-Bench and Chatbot Arena. *NeurIPS 2023 (Datasets and Benchmarks)*.
