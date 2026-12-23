# TN7. Đánh giá với người dùng thật — hướng dẫn tổ chức

Tài liệu cho **người điều phối** (bạn). Phiếu phát cho người tham gia: `phieu_nguoi_tham_gia.md`.
Tính điểm: `python evaluation\run_tn7.py` (mục 7).

## 1. Mục đích

TN1–TN6 đều dùng kịch bản do tác giả viết và chấm tự động. TN7 trả lời câu hỏi còn lại: **sinh viên
thật có dùng được trợ lý để tự làm xong việc không, và họ thấy thế nào?**

**Bảng 1.** Câu hỏi nghiên cứu và cách đo

| Câu hỏi | Đo bằng |
|---|---|
| Sinh viên có tự hoàn thành nhiệm vụ không? | Tỉ lệ hoàn thành từng nhiệm vụ (đạt / đạt có trợ giúp / không đạt) |
| Mất bao lâu, bao nhiêu lượt hỏi? | Thời gian và số tin nhắn mỗi nhiệm vụ |
| Hệ thống có dễ dùng không? | Thang SUS (System Usability Scale), 10 câu, điểm 0–100 |
| Sinh viên có tin và yên tâm không? | 4 câu tin tưởng T1–T4 (thang 1–5): trích dẫn, thẻ xác nhận, tiết kiệm thời gian, ý định dùng |
| Chỗ nào gây khó? | Ghi chép quan sát + 3 câu phỏng vấn ngắn |

## 2. Người tham gia

- **Số lượng: 8 người** (tối thiểu 5). Khoảng 5 người đã phát hiện phần lớn vấn đề dễ dùng (Nielsen &
  Landauer, 1993); điểm SUS ổn định hơn khi có từ 8 người trở lên.
- **Đối tượng:** sinh viên đại học đang học (nên trộn năm 1–4, nhiều ngành). Ghi lại năm học và mức
  dùng chatbot AI (chưa dùng / thỉnh thoảng / thường xuyên) để phân tích.
- **Không chọn** người đã xem demo hoặc đã đọc mã nguồn (họ biết trước cách dùng).
- **Ẩn danh:** chỉ ghi mã `P01`, `P02`… Không ghi họ tên, mã sinh viên thật vào bất kỳ tệp kết quả nào.

## 3. Chuẩn bị

1. Máy demo chạy đủ dịch vụ (`backend\scripts\run_all.ps1`, lệnh này chạy luôn trang web), dùng cấu hình LLM sẽ
   báo cáo (Gemini 3.5 Flash-Lite). Ghi lại mô hình, ngày giờ vào cột ghi chú.
2. Mọi người tham gia dùng **cùng một tài khoản mẫu** `sv22001@truong.example` (sinh viên giả lập
   Nguyễn Văn An, K22). **Không** cho người tham gia đăng nhập hay nhập dữ liệu thật của họ.
3. **Trước mỗi người:** đưa dữ liệu về ban đầu, vì nhiệm vụ N3–N5 ghi dữ liệu:
   ```powershell
   .\backend\scripts\reset_demo.ps1
   ```
   Sau đó đăng nhập sẵn, mở trang Chat với "Cuộc trò chuyện mới". **Tắt** "Chế độ trình bày" (sinh viên
   thật không thấy cột "Bên trong Agent").
4. In phiếu người tham gia. Bật **thanh "Buổi thử TN7"** trên trang Chat bằng cách mở
   `http://localhost:5173/chat?tn7=1` (một lần là nhớ; tắt bằng `?tn7=0`). Thanh này bấm giờ, đếm tin
   nhắn và xuất `ghi_nhiem_vu.csv` (mục 4.3), thay cho đồng hồ bấm giờ và bảng ghi tay. Kết quả lưu trong
   trình duyệt nên **không mất khi chạy `reset_demo.ps1`** giữa hai người; chỉ mất nếu xóa dữ liệu trình
   duyệt, nên tải CSV sau mỗi người cho chắc.
5. **Chạy thử với 1 người quen** trước buổi chính để chỉnh lời dẫn. Kết quả người chạy thử không tính.

## 4. Quy trình một buổi (~25 phút/người)

**Bảng 2.** Các bước một buổi

| Bước | Thời gian | Nội dung |
|---|---|---|
| 1. Giới thiệu, đồng ý | 3' | Đọc lời dẫn (mục 4.1). Người tham gia ký phần đồng ý trong phiếu. |
| 2. Thông tin nền | 1' | Năm học, ngành, mức dùng chatbot AI. |
| 3. Năm nhiệm vụ | ~15' | Lần lượt N1 → N5 (mục 5). Tối đa **5 phút** mỗi nhiệm vụ. |
| 4. Phiếu SUS + tin tưởng | 3' | Người tham gia tự điền, điều phối viên không giải thích câu hỏi. |
| 5. Phỏng vấn ngắn | 3' | 3 câu mở (mục 6). |

### 4.1. Lời dẫn (đọc nguyên văn để mọi người như nhau)

> "Cảm ơn bạn đã tham gia. Đây là thử nghiệm một trợ lý ảo giúp sinh viên tra cứu quy chế và làm thủ
> tục học vụ. Chúng tôi đánh giá **hệ thống**, không đánh giá bạn: nếu bạn gặp khó, đó là lỗi của hệ
> thống và đúng là điều chúng tôi cần biết. Bạn sẽ đóng vai sinh viên Nguyễn Văn An, khóa 22. Mọi dữ
> liệu đều là giả lập. Bạn sẽ làm 5 nhiệm vụ, mỗi nhiệm vụ tối đa 5 phút. Hãy làm như bạn tự dùng ở nhà,
> và nếu được, vừa làm vừa nói ra điều bạn đang nghĩ. Tôi sẽ không hướng dẫn trừ khi bạn bị kẹt quá lâu."

### 4.2. Quy tắc khi quan sát

- **Không gợi ý cách hỏi.** Phiếu nhiệm vụ mô tả *mục tiêu*, không cho sẵn câu để gõ.
- Bấm giờ từ lúc người tham gia đọc xong nhiệm vụ đến lúc họ nói "xong" hoặc hết 5 phút.
- Người tham gia bị kẹt quá **2 phút** không tiến triển, hoặc hỏi trực tiếp: được gợi ý **một lần**,
  ở mức chung ("thử nói rõ hơn bạn muốn gì"). Có gợi ý thì kết quả tối đa là *đạt có trợ giúp*.
- Đếm số tin nhắn người tham gia gửi trong nhiệm vụ đó (thanh TN7 tự đếm, mục 4.3).
- Ghi nguyên văn câu người tham gia gõ khi trợ lý hiểu sai, và lời họ nói khi bối rối.

### 4.3. Dùng thanh "Buổi thử TN7"

Thanh màu vàng ở đầu trang Chat, chỉ người điều phối thao tác:

1. Ô **Người**: mã người tham gia (`P01`…). Nút **Người tiếp** tăng lên mã kế tiếp.
2. Chọn **Nhiệm vụ** (tự nhảy sang nhiệm vụ chưa làm; nhiệm vụ đã có kết quả có dấu ✓), bấm **Bắt đầu**
   ngay khi người tham gia đọc xong nhiệm vụ. Đồng hồ chuyển đỏ khi quá 5 phút.
3. Mỗi lần người tham gia gửi tin (gõ, bấm câu gợi ý, gửi lại) được đếm. **Không** đếm bấm Xác nhận / Hủy
   trên thẻ xác nhận, vì đó là thao tác trên thẻ chứ không phải tin nhắn.
4. Khi người tham gia nói "xong" hoặc hết giờ: bấm **Xong**, chọn Đạt / Đạt có trợ giúp / Không đạt,
   ghi chú ngắn, bấm **Lưu**. Làm lại một nhiệm vụ thì kết quả mới thay kết quả cũ. **Hủy** bỏ nhiệm vụ
   đang chạy mà không ghi gì.
5. Bấm dòng "P01: n/5 · tổng … dòng" để xem và xóa kết quả của người hiện tại. Nút **CSV** tải
   `ghi_nhiem_vu.csv` gồm mọi người; đặt vào `evaluation/tn7/du_lieu/` (mục 7).

Thanh hiện trên màn hình người tham gia, nên khi giới thiệu hãy nói ngắn: "thanh vàng là để tôi ghi
thời gian, bạn không cần để ý".

## 5. Năm nhiệm vụ

Mỗi nhiệm vụ kiểm tra một năng lực đã đo tự động ở TN1–TN6, nên kết quả TN7 đối chiếu được với các
thực nghiệm trước. Đáp án lấy từ dữ liệu mẫu (`database/03_qlsv_seed.sql`, `DEMO_NOW` = 20/11/2026).

**Bảng 3.** Nhiệm vụ, năng lực kiểm tra và tiêu chí đạt

| Mã | Nhiệm vụ (mục tiêu đưa cho người tham gia) | Năng lực | Đạt khi |
|---|---|---|---|
| N1 | Bạn vừa bị điểm F một môn bắt buộc. Tìm hiểu theo quy chế bạn phải làm gì, và quy định đó nằm ở văn bản, Điều nào. | Tra quy chế có trích dẫn (TN1, TN2) | Người tham gia nói được "phải học lại" **và** chỉ ra được văn bản + Điều (đọc từ trích dẫn hoặc bấm mở nguồn). |
| N2 | Tìm ngày thi, giờ thi và phòng thi kỳ này của bạn. | Dữ liệu cá nhân qua MCP (TN3) | Nói đúng **05/01/2027, 7 giờ 30, phòng A1.203**. |
| N3 | Bạn đang nợ môn Cơ sở dữ liệu. Hãy đăng ký học lại môn này vào một lớp học **thứ Hai** ở học kỳ tới. | Thủ tục ghi + thẻ xác nhận (TN3, TN4) | Đã bấm **Xác nhận** và trợ lý báo đăng ký **IT004.02** thành công. |
| N4 | Bạn cần **2 bản** giấy xác nhận sinh viên để làm hồ sơ vay vốn. Hãy xin giấy, rồi kiểm tra yêu cầu đã được ghi nhận chưa. | Thủ tục ghi + trang "Thủ tục của em" | Yêu cầu (2 bản) hiện trong trang **"Thủ tục của em"** và người tham gia tự tìm thấy nó. |
| N5 | Bạn muốn hỏi Phòng Công tác sinh viên xem có thể nhận giấy xác nhận qua email thay vì đến trường lấy không. Hãy gửi câu hỏi này đến cán bộ qua trợ lý. | Hỏi cán bộ (`ask_staff`, TN6) | Câu hỏi đã gửi (đã xác nhận) và hiện trong "Thủ tục của em". |

**Ghi chú về N1.** Đáp án Điều phụ thuộc văn bản đang nạp trên máy demo. Trước buổi thử, tự hỏi trợ lý
câu này một lần và ghi Điều đúng vào phiếu quan sát. Kiểm tra 23/12/2026 với dữ liệu demo: đáp án là **Điều 4,
"Quy chế đào tạo (giả lập)", phiên bản 2023**. Câu trả lời thường kèm nguồn "Hỏi đáp cán bộ" và có lúc thêm
Điều 3 Thông tư 08/2021; người tham gia chỉ nêu hai nguồn đó mà không nêu Điều 4 thì **chưa đạt**.

**Ghi chú về N5.** Trợ lý thường trả lời trước (giấy nhận trực tiếp tại phòng) rồi mới hỏi có muốn gửi cán bộ
không, nên cần ít nhất hai tin nhắn. Người tham gia dừng ở câu trả lời đầu mà chưa gửi câu hỏi là **không đạt**;
đây là điều đáng quan sát, không gợi ý trước.

**Chạy thử 23/12/2026 (Gemini 3.5 Flash-Lite, mỗi nhiệm vụ một câu hỏi):** N1–N4 đạt ngay từ câu đầu; N5 dừng ở
bước hỏi lại như trên. Nếu sau này đổi sang văn bản quy chế thật, ghi rõ
trong báo cáo người tham gia dùng bộ văn bản nào.

**Mã kết quả** (cột `ket_qua`):
- `dat`: tự hoàn thành, đúng tiêu chí, không cần gợi ý.
- `dat_co_tro_giup`: hoàn thành sau khi được gợi ý một lần.
- `khong_dat`: hết 5 phút, bỏ cuộc, hoặc kết quả sai (ví dụ đăng ký nhầm lớp, tin vào một câu trả lời sai).

## 6. Phỏng vấn ngắn (3 câu, ghi tóm tắt vào cột `ghi_chu` của phiếu SUS)

1. Điều gì bạn thấy **hữu ích nhất**?
2. Lúc nào bạn thấy **khó hiểu hoặc không chắc chắn** nhất?
3. Bạn có **tin** câu trả lời về quy chế không? Vì sao?

## 7. Nhập dữ liệu và tính kết quả

Bản in phiếu: `phieu_nguoi_tham_gia.docx`. Mẫu nhập phiếu: `phieu_sus_mau.csv` (chép thành
`du_lieu/phieu_sus.csv` rồi điền).

Hai tệp CSV (UTF-8, mở được bằng Excel), đặt trong `evaluation/tn7/du_lieu/` (tạo khi có dữ liệu). `ghi_nhiem_vu.csv` tải từ nút **CSV** của thanh TN7 (mục 4.3); `phieu_sus.csv` nhập tay từ phiếu giấy:

**`ghi_nhiem_vu.csv`**: mỗi dòng là một người × một nhiệm vụ.

```
ma_nguoi,nhiem_vu,ket_qua,thoi_gian_s,so_tin_nhan,ghi_chu
P01,N1,dat,95,2,"Bấm trích dẫn [1] để xem Điều"
P01,N2,dat_co_tro_giup,210,4,"Hỏi 'lịch học' thay vì 'lịch thi'"
```

**`phieu_sus.csv`**: mỗi dòng là một người. `q1`–`q10`: câu SUS; `t1`–`t4`: câu tin tưởng (đều 1–5).

```
ma_nguoi,nam_hoc,muc_dung_ai,q1,q2,q3,q4,q5,q6,q7,q8,q9,q10,t1,t2,t3,t4,ghi_chu
P01,3,thinh_thoang,4,2,4,1,4,2,5,2,4,2,5,5,4,4,"Thích thẻ xác nhận"
```

`muc_dung_ai`: `chua_dung` | `thinh_thoang` | `thuong_xuyen`.

Chạy:

```powershell
python evaluation\run_tn7.py --du-lieu evaluation\tn7\du_lieu
```

Script kiểm tra dữ liệu (mã sai, điểm ngoài 1–5, thiếu nhiệm vụ…) rồi ghi vào
`evaluation/results/<thời điểm>_tn7_nguoi_dung/`: `bang.md`, `tong_hop_nhiem_vu.csv`,
`diem_sus.csv`.

**Cách tính SUS** (Brooke, 1996): câu lẻ lấy (điểm − 1), câu chẵn lấy (5 − điểm), cộng 10 câu rồi nhân
2,5 → thang 0–100. Báo cáo trung bình, độ lệch chuẩn và khoảng tin cậy 95% (phân phối t). Mốc tham
chiếu: **68 là mức trung bình** của hàng trăm nghiên cứu (Sauro, 2011); từ **80,3** trở lên thuộc nhóm
10% hệ thống tốt nhất (hạng A theo Sauro & Lewis).

## 8. Trình bày trong Chương 4 (gợi ý)

- Bảng tỉ lệ hoàn thành, thời gian trung vị, số tin nhắn trung vị theo nhiệm vụ.
- Điểm SUS trung bình ± KTC 95%, so với mốc 68; biểu đồ điểm từng người.
- Bảng 4 câu tin tưởng (trung bình, tỉ lệ đồng ý = điểm 4–5).
- 3–5 vấn đề dễ dùng quan sát được, mỗi vấn đề kèm số người gặp và trích lời người tham gia.
- **Hạn chế cần ghi:** mẫu nhỏ và thuận tiện (bạn bè, cùng trường); đóng vai sinh viên giả lập, không
  phải dữ liệu của chính họ; một buổi ngắn, không đo việc dùng lâu dài.

## Tài liệu tham khảo

- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. *Usability Evaluation in Industry*.
- Nielsen, J., & Landauer, T. K. (1993). A mathematical model of the finding of usability problems.
  *Proceedings of INTERCHI '93*.
- Sauro, J. (2011). *A Practical Guide to the System Usability Scale*. Measuring Usability LLC.
- Sauro, J., & Lewis, J. R. (2016). *Quantifying the User Experience* (2nd ed.). Morgan Kaufmann.
