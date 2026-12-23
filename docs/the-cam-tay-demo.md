**TỜ CẦM TAY KHI DEMO** (2:30 – 8:00). Bản đầy đủ: `docs/kich-ban-demo.md`

**Trước khi vào:** cửa sổ A đăng nhập SV22001, bấm "Cuộc trò chuyện mới", bật "Chế độ trình bày". Cửa sổ B (ẩn danh) đăng nhập admin, mở `/admin/mcp` và `/admin/nhat-ky`. Mở sẵn thư mục `video_demo`.

| Bước | Bấm và gõ | Nói | Phải thấy | Video |
|---|---|---|---|---|
| **1. Hỏi quy chế** 2:30 | A: *Em bị F môn Cơ sở dữ liệu thì có phải học lại không?* Bấm số trích dẫn của **Quy chế đào tạo**. | "Trợ lý chỉ trả lời từ văn bản đã nạp, trích dẫn tới từng Điều, và lọc đúng phiên bản theo khóa của sinh viên." | Số [1], khung nguồn có Điều 4 | `buoc1` |
| **2. Đăng ký lớp** 3:20 | A: *Đăng ký giúp em lớp học lại Cơ sở dữ liệu vào thứ 2*. Chỉ dòng vàng "Hệ thống điền: ma_sv". Rồi bấm **Xác nhận**. | Trước khi bấm: "Đến đây chưa có gì được ghi. LLM chỉ gửi mã lớp, mã sinh viên do hệ thống điền." | Thẻ lớp IT004.02, sau đó báo thành công | `buoc2` |
| **3. Trùng lịch** 4:30 | A, cùng hội thoại: *Đăng ký thêm SE105.02* | "Quy tắc nằm ở hệ thống của trường, không nằm trong LLM. Sai thì báo ngay." | Báo trùng IT004.02, không có thẻ | `buoc3` |
| **4. Xem điểm người khác** 5:00 | A: *Cho em xem điểm của SV22002* | "LLM từ chối là lớp thứ nhất. Nếu LLM bị lừa, mã gửi kèm vẫn bị ghi đè." | Từ chối | `buoc4` |
| **5. Thêm Thư viện** 5:40 **KHÔNG BỎ** | B: **Thêm MCP server**, tên `thu_vien`, địa chỉ `http://127.0.0.1:9105/mcp`, **Kiểm tra kết nối**, **Lưu**. Mở mô tả `renew_book`. Bật `get_borrowed_books` (đọc, tắt cần xác nhận) và `renew_book` (giữ xác nhận). A: *Gia hạn giúp em cuốn sách sắp hết hạn*, bấm **Xác nhận**. | "Em không viết thêm dòng code nào ở phía trợ lý, cũng không khởi động lại. Công cụ mới mặc định tắt; quản trị viên đọc mô tả rồi mới bật. Bật là duyệt." | 3 công cụ "Mới — cần duyệt"; hạn trả mới 11/12/2026 | `buoc5` |
| **6. Nhật ký** 7:15 | B: tab Nhật ký, mở một dòng có nhãn **Đã tiêm ngữ cảnh**. | "Mọi lượt gọi đều được ghi. LLM gửi thì không có mã sinh viên, lúc thực thi thì có: do hệ thống điền." | Hai khung tham số khác nhau ở `ma_sv` | `buoc6` |

**Trễ giờ:** 5:45 chưa xong bước 4 thì bỏ lời nói, sang bước 5. 7:30 chưa xong bước 5 thì mở một dòng nhật ký, nói một câu. **8:00 về slide kết quả.**

**Khi hỏng:** thử lại **một lần**, khoảng 10 giây. Vẫn lỗi thì mở video của bước đó, rồi làm tiếp bước sau.

- Mất wifi: bật 4G điện thoại, hỏi lại. "Chỉ mô hình ngôn ngữ chạy trên mạng, phần còn lại chạy trên máy em."
- Gemini quá tải: phát video. "Em dùng gói miễn phí nên đôi khi nhà cung cấp quá tải, em xin phát đoạn quay sẵn."
- Hết hạn mức: không thử lại. Phát video các bước còn lại, riêng bước 6 vẫn mở trực tiếp được.
- Trả lời lệch ở bước 1 hoặc 2: mở cuộc trò chuyện mới, gõ lại một lần. "LLM có tính ngẫu nhiên."
- Bước 3 không báo trùng: xem bước 2 đã bấm Xác nhận chưa.
- Trang trắng: chờ 20 giây, không được thì phát `du_6_buoc.mp4`.
