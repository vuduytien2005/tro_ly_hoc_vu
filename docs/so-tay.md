# SỔ TAY CÀI ĐẶT VÀ SỬ DỤNG

Tài liệu này hướng dẫn cài hệ thống trợ lý học vụ trên một máy Windows mới, chạy hệ thống, và dùng giao diện của sinh viên và quản trị viên. Mọi dữ liệu sinh viên trong hệ thống là dữ liệu giả lập.

## 1. Cài đặt

### 1.1. Phần mềm cần có

**Bảng 1.** Phần mềm cần cài trước

| Phần mềm | Phiên bản | Ghi chú |
|---|---|---|
| Python | 3.11 trở lên | Khi cài, chọn "Add python.exe to PATH" |
| Node.js | 20 trở lên | Dùng cho giao diện web |
| SQL Server | Express trở lên | Kèm SSMS và `sqlcmd` |
| ODBC Driver | 18 for SQL Server | Tải từ trang Microsoft |
| Git | Bản mới | Để tải mã nguồn |

Máy cần kết nối Internet: lần đầu để tải thư viện và mô hình embedding (khoảng 1,1 GB), khi dùng để gọi mô hình ngôn ngữ.

### 1.2. Các bước cài

**Bước 1.** Mở PowerShell, tải mã nguồn và vào thư mục `backend`:

```powershell
git clone https://github.com/vuduytien2005/tro_ly_hoc_vu.git tro-ly-hoc-vu
cd tro-ly-hoc-vu\backend
```

**Bước 2.** Chạy script cài đặt. Thay tên máy chủ bằng đúng ô "Server name" khi đăng nhập SSMS:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1 -DbServer "localhost\SQLEXPRESS01" -VanBanMau
```

Script kiểm tra phần mềm, tạo tệp `.env` với khóa bí mật ngẫu nhiên, tạo hai cơ sở dữ liệu, cài thư viện, tạo tài khoản mẫu và nạp bộ quy chế giả lập. Chạy lại script là an toàn: bước nào đã xong thì được bỏ qua.

**Bước 3.** Tạo khóa API miễn phí tại https://aistudio.google.com/apikey, rồi sửa ba dòng sau trong tệp `.env` ở thư mục gốc:

```
LLM_MODEL=gemini/gemini-3.5-flash-lite
GEMINI_API_KEY=<khóa của bạn>
LLM_RATE_LIMIT_WAIT_SECONDS=90
```

Không gửi tệp `.env` cho người khác và không đưa lên Git, vì tệp này chứa khóa bí mật.

### 1.3. Chạy và dừng hệ thống

```powershell
cd tro-ly-hoc-vu\backend
.\scripts\run_all.ps1 -Watch     # chạy tất cả, dịch vụ nào tắt thì tự chạy lại
.\scripts\run_all.ps1 -Watch -DongGoi   # như trên, web bản đóng gói mở nhanh hơn (nên dùng khi demo)
.\scripts\run_all.ps1 -Stop      # dừng tất cả
```

Khi các dịch vụ sẵn sàng, trình duyệt tự mở `http://localhost:5173`. Mỗi cửa sổ PowerShell vừa mở là một dịch vụ, nên không đóng các cửa sổ này khi đang dùng.

**Bảng 2.** Tài khoản mẫu

| Vai trò | Tài khoản | Mật khẩu |
|---|---|---|
| Sinh viên khóa K22 | `sv22001@truong.example` | `Sv@123456` |
| Sinh viên khóa K21 | `sv21001@truong.example` | `Sv@123456` |
| Quản trị viên | `admin@truong.example` | `Admin@123456` |

Các mật khẩu này được ghi công khai, chỉ dùng cho máy thử nghiệm. Nếu cho người khác truy cập, hãy đổi mật khẩu bằng nút hình chìa khóa ở góc dưới bên trái.

## 2. Hướng dẫn cho sinh viên

### 2.1. Hỏi quy chế

Đăng nhập, gõ câu hỏi vào ô ở cuối trang và nhấn Enter, ví dụ "Em bị F môn Cơ sở dữ liệu thì có phải học lại không?". Trợ lý trả lời theo quy chế áp dụng cho khóa của người hỏi. Các số nhỏ trong câu trả lời là nguồn trích dẫn: bấm vào số để xem đoạn văn bản gốc.

![Hình 1. Câu trả lời có trích dẫn và khung nguồn](xuat_ban/anh_demo/1-nguon.png)

Cột "Bên trong Agent" ở bên phải chỉ có khi bật chế độ trình bày, dùng để minh họa cách hệ thống hoạt động. Câu trả lời do AI tạo, nên với việc quan trọng hãy đọc lại văn bản gốc hoặc hỏi phòng ban phụ trách.

### 2.2. Làm thủ tục

Nói yêu cầu bằng câu bình thường, ví dụ "Đăng ký giúp em lớp học lại Cơ sở dữ liệu vào thứ 2". Trợ lý không tự thực hiện mà hiện thẻ **Đề xuất thực hiện**.

![Hình 2. Thẻ đề xuất chờ sinh viên xác nhận](xuat_ban/anh_demo/2-the.png)

1. Đọc kỹ nội dung trên thẻ: tên lớp, lịch học, phòng.
2. Bấm **Xác nhận** để thực hiện, hoặc **Hủy** nếu không đúng ý.
3. Thẻ hết hạn sau 10 phút. Nếu quá hạn, hãy yêu cầu lại.

Nếu thẻ có khung vàng "Trợ lý tự đề xuất thao tác này", nghĩa là hệ thống nhận thấy bạn chưa yêu cầu làm việc đó. Chỉ xác nhận khi bạn thực sự muốn.

**Bảng 3.** Một số việc trợ lý làm được

| Nhu cầu | Câu mẫu |
|---|---|
| Xem điểm, lịch thi, học phí | "Lịch thi của em khi nào?" |
| Kiểm tra điều kiện tốt nghiệp | "Em còn thiếu gì để tốt nghiệp?" |
| Đăng ký, hủy học phần | "Đăng ký giúp em lớp IT004.02" |
| Lập kế hoạch học kỳ | "Lập kế hoạch học kỳ tới rồi đăng ký cả gói giúp em" |
| Xin giấy xác nhận sinh viên | "Em muốn xin giấy xác nhận sinh viên để vay vốn" |
| Nộp đơn bảo lưu, phúc khảo | "Em muốn phúc khảo môn Cơ sở dữ liệu" |
| Hỏi cán bộ | "Gửi câu hỏi này cho cán bộ giúp em" |

Trợ lý chỉ xem và thao tác trên dữ liệu của chính người đang đăng nhập. Yêu cầu xem điểm của người khác sẽ bị từ chối.

### 2.3. Theo dõi đơn và lịch học

Mục **Thủ tục của em** liệt kê các đơn đã nộp, trạng thái xử lý và câu trả lời của cán bộ. Mục **Học tập của em** hiển thị thông tin học tập và lịch học.

## 3. Hướng dẫn cho quản trị viên

### 3.1. Nạp văn bản quy chế

Vào **Tài liệu**, bấm **Tải văn bản lên**, chọn tệp PDF hoặc DOCX, điền phiên bản, ngày hiệu lực và khóa áp dụng, rồi bấm **Tải lên & lập chỉ mục**. Khi lập chỉ mục xong, trợ lý dùng được văn bản ngay.

Khóa áp dụng quyết định sinh viên nào thấy văn bản này, nên cần điền đúng. Với PDF ảnh quét, hệ thống tự nhận dạng chữ; hãy xem lại các đoạn, nhất là các con số, vì nhận dạng có thể sai.

### 3.2. Kiểm tra kết quả tìm kiếm

Trang **Thử truy xuất** cho nhập một câu hỏi và xem các đoạn tìm được kèm cách tính điểm. Nút **So sánh 3 cách** đặt cạnh nhau kết quả tìm theo vector, theo từ khóa và kết hợp. Dùng trang này khi trợ lý trả lời sai để biết lỗi ở khâu tìm kiếm hay khâu trả lời.

### 3.3. Quản lý công cụ và thêm MCP server

Trang **MCP & quyền** cho bật, tắt từng công cụ và đặt công cụ nào phải chờ sinh viên xác nhận. Thay đổi có hiệu lực từ câu hỏi tiếp theo. Để thêm một server:

1. Bấm **Thêm MCP server**, điền tên, mô tả và địa chỉ, ví dụ `http://127.0.0.1:9105/mcp`.
2. Bấm **Kiểm tra kết nối** và đọc mô tả của từng công cụ. Mô tả này được gửi cho mô hình AI, nên không lưu nếu thấy nội dung lạ.
3. Bấm **Lưu**. Công cụ mới ở trạng thái tắt; bật công cụ nào nghĩa là đã duyệt công cụ đó.

![Hình 3. Xem trước công cụ khi thêm MCP server](xuat_ban/anh_demo/5-kiem-tra.png)

Nếu server đổi mô tả công cụ sau khi đã duyệt, công cụ tự tắt và chờ duyệt lại.

### 3.4. Xử lý đơn và bổ sung tri thức

Trang **Đơn từ** liệt kê đơn của sinh viên theo trạng thái. Với đơn hỏi đáp, cán bộ trả lời rồi có thể bấm **Đưa vào kho hỏi đáp** để lần sau trợ lý tự trả lời câu tương tự.

Trang **Tri thức** gồm hai phần: **Lỗ hổng tri thức** là những câu trợ lý chưa trả lời được, **Kho hỏi đáp** là các câu trả lời đã được cán bộ xác nhận. Nội dung trong kho hiện cho mọi sinh viên, nên không ghi họ tên, mã sinh viên hay thông tin riêng của ai.

### 3.5. Xem nhật ký

Trang **Nhật ký** lưu mọi lần trợ lý gọi công cụ, kể cả lần bị từ chối. Bấm vào một dòng để xem tham số do mô hình AI gửi và tham số hệ thống thực thi. Dòng tô vàng là giá trị do hệ thống tự điền.

![Hình 4. Chi tiết một lượt gọi công cụ trong nhật ký](xuat_ban/anh_demo/6-chi-tiet.png)

## 4. Xử lý sự cố

**Bảng 4.** Sự cố thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Báo `Login timeout` hoặc `Cannot open server` | Kiểm tra `DB_SERVER` trong `.env` và dịch vụ SQL Server trong Services |
| Banner đỏ "Trợ lý chưa sẵn sàng" | Chưa có khóa API trong `.env`; điền khóa rồi chạy lại `run_all.ps1` |
| Banner đỏ "Mất kết nối máy chủ trợ lý" | Dịch vụ đã tắt; chạy lại `run_all.ps1 -Watch` |
| Banner vàng "Một số chức năng đang gián đoạn" | Một MCP server bị tắt; chạy lại `run_all.ps1` |
| Trợ lý báo hết lượt hoặc quá tải | Đã dùng hết hạn mức miễn phí; chờ hạn mức được cấp lại hoặc đổi mô hình trong `.env` |
| Hỏi quy chế mà không tìm thấy | Kiểm tra trang **Tài liệu** đã có văn bản áp dụng cho khóa đó chưa |
| Muốn đưa dữ liệu mẫu về ban đầu | Chạy `reset_demo.ps1`. Lệnh này xóa hội thoại và nhật ký (trừ hội thoại tên "[Diễn tập]…"), giữ văn bản và kho hỏi đáp |
| Cổng 8000 hoặc 9101 đang bị chiếm | Chạy `run_all.ps1 -Stop` rồi chạy lại |
