# 04. Đặc tả API

Lỗi chung: `{"detail": "thông báo tiếng Việt", "code": "MA_LOI"}`. Thời gian dạng ISO 8601 có múi giờ +07:00.

## A. qlsv_api (nội bộ, :8001, chỉ 127.0.0.1)
Mọi request cần header `X-Internal-Token`. Tiền tố `/internal`. Có Swagger tại `/docs` để demo duyệt đơn.

**Bảng 4.1.** API nội bộ của qlsv_api

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/internal/students/{ma_sv}` | Hồ sơ: họ tên, lớp, ngành, khóa, trạng thái |
| GET | `/internal/students/{ma_sv}/transcript?ma_hoc_ky=` | Bảng điểm (mọi lần học) + GPA tích lũy + tín chỉ tích lũy |
| GET | `/internal/students/{ma_sv}/graduation-progress` | `{tong_tin_chi_yeu_cau, tin_chi_tich_luy, gpa, gpa_toi_thieu, hoc_phan_con_thieu[], chung_chi{ngoai_ngu, gdtc, gdqp}, du_dieu_kien}` |
| GET | `/internal/students/{ma_sv}/schedule?ma_hoc_ky=` | Thời khóa biểu các lớp đã đăng ký (mặc định học kỳ hiện tại). Mỗi lớp có `nguon` (`sinh_vien`/`nha_truong`), `cho_xac_nhan`; kèm `so_lop_cho_xac_nhan` (nâng cấp 16) |
| GET | `/internal/students/{ma_sv}/exam-schedule?ma_hoc_ky=` | Lịch thi |
| GET | `/internal/students/{ma_sv}/tuition?ma_hoc_ky=` | Học phí |
| GET | `/internal/course-sections?q=&ma_hoc_ky=` | Lớp học phần (mặc định học kỳ đang mở đăng ký), kèm `con_trong` |
| POST | `/internal/students/{ma_sv}/registrations` | Body `{ma_lop}` → 201 hoặc 409 với mã lỗi (xem 03) |
| POST | `/internal/students/{ma_sv}/registrations/check` | Body `{ma_lop}` → 200 `trang_thai: "hop_le"` hoặc 409 như trên; chỉ kiểm tra, KHÔNG ghi (dùng trước khi tạo thẻ xác nhận) |
| DELETE | `/internal/students/{ma_sv}/registrations/{ma_lop}` | Hủy (chỉ trong thời gian đăng ký) |
| GET | `/internal/students/{ma_sv}/semester-plan` | Kế hoạch học kỳ đang mở đăng ký (chỉ đọc): `{hoc_ky, ten_hoc_ky, tin_chi_toi_da, tin_chi_da_dang_ky, de_xuat[{ma_lop, ma_hp, ten_hp, tin_chi, lich, bat_buoc, ly_do_chon}], tong_tin_chi_de_xuat, bi_loai[{ma_hp, ten_hp, ma_loi, ly_do, lop[{ma_lop, ma_loi, ly_do}]}]}`. Không có học kỳ mở đăng ký → 409 `KHONG_CO_HOC_KY_MO_DANG_KY` |
| POST | `/internal/students/{ma_sv}/registrations/bundle` | Body `{ma_lop: [..]}` (1–8 mã, không trùng) → 201 `{thanh_cong, trang_thai: "da_dang_ky", lop[], tong_tin_chi}`. Nguyên khối: một lớp lỗi → 409 với mã lỗi của lớp đó, `detail` bắt đầu "Lớp {ma_lop}: …", không lớp nào được ghi. Mã trùng → 422 `DANH_SACH_LOP_KHONG_HOP_LE` |
| POST | `/internal/students/{ma_sv}/registrations/bundle/check` | Như trên nhưng chỉ kiểm tra (ghi tạm rồi rollback) → 200 `trang_thai: "hop_le"` |
| POST | `/internal/students/{ma_sv}/registrations/confirm` | (Nâng cấp 16) Xác nhận kết quả đăng ký lớp nhà trường xếp, học kỳ đang mở đăng ký. Body `{ma_lop: [..] \| null}` (null/rỗng = tất cả lớp chờ xác nhận) → 200 `{thanh_cong, trang_thai: "da_xac_nhan", hoc_ky, lop[], tong_tin_chi}`. 409: `SV_KHONG_DANG_HOC`, `NGOAI_THOI_GIAN_DANG_KY`, `LOP_KHONG_CHO_XAC_NHAN`, `KHONG_CO_LOP_CHO_XAC_NHAN` |
| POST | `/internal/students/{ma_sv}/registrations/confirm/check` | Như trên, chỉ kiểm tra, không ghi → `trang_thai: "hop_le"` (dùng để dựng thẻ xác nhận) |
| POST | `/internal/students/{ma_sv}/requests` | Body `{loai_don, noi_dung, tao_boi}` → `{ma_don, trang_thai}` |
| GET | `/internal/students/{ma_sv}/requests?trang_thai=` | Danh sách đơn `[{ma_don, loai_don, trang_thai, tao_boi, created_at}]` |
| GET | `/internal/students/{ma_sv}/requests/{ma_don}` | Chi tiết đơn (404 nếu không thuộc sinh viên này) |
| GET | `/internal/requests?trang_thai=&loai_don=&page=&page_size=` | (Cán bộ, bổ sung 23/11/2026) Mọi đơn, mới nhất trước → `{tong, trang_so, so_moi_trang, don: [RequestOut + ma_sv, ho_ten]}` |
| PATCH | `/internal/requests/{ma_don}` | (Cán bộ) Body `{trang_thai, ghi_chu_xu_ly}`. Máy trạng thái (23/11/2026): `moi_tao → dang_xu_ly \| da_duyet \| tu_choi`, `dang_xu_ly → da_duyet \| tu_choi`, `da_duyet → hoan_tat`; sai bước → 409 `CHUYEN_TRANG_THAI_KHONG_HOP_LE`, đơn đã kết thúc → 409 `DON_DA_KET_THUC`, từ chối thiếu ghi chú → 422 `CAN_LY_DO_TU_CHOI`. Loại `hoi_dap` (câu hỏi gửi cán bộ, nâng cấp 09): `moi_tao → dang_xu_ly \| hoan_tat \| tu_choi`, `dang_xu_ly → hoan_tat \| tu_choi`; `hoan_tat` = trả lời, thiếu nội dung → 422 `CAN_NOI_DUNG_TRA_LOI`. Khóa hàng `UPDLOCK` |
| GET | `/internal/semesters/current` | Học kỳ hiện tại và học kỳ đang mở đăng ký |
| GET | `/internal/students/{ma_sv}/borrows` | (Thư viện, SV-11) Sách đang mượn `[{muon_id, ma_sach, ten_sach, tac_gia, ngay_muon, han_tra, so_lan_gia_han, qua_han, gia_han_duoc, ly_do_khong_gia_han}]` |
| GET | `/internal/books?tu_khoa=` | Tìm sách theo tên / tác giả (≤ 10) `[{ma_sach, ten_sach, tac_gia, nam_xb, tong_so_ban, so_ban_con}]` |
| POST | `/internal/students/{ma_sv}/borrows/{muon_id}/renew` | Gia hạn +14 ngày → một lượt mượn như trên. 404 `KHONG_TIM_THAY_LUOT_MUON` (cả khi lượt mượn của SV khác); 409 `DA_TRA_SACH`, `SACH_QUA_HAN`, `HET_LUOT_GIA_HAN`, `CO_NGUOI_DAT_TRUOC` |
| GET | `/internal/students?q=&trang_thai=&page=&page_size=` | (Phòng đào tạo, AD-10) `{tong, trang_so, so_moi_trang, sinh_vien: [hồ sơ như trên]}`; `q` tìm trong mã SV / họ tên / email / lớp |
| GET | `/internal/programs` | Các cặp ngành – khóa có chương trình đào tạo `[{ma_nganh, ten_nganh, ma_khoa}]` (chỉ những cặp này gán được cho SV) |
| POST | `/internal/students` | (Phòng đào tạo) `{ma_sv, ho_ten, email, ngay_sinh, gioi_tinh (nam/nu/khac), ma_nganh, ma_khoa, lop, trang_thai?}` → 201 hồ sơ. Mã SV viết hoa, email viết thường. Lỗi: 409 `SV_DA_TON_TAI` / `EMAIL_DA_TON_TAI`; 422 `NGANH_KHONG_TON_TAI`, `KHOA_HOC_KHONG_TON_TAI`, `CHUONG_TRINH_KHONG_TON_TAI`, `NGAY_SINH_KHONG_HOP_LE` |
| PATCH | `/internal/students/{ma_sv}` | (Phòng đào tạo) Gửi trường cần đổi (như trên, trừ `ma_sv` — không đổi được). Đổi `trang_thai` có tác dụng nghiệp vụ: khác `dang_hoc` thì không đăng ký học phần / nộp đơn được. Không có API xóa (SV đã có điểm, đơn → chuyển trạng thái `thoi_hoc`) |
| GET | `/internal/courses` | (Phòng đào tạo, AD-12) Danh mục học phần `[{ma_hp, ten_hp, tin_chi}]` |
| GET | `/internal/course-sections/admin?ma_hoc_ky=&q=` | (AD-12) Mọi lớp của học kỳ (mặc định đang mở đăng ký, tối đa 500) `{hoc_ky \| null, tong, lop: [lớp như `/internal/course-sections`]}` |
| GET | `/internal/course-sections/missing?ma_hoc_ky=` | (AD-12) Môn thiếu lớp `{hoc_ky \| null, tong, hoc_phan: [{ma_hp, ten_hp, tin_chi, hoc_ky_goi_y, bat_buoc, so_sv_can, sinh_vien_mau (≤ 5 mã SV), la_tien_quyet_cua (mã HP còn phải học của chính các SV đó đang bị chặn vì chưa đạt môn này), so_de_nghi, de_nghi (≤ 5 mã đơn), goi_y_ma_lop}]}`. **Đề nghị mở lớp** (30/11/2026): đơn `hoi_dap` trạng thái `moi_tao`/`dang_xu_ly`, `phong_ban = dao_tao`, câu hỏi có cụm "mở … lớp" (tối đa 2 từ chen giữa) và mã HP có trong danh mục; SV đề nghị được tính là cần môn kể cả khi môn chưa tới học kỳ gợi ý (`hoc_ky_goi_y = 0` nếu ngoài chương trình). Không thêm tham số `ma_hp` cho `ask_staff` để không đổi mã băm duyệt công cụ. Một môn được tính cho SV `dang_hoc` khi: thuộc chương trình của SV, `hoc_ky_goi_y` ≤ học kỳ thứ n của SV ở học kỳ đích (mã `YYYY-YYYY-HKk`: n = (YYYY − năm nhập học)·2 + k), SV chưa học đạt, không đang học dở ở học kỳ hiện tại, và học kỳ đích chưa có lớp nào của môn. Sắp: nhiều SV cần trước, bắt buộc trước, học kỳ gợi ý sớm trước. `goi_y_ma_lop` = `<ma_hp>.<số kế tiếp>` tính trên mọi học kỳ |
| POST | `/internal/course-sections` | (AD-12) `{ma_lop, ma_hp, ma_hoc_ky, giang_vien, si_so_toi_da (1–500), thu (2–8), tiet_bat_dau, tiet_ket_thuc (1–15), phong}` → 201 lớp + `de_nghi_da_tra_loi: [mã đơn]` (30/11/2026: cùng transaction, mọi đề nghị mở lớp còn mở nhắc tới môn được chuyển `hoan_tat`, `ghi_chu_xu_ly` = lớp, lịch, sĩ số; `noi_dung.lop_da_mo` = mã lớp). Mã lớp, phòng viết hoa. Lỗi: 404 `HP_KHONG_TON_TAI` / `HOC_KY_KHONG_TON_TAI`; 409 `MA_LOP_DA_TON_TAI`, `HOC_KY_DA_KET_THUC`, `TRUNG_PHONG`; 422 `TIET_KHONG_HOP_LE` |
| PATCH | `/internal/course-sections/{ma_lop}` | (AD-12) Trường cần đổi trong `giang_vien, si_so_toi_da, thu, tiet_bat_dau, tiet_ket_thuc, phong` (không đổi mã lớp / học phần / học kỳ). Khóa hàng lớp (`lock_for_update`). Lỗi: 404 `LOP_KHONG_TON_TAI`; 409 `SI_SO_NHO_HON_DANG_KY`, `LOP_DA_CO_DANG_KY` (đổi thứ/tiết khi đã có đăng ký), `TRUNG_PHONG` |
| DELETE | `/internal/course-sections/{ma_lop}` | (AD-12) Đóng lớp → 204. 409 `LOP_DA_CO_DANG_KY`, `LOP_CO_LICH_SU_DANG_KY` (chỉ còn bản ghi đã hủy), `LOP_DA_CO_LICH_THI` |
| GET | `/internal/course-sections/{ma_lop}/students` | (AD-12, 30/11/2026) Sinh viên đang đăng ký lớp `{lop, sinh_vien: [{ma_sv, ho_ten, lop, khoa, thoi_gian_dang_ky}]}` (sớm trước). 404 `LOP_KHONG_TON_TAI` |
| GET | `/internal/course-sections/suggest-slot?ma_hp=&ma_hoc_ky=` | (AD-12, 30/11/2026) Tối đa 3 gợi ý `{ma_hp, ma_hoc_ky, so_tiet, so_sv_can, goi_y: [{thu, tiet_bat_dau, tiet_ket_thuc, phong, lich, so_sv_trung_lich, so_sv_co_the_trung}]}`. Ứng viên: Thứ 2–7 × ca chuẩn bắt đầu tiết 1/4/7/10, số tiết = số tín chỉ (giới hạn 2–5), kết thúc ≤ tiết 12. Phòng: phòng môn này từng dùng trước, rồi phòng dùng nhiều; bỏ phòng đã có lớp giao giờ trong học kỳ. Xếp hạng theo (số SV cần môn đã đăng ký lớp khác đúng giờ đó, số SV cần môn mà một môn khác họ cần chỉ có MỘT lớp đúng giờ đó, thứ, tiết). Chỉ là gợi ý: lưu vẫn kiểm tra trùng phòng. 404 `HP_KHONG_TON_TAI`; 409 `KHONG_CO_HOC_KY_MO_DANG_KY` |

## B. assistant_api (công khai, :8000, tiền tố `/api`)
Xác thực (trừ login): web dùng **cookie HttpOnly** `tlhv_phien` (Path=/api, SameSite=Strict, Secure theo `AUTH_COOKIE_SECURE`) do login đặt; yêu cầu thay đổi dữ liệu (POST/PUT/PATCH/DELETE) qua cookie phải kèm header `X-CSRF-Token` = giá trị cookie `tlhv_csrf` (trùng claim `csrf` ký trong JWT), sai/thiếu → 403 `CSRF_KHONG_HOP_LE`. API / thực nghiệm dùng header `Authorization: Bearer <JWT>` (không cần CSRF; ưu tiên hơn cookie). Quyền: `SV` = sinh viên, `AD` = admin.

### Xác thực

**Bảng 4.2.** API xác thực

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | `/api/auth/login` | – | `{email, mat_khau}` → `{access_token, token_type, het_han_luc, nguoi_dung}` + đặt cookie `tlhv_phien` (HttpOnly) và `tlhv_csrf` (web KHÔNG lưu `access_token`). Sai email hoặc mật khẩu đều trả 401 `SAI_THONG_TIN_DANG_NHAP` (không dò được email); tài khoản khóa 403 `TAI_KHOAN_BI_KHOA`; sai quá `LOGIN_MAX_FAILURES` lần trong `LOGIN_LOCK_MINUTES` phút → 429 `DANG_NHAP_SAI_QUA_NHIEU` + header `Retry-After` (03/12/2026, xem 10-ra-soat-bao-mat) |
| POST | `/api/auth/logout` | – | 204, xóa cookie `tlhv_phien` + `tlhv_csrf`; token gửi kèm (header hoặc cookie) còn hợp lệ thì bị **thu hồi** (`jti`, 03/12/2026) → dùng lại trả 401 `PHIEN_DA_THU_HOI` |
| GET | `/api/auth/me` | SV, AD | Thông tin tài khoản |
| POST | `/api/auth/change-password` | SV, AD | Đổi mật khẩu của chính mình (bổ sung 26/11/2026). Body `{mat_khau_cu, mat_khau_moi}` → 204. Đổi xong mọi phiên cũ mất hiệu lực (401 `PHIEN_DA_THU_HOI`, 03/12/2026); response đặt cookie phiên mới cho trình duyệt đang dùng. Sai mật khẩu hiện tại → 400 `SAI_MAT_KHAU_HIEN_TAI`; mật khẩu mới yếu (cùng quy tắc quản trị viên: 8–72 byte, có chữ và số) → 422 `MAT_KHAU_YEU`; trùng mật khẩu cũ → 400 `MAT_KHAU_TRUNG`. Phiên cookie cần `X-CSRF-Token`. JWT đã cấp vẫn dùng được tới khi hết hạn (không thu hồi được, như đăng xuất). |

### Hội thoại

**Bảng 4.3.** API hội thoại

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/conversations` | SV | Danh sách, mới nhất trước |
| POST | `/api/conversations` | SV | Tạo mới |
| PATCH | `/api/conversations/{id}` | SV | Đổi tiêu đề |
| DELETE | `/api/conversations/{id}` | SV | Xóa |
| GET | `/api/conversations/search?q=` | SV | (03/12/2026) Tìm trong nội dung tin nhắn user/assistant của **chính mình**, không phân biệt hoa/thường và dấu (`q` 2–100 ký tự, đ→d, so bằng collation `Latin1_General_100_CI_AI` vì `Vietnamese_100_CI_AI` coi ă/â/ê/ô/ơ/ư là chữ riêng; `%`, `_`, `[` được thoát) → `[{hoi_thoai_id, tieu_de, tin_nhan_id, vai_tro, truoc, khop, sau, created_at}]`, mỗi hội thoại một kết quả (tin mới nhất), tối đa 20; đoạn trích = `truoc + khop + sau`, đã bỏ ký hiệu markdown (`message_search.py`) |
| GET | `/api/conversations/{id}/messages` | SV | `{tin_nhan: [{id, vai_tro, noi_dung, trich_dan, kiem_chung, danh_gia, created_at}], hanh_dong_cho_xac_nhan: [{ma, ten_cong_cu, mo_ta, het_han_luc}]}` — ẩn tin tool và bước trung gian chỉ có tool_call. `goi_y: [str]` (03/12/2026): tối đa 3 câu hỏi tiếp theo cho câu trả lời CUỐI, chọn theo quy tắc từ công cụ đã gọi trong lượt cuối (`agent/followups.py`, không gọi LLM); bỏ gợi ý dẫn tới công cụ không khả dụng hoặc vừa dùng; rỗng khi còn thẻ chờ xác nhận, lượt không dùng công cụ, hoặc câu trả lời bị dừng giữa chừng |
| POST | `/api/conversations/{id}/messages` | SV | `{noi_dung, sua_tu?}` → **SSE** (xem 02 mục 5). Tự đặt tiêu đề từ câu hỏi đầu. Sửa câu hỏi vừa gửi (03/12/2026): `sua_tu` = id câu hỏi CUỐI → xóa câu hỏi đó và mọi tin sau nó (đánh giá xóa theo cascade; câu đầu có tiêu đề tự đặt → đặt lại) rồi chạy lượt mới; **nhật ký `luot_goi_cong_cu` giữ nguyên**. Lỗi (JSON, trước khi mở luồng): 404 `KHONG_TIM_THAY_TIN_NHAN` (không phải câu hỏi của hội thoại này); 409 `CHI_SUA_CAU_HOI_CUOI`, `LUOT_CO_THAO_TAC` (lượt đã tạo thẻ xác nhận). Quá `CHAT_MAX_PER_MINUTE` tin/phút → 429 `GUI_QUA_NHANH` + `Retry-After`, tin không được lưu. Kiểm chứng (23/11/2026, `ANSWER_VERIFY=true`, chỉ lượt có `search_regulations`): sau `citations` phát `verifying` `{}` rồi `verification` `{tong, co_can_cu, y: [{cau, ket_luan (co_can_cu\|khong_co_can_cu), doan, ly_do}], mo_hinh, thoi_gian_ms}` (giám khảo lỗi → không có `verification`), rồi `done`; kết quả lưu ở `tin_nhan.kiem_chung`, token giám khảo cộng vào `so_token_vao/ra` |
| GET | `/api/conversations/{id}/trace` | SV (chủ hội thoại) | **Chế độ trình bày** (chỉ khi `CHE_DO_TRINH_BAY=true`, ngược lại 404 `KHONG_BAT_CHE_DO_TRINH_BAY`). `{luot_goi: [{id, thoi_diem, ten_cong_cu, nhan, mcp_server, tham_so_llm, tham_so_he_thong_dien, trang_thai, ly_do, thoi_gian_ms}]}` đọc từ `luot_goi_cong_cu`, theo thứ tự `id`. `tham_so_llm = null`: hệ thống tự gọi. `tham_so_he_thong_dien`: tham số LLM không gửi hoặc gửi khác (bị ghi đè), vd `{ma_sv}`. **Không** trả `ket_qua`. Bổ sung 16/12/2026: mỗi lượt có `cau_hoi_tra_cuu`, `token` (`{che_do: oauth\|token, aud, scope, sub, song_giay}` — claim dựng lại theo `src/shared/oauth.py`, không có chuỗi token; `null` khi lượt `bi_tu_choi`/`cho_xac_nhan`/`da_huy`), `doan` (chỉ `search_regulations`: `[{so, van_ban, phien_ban, loai, dieu, khoan, trang, boc_tai_lieu}]`, không có nội dung). Lượt công cụ cần xác nhận có `xac_nhan: {trang_thai (của thẻ), tin_nhan_id (tin "Xác nhận: …"/"Hủy: …", null = chưa bấm)}` và có mặt ở CẢ câu gốc lẫn câu của tin đó (ghép theo nội dung tin, không theo `xu_ly_luc` vì có thể là giờ `DEMO_NOW`). Thêm `cau_hoi: [{tin_nhan_id, noi_dung (≤200 ký tự), thoi_diem, cong_cu_dua_llm, luot_goi_ids, tra_loi: {tin_nhan_id, thoi_gian_ms, so_token_vao, so_token_ra, mo_hinh, kiem_chung} \| null}]` — gom lượt gọi theo câu hỏi sinh viên. |
| POST | `/api/messages/{id}/feedback` | SV | `{diem: 1\|-1, gop_y?}`; gửi lại thì ghi đè; chỉ đánh giá được câu trả lời trong hội thoại của mình |

Mã lỗi xác thực: `CHUA_DANG_NHAP`, `TOKEN_KHONG_HOP_LE`, `PHIEN_HET_HAN` (401), `KHONG_DU_QUYEN`, `TAI_KHOAN_BI_KHOA` (403). Hội thoại của người khác trả 404 `KHONG_TIM_THAY_HOI_THOAI` (không lộ việc id tồn tại). `GET /health` (không cần đăng nhập) trả `mcp_server` (trạng thái từng MCP server), `gian_doan` (server đang không kết nối được — dò lại tối đa 15 giây/lần), `llm_da_cau_hinh`, `llm_co_khoa` (đã điền khóa API chưa; `null` = không xác định), `che_do_trinh_bay` (web hiện công tắc "Chế độ trình bày" khi `true`). Web đọc mỗi 30 giây để hiện banner; tool của server gián đoạn không đưa cho LLM và system prompt báo "đang gián đoạn" (khác "tạm dừng" do quản trị viên tắt).

### Hành động chờ xác nhận

**Bảng 4.4.** API hành động chờ xác nhận

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | `/api/actions/{ma}/confirm` | SV (chủ sở hữu) | Thực thi → **SSE** (`tool_start`, `tool_end`, `token`, `done`). Lỗi trước khi mở luồng (JSON): 404 `KHONG_TIM_THAY_HANH_DONG`, 403 `KHONG_DU_QUYEN`, 409 `HANH_DONG_DA_XU_LY`, 409 `HANH_DONG_HET_HAN` |
| POST | `/api/actions/{ma}/input` | SV (chủ sở hữu) | MCP elicitation (23/11/2026): thẻ ở `cho_bo_sung` (server cần thêm thông tin sau Xác nhận; `pending_action` SSE / danh sách thẻ có `bo_sung: {thong_diep, schema}`). Body `{du_lieu: {trường: giá trị}}`, ô trống bị bỏ. Sai schema → 422 `DU_LIEU_BO_SUNG_KHONG_HOP_LE` (thẻ vẫn chờ); đúng → khóa, `da_xac_nhan`, gọi lại công cụ → **SSE** như confirm. Thẻ chưa xác nhận / đã xử lý → 409. Giá trị điền KHÔNG lưu vào tin nhắn / nhật ký (chỉ tên trường) |
| — | (thẻ) | — | Sự kiện `pending_action` và danh sách thẻ của `GET /api/conversations/{id}/messages` có thêm `canh_bao: {ma, thong_diep} \| null` (30/11/2026): host gắn khi sinh viên chỉ hỏi thông tin mà trợ lý tự đề xuất thao tác; giao diện hiện khung vàng trên thẻ, không chặn Xác nhận |
| POST | `/api/actions/{ma}/cancel` | SV (chủ sở hữu) | Hủy (thẻ `cho` hoặc `cho_bo_sung`), log `da_huy` → JSON `{ma, trang_thai, tin_nhan}` (câu trả lời cố định "Đã hủy...", không gọi LLM). Lỗi như confirm |

### Thủ tục của em

**Bảng 4.5.** API "Thủ tục của em"

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/my/requests?trang_thai=` | SV | Gọi tool `list_my_requests` trực tiếp (không qua LLM), tiêm ma_sv, ghi nhật ký (`hoi_thoai_id = NULL`). Trả `{don: [{ma_don, loai_don, trang_thai (nhãn tiếng Việt), ma_trang_thai (mã gốc, để tô màu nhãn), tao_boi ("Sinh viên"/"Trợ lý AI"), ngay_tao, lop_da_mo (chỉ có khi đề nghị mở lớp đã được đáp ứng, 30/11/2026)}], thong_bao}`. Tool tắt → 503 `CHUC_NANG_TAM_DUNG` |
| GET | `/api/my/requests/{ma_don}` | SV | Chi tiết (tool `get_request_status`): thêm `noi_dung`, `ghi_chu_xu_ly` (với `hoi_dap`: trả lời của cán bộ), `cap_nhat_luc`, cũng có `ma_trang_thai`, `ma_loai_don`, `tao_boi`; đơn không thuộc em → 404 `DON_KHONG_TON_TAI` |
| GET | `/api/my/reminders` | SV | Nhắc việc (bổ sung 23/11/2026): gọi trực tiếp các tool đọc `get_tuition_status`, `get_exam_schedule`, `get_borrowed_books`, `list_my_requests` (tool tắt / server chưa cài → bỏ qua, KHÔNG gọi), tiêm ma_sv, ghi nhật ký lý do "Nhắc việc tự động (trang sinh viên)". Trả `{ngay, nhac_viec: [{loai (hoc_phi\|lich_thi\|sach\|don), muc_do (khan\|sap_toi), tieu_de, chi_tiet, han, con_ngay, cau_hoi}], nguon_loi: [tên tool lỗi]}`. Quy tắc: học phí còn nợ, hạn ≤ 30 ngày (khẩn ≤ 7 hoặc quá hạn); thi trong 14 ngày (khẩn ≤ 3); sách hạn ≤ 7 ngày hoặc quá hạn (khẩn ≤ 2); đơn được duyệt / từ chối (khẩn) / hoàn tất trong 7 ngày; câu hỏi gửi cán bộ (`hoi_dap`) đã được trả lời → "Câu hỏi của em đã được cán bộ trả lời"; đề nghị mở lớp đã được đáp ứng (`lop_da_mo`) → "Đã mở lớp X em đề nghị", câu hỏi soạn sẵn "Đăng ký giúp em lớp X." (30/11/2026). "Hôm nay" theo `DEMO_NOW` nếu có. Thiết kế: `docs/superpowers/specs/2026-11-23-nhac-viec-design.md` |
| GET | `/api/my/overview` | SV | Trang "Học tập của em" (bổ sung 26/11/2026): gọi trực tiếp (không qua LLM) các tool đọc `get_student_profile`, `get_transcript`, `get_graduation_progress`, `get_current_schedule`, `get_exam_schedule`, `get_tuition_status`, tiêm ma_sv (tham số `ma_sv` trên URL bị bỏ qua), ghi nhật ký lý do "Tổng quan học tập (trang Học tập của em, gợi ý câu hỏi ở chat)". Màn hình chat trống dùng chung kết quả (cache 5 phút) để chọn gợi ý câu hỏi theo tình trạng sinh viên (`web/src/lib/suggestions.ts`: cảnh báo học vụ, thiếu chứng chỉ / đủ điều kiện tốt nghiệp, nợ học phí, bảo lưu, môn F chưa học lại, GPA ≥ 3,6 → học bổng, tân sinh viên). Tham số tùy chọn `ma_hoc_ky` (dạng `2026-2027-HK2`, sai dạng → 422) chỉ áp cho TKB, lịch thi, học phí; bảng điểm / tốt nghiệp luôn toàn khóa. Không truyền `ma_hoc_ky` thì gọi thêm `get_current_schedule` cho học kỳ sau của kỳ trong TKB (HK1 → HK2 cùng năm, HK2 → HK1 năm sau; ghi nhật ký như các lần gọi khác) và trả ở `thoi_khoa_bieu_ky_toi` (sửa 30/11/2026: lớp vừa đăng ký thuộc kỳ đang mở đăng ký nên trang mặc định không thấy; có `ma_hoc_ky` thì luôn `null`). Trả `{ho_so, bang_diem, tot_nghiep, thoi_khoa_bieu, thoi_khoa_bieu_ky_toi, lich_thi, hoc_phi, nguon_loi: [tool lỗi], tam_dung: [tool đang tắt], khong_co_du_lieu: [tool báo mã *_KHONG_TON_TAI, vd học kỳ chưa có học phí]}`; mục nào lỗi / tắt thì `null` (tool tắt KHÔNG được gọi — quy tắc 6), các mục khác vẫn trả. |
| GET | `/api/documents/{van_ban_id}/file` | Đăng nhập | Tệp gốc văn bản (bổ sung 23/11/2026), `Content-Disposition: inline`. Chỉ văn bản `da_lap_chi_muc`, chỉ tệp trong `UPLOAD_DIR`; khác → 404 `VAN_BAN_KHONG_TON_TAI`. Web mở từ nút "Mở văn bản (trang N)" ở nguồn tham khảo (PDF thêm `#page=N`) |
| GET | `/api/documents/{van_ban_id}/articles/{so_dieu}` | Đăng nhập | Nguyên văn một Điều (bổ sung 23/11/2026) → `{van_ban_id, so_dieu, noi_dung}`. Đọc **MCP resource** `quy-che://van-ban/{id}/dieu/{so}` (không qua LLM, không ghi `luot_goi_cong_cu` vì không phải gọi công cụ). Không có / số Điều sai → 404 `DIEU_KHONG_TON_TAI`; quy_che không chạy → 503 `DICH_VU_KHONG_KHA_DUNG` |

### Quản trị

**Bảng 4.6.** API quản trị

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/admin/documents` | AD | Danh sách văn bản `[{id, ten, loai, phien_ban, ap_dung_tu_khoa, ap_dung_den_khoa, ngay_hieu_luc, ten_tep, trang_thai, chien_luoc_chunk, so_doan, loi, created_at, updated_at}]` |
| POST | `/api/admin/documents` | AD | multipart: `tep` (PDF/DOCX/TXT ≤ 20 MB, kiểm tra cả nội dung), `ten`, `loai`, `phien_ban`, `ap_dung_tu_khoa?` (22 hoặc K22), `ap_dung_den_khoa?`, `ngay_hieu_luc?` (YYYY-MM-DD), `chien_luoc_chunk?` → 202, `trang_thai = dang_xu_ly`; server `quy_che` lập chỉ mục nền (docs/02 mục 8). Trùng (ten, loai, phien_ban) → thay thế tệp cũ. Lỗi: 415 `DINH_DANG_KHONG_HO_TRO` / `TEP_KHONG_HOP_LE`, 413 `TEP_QUA_LON`, 422 `TEP_RONG`, 409 `VAN_BAN_DANG_XU_LY`, 503 `QUY_CHE_KHONG_KET_NOI` (văn bản chuyển `loi`) |
| GET | `/api/admin/documents/chong-lan?ten=&loai=&phien_ban=&ap_dung_tu_khoa=&ap_dung_den_khoa=` | AD | (bổ sung 07/12/2026) Kiểm tra trước khi tải lên → `{thay_the: DocumentOut\|null, chong_lan: [{van_ban, khoa_chung, goi_y, sua_de_xuat: {ap_dung_tu_khoa, ap_dung_den_khoa}\|null}]}`. So tên sau chuẩn hóa (hoa/thường, khoảng trắng) + cùng `loai`: cùng phiên bản → `thay_the`; khác phiên bản và khoảng khóa giao nhau → `chong_lan` kèm gợi ý cắt khoảng khóa bản cũ (`assistant_api/document_versions.py`). Khóa sai định dạng → 422 |
| GET | `/api/admin/documents/xung-dot` | AD | (bổ sung 07/12/2026) Cặp văn bản đã lập chỉ mục (trừ kho hỏi đáp) **trùng tên** (cùng loại) hoặc **nội dung giống ≥ 60%** (tỉ lệ cụm 5 từ trùng, tính trên văn bản ngắn hơn) mà khoảng khóa giao nhau → `[{ban_moi, ban_cu, ly_do: trung_ten\|noi_dung, do_giong, khoa_chung, goi_y, sua_de_xuat}]` (gợi ý áp cho `ban_cu`; bản mới hơn theo `ngay_hieu_luc`, không có thì theo thứ tự nạp) |
| PATCH | `/api/admin/documents/{id}` | AD | (bổ sung 07/12/2026) `{ap_dung_tu_khoa: 0–99\|null, ap_dung_den_khoa, ngay_hieu_luc: date\|null}` (gửi đủ; null = không giới hạn) → 202, lập chỉ mục lại (khoảng khóa nằm trong metadata vector). 422 `DU_LIEU_KHONG_HOP_LE` (từ > đến), 409 `VAN_BAN_KHO_HOI_DAP` / `VAN_BAN_DANG_XU_LY` / `TEP_GOC_KHONG_CON`, 404 |
| GET | `/api/admin/documents/{id}/chunks?page=&page_size=` | AD | `{tong, trang_so, so_moi_trang, doan: [{id, thu_tu, chuong, dieu, khoan, trang, so_token, noi_dung}]}` |
| POST | `/api/admin/documents/{id}/reindex` | AD | Lập chỉ mục lại từ tệp gốc → 202. Mất tệp gốc → 409 `TEP_GOC_KHONG_CON` |
| DELETE | `/api/admin/documents/{id}` | AD | Xóa văn bản + đoạn + vector (qua quy_che) + tệp gốc trong `data/van_ban/` → 204 |
| POST | `/api/admin/rag/search` | AD | `{cau_hoi, ma_khoa, top_k (1–20), use_vector, use_keyword, use_version_filter, use_rerank}` → `{thoi_gian_ms, ghi_chu: [...], doan: [{so, van_ban, phien_ban, dieu, khoan, trang, noi_dung, diem, hang_vector, hang_tu_khoa, diem_rerank}]}`. Lỗi 422 `THIEU_MA_KHOA`, `CAN_BAT_MOT_NHANH`, `MA_KHOA_KHONG_HOP_LE` |
| GET | `/api/admin/mcp-servers` | AD | `[{id, ten, mo_ta, dia_chi, bat, trang_thai ("ok" / "tắt" / lỗi kết nối), cong_cu: [{id, ten, mo_ta, muc_rui_ro, can_xac_nhan, bat, co_tren_server, title, mo_ta_day_du, tham_so, tham_so_an (tham số giấu khỏi LLM, vd `["ma_sv"]`), chi_doc_theo_server, duyet (da_duyet / moi / thay_doi)}], cong_cu_bi_bo_qua: [{ten, trung_voi}]}]` |
| POST | `/api/admin/mcp-servers/refresh` | AD | Kết nối lại, đồng bộ danh mục công cụ (tool mới thêm với `bat=0`) → như GET |
| POST | `/api/admin/mcp-servers/check` | AD | (AD-11) `{dia_chi}` → `{cong_cu: [{ten, title, mo_ta, tham_so (đã ẩn ma_sv/ma_khoa), chi_doc_theo_server, trung_ten_voi}]}`. Không ghi CSDL. 422 `DIA_CHI_MCP_KHONG_HOP_LE` (chỉ `http://127.0.0.1:<cổng>` hoặc `http://localhost:<cổng>`, không user/mật khẩu), 422 `MCP_KHONG_KET_NOI_DUOC` |
| POST | `/api/admin/mcp-servers` | AD | `{ten, mo_ta, dia_chi}` → 201 một server như GET (công cụ mới `bat=0`, `duyet=moi`). `ten` khớp `^[a-z][a-z0-9_]{1,49}$` → 422 `TEN_MCP_KHONG_HOP_LE`; trùng → 409 `TEN_MCP_DA_TON_TAI`; kiểm tra địa chỉ + kết nối như `check` trước khi lưu |
| PATCH | `/api/admin/mcp-servers/{id}` | AD | `{mo_ta?, dia_chi?, bat?}` → server như GET. Địa chỉ mới kiểm tra như khi thêm, sai thì CSDL giữ nguyên. 404 `MCP_KHONG_TON_TAI` |
| PATCH | `/api/admin/tools/{id}` | AD | `{bat?, can_xac_nhan?, muc_rui_ro?}` — có hiệu lực ngay ở lượt chat kế tiếp. `bat=true` = duyệt: ghi `ban_duyet` (mã băm mô tả hiện tại). Công cụ mức `ghi`/`nhay_cam` không được bỏ xác nhận → 422 `KHONG_THE_BO_XAC_NHAN` (bảo vệ quy tắc 2) |
| GET | `/api/admin/audit-logs` | AD | Lọc: `tu`, `den` (ngày, tính trọn ngày giờ VN), `nguoi_dung_id`, `ten_cong_cu`, `trang_thai`; `page`, `page_size` (≤ 100). `{tong, trang_so, so_moi_trang, luot_goi: [{id, created_at, nguoi_dung {id, ho_ten, email}, hoi_thoai_id, mcp_server, ten_cong_cu, trang_thai, ly_do, thoi_gian_ms, tham_so, tham_so_llm, da_tiem_ngu_canh}]}` — `da_tiem_ngu_canh = tham_so_llm` khác `tham_so` |
| GET | `/api/admin/audit-logs/{id}` | AD | Như một dòng ở trên + `ket_qua` |
| GET | `/api/admin/users?tu_khoa=&vai_tro=&dang_hoat_dong=&page=&page_size=` | AD | (AD-09) `tu_khoa` tìm trong email / họ tên / mã SV, không phân biệt dấu. `{tong, trang_so, so_moi_trang, nguoi_dung: [{id, email, ho_ten, vai_tro, ma_sv, ma_khoa, dang_hoat_dong, created_at}]}` |
| POST | `/api/admin/users` | AD | `{ma_sv, mat_khau}` (mật khẩu tạm 8–72 ký tự, có chữ và số) → 201, một tài khoản như trên. Họ tên, email, `ma_khoa` đọc từ qlsv_api `GET /internal/students/{ma_sv}` (X-Internal-Token) — admin không tự nhập → `ma_sv` mà trợ lý tiêm luôn ứng với sinh viên có thật. Lỗi: 404 `SV_KHONG_TON_TAI`, 409 `TAI_KHOAN_DA_TON_TAI` (mã SV đã có tài khoản) / `EMAIL_DA_TON_TAI`, 422 `MAT_KHAU_YEU`, 503 `QLSV_KHONG_KET_NOI` |
| PATCH | `/api/admin/users/{id}` | AD | `{dang_hoat_dong}` khóa / mở khóa — có hiệu lực ngay ở request kế tiếp (JWT cũ bị từ chối 403 `TAI_KHOAN_BI_KHOA`). Tự khóa mình → 422 `KHONG_THE_KHOA_CHINH_MINH`; 404 `TAI_KHOAN_KHONG_TON_TAI` |
| POST | `/api/admin/users/{id}/reset-password` | AD | `{mat_khau}` (quy tắc như trên) → 204 |
| GET | `/api/admin/students?q=&trang_thai=&page=&page_size=` | AD | (AD-10) Chuyển tiếp `GET /internal/students`, mỗi sinh viên thêm `tai_khoan: {id, dang_hoat_dong} \| null` |
| GET | `/api/admin/students/attention` | AD | Sinh viên cần chú ý (bổ sung 26/11/2026): chuyển tiếp `GET /internal/students/attention` của qlsv_api. Chỉ SV `dang_hoc`; lý do `{loai, muc_do (khan|chu_y), chi_tiet}`: `canh_bao_hoc_vu` (khẩn; cùng quy tắc GPA < 1,20 hoặc ≥ 2 học phần F chưa học lại), `no_hoc_phi` (cộng mọi học kỳ còn nợ; khẩn khi hạn sớm nhất đã qua theo `DEMO_NOW`, ngược lại chú ý), `chua_du_dk_tot_nghiep` (chú ý; đủ tín chỉ nhưng `du_dieu_kien = false`, kèm `ly_do_chua_du`). Trả `{tong, sinh_vien: [{ma_sv, ho_ten, lop, khoa, ly_do}]}`, nhiều lý do khẩn trước. |
| GET | `/api/admin/students/programs` | AD | Chuyển tiếp `GET /internal/programs` (cho ô chọn ngành / khóa) |
| POST | `/api/admin/students` | AD | Body như `POST /internal/students` + `cap_tai_khoan?`, `mat_khau?` → 201 `{sinh_vien, tai_khoan \| null, canh_bao}`. Khi cấp tài khoản: kiểm tra mật khẩu, mã SV / email chưa có tài khoản TRƯỚC khi ghi QLSV. Lỗi nghiệp vụ của qlsv_api chuyển nguyên văn |
| PATCH | `/api/admin/students/{ma_sv}` | AD | Chuyển tiếp `PATCH /internal/students/{ma_sv}`, rồi ĐỒNG BỘ tài khoản liên kết (`ho_ten`, `email`, `ma_khoa`) — nếu không, trợ lý lọc quy chế theo khóa cũ. Email trùng tài khoản khác → 409 `EMAIL_DA_TON_TAI` (chặn trước khi ghi QLSV) |
| GET | `/api/admin/sections?ma_hoc_ky=&q=` | AD | (AD-12, 30/11/2026) Chuyển tiếp `GET /internal/course-sections/admin` |
| GET | `/api/admin/sections/missing?ma_hoc_ky=` | AD | Chuyển tiếp `GET /internal/course-sections/missing` |
| GET | `/api/admin/sections/courses` | AD | Chuyển tiếp `GET /internal/courses` |
| POST | `/api/admin/sections` | AD | Chuyển tiếp `POST /internal/course-sections`; lỗi nghiệp vụ chuyển nguyên văn |
| PATCH | `/api/admin/sections/{ma_lop}` | AD | Chuyển tiếp `PATCH`; body rỗng → 422 `DU_LIEU_KHONG_HOP_LE` |
| DELETE | `/api/admin/sections/{ma_lop}` | AD | Chuyển tiếp `DELETE` → 204 |
| GET | `/api/admin/sections/{ma_lop}/students` | AD | Chuyển tiếp danh sách sinh viên của lớp |
| GET | `/api/admin/sections/suggest-slot?ma_hp=&ma_hoc_ky=` | AD | Chuyển tiếp gợi ý lịch trống (thiếu `ma_hp` → 422) |
| GET | `/api/admin/requests?trang_thai=&loai_don=&page=&page_size=` | AD | Duyệt đơn (23/11/2026): chuyển tiếp `GET /internal/requests` qua `QlsvDirectory` (thao tác cán bộ, không qua MCP/LLM) |
| GET | `/api/admin/knowledge` | AD | Kho hỏi đáp cán bộ (25/11/2026): `{van_ban: {id, trang_thai, so_doan, loi, updated_at} \| null, muc: [{id, cau_hoi, tra_loi, phong_ban, ma_don, tin_nhan_id, created_at, updated_at}]}` |
| POST | `/api/admin/knowledge` | AD | `{cau_hoi (10–1000), tra_loi (5–4000), phong_ban (dao_tao\|ctsv\|tai_chinh\|khac), ma_don?, tin_nhan_id?}` → 201. Có mã SV (`SV` + 5 số, hoặc 10 số bắt đầu bằng 1/2 — bổ sung 23/12/2026; có `ma_don` thì chặn cả họ tên người gửi đơn) / email / số điện thoại → 422 `CO_THONG_TIN_CA_NHAN`; `tin_nhan_id` không có → 404 `TIN_NHAN_KHONG_TON_TAI`. Sau mỗi thêm/sửa/gỡ: nhờ quy_che lập chỉ mục lại văn bản kho (`/internal/documents/{id}/index`); kho rỗng → xóa văn bản kho; quy_che không chạy → mục vẫn lưu, văn bản kho `loi` |
| PUT / DELETE | `/api/admin/knowledge/{id}` | AD | Sửa (body như POST) / gỡ (204); không có → 404 `MUC_KHO_KHONG_TON_TAI` |
| GET | `/api/admin/knowledge/gaps?ngay=30&nguon=` | AD | Lỗ hổng tri thức: `{tu, den, dem: {khong_can_cu, khong_tim_thay, hoi_can_bo, danh_gia_xau}, muc: [{nguon, thoi_gian, cau_hoi, noi_dung, ly_do, tra_loi_can_bo, tin_nhan_id, ma_don, phong_ban, trang_thai, da_vao_kho}], nguon_loi: [..]}` — `khong_can_cu`: ý giám khảo gắn không căn cứ; `khong_tim_thay`: tin nhắn có `kiem_chung.tong = 0` (đã tra cứu mà không khẳng định được gì); `hoi_can_bo`: đơn `hoi_dap` từ qlsv (lỗi → `nguon_loi: ["hoi_can_bo"]`); `danh_gia_xau`: đánh giá −1. KHÔNG trả mã SV / họ tên. `ngay` 1–365 |
| PATCH | `/api/admin/requests/{ma_don}` | AD | Body `{trang_thai, ghi_chu_xu_ly}` → chuyển tiếp `PATCH /internal/requests/{ma_don}`; lỗi 4xx của qlsv_api chuyển nguyên văn. Thiết kế: `docs/superpowers/specs/2026-11-23-duyet-don-design.md` |
| GET | `/api/admin/stats?tu=&den=` | AD | Mặc định 30 ngày gần nhất. `{tu, den, so_hoi_thoai, so_cau_hoi (không tính tin "Xác nhận:/Hủy:" do hệ thống lưu), so_danh_gia, so_huu_ich, ti_le_huu_ich, thoi_gian_phan_hoi_tb_ms, so_luot_goi_cong_cu, top_cong_cu: [{ten_cong_cu, so_lan, so_loi}], theo_ngay: [{ngay, so_cau_hoi}], cau_bi_che: [{tin_nhan_id, hoi_thoai_id, nguoi_dung, cau_hoi, cau_tra_loi, gop_y, created_at}], an_toan: {trang_thai_goi: {thanh_cong, loi, bi_tu_choi, cho_xac_nhan, da_huy}, hanh_dong: {cho, cho_bo_sung, da_xac_nhan, da_huy, het_han}, so_lan_chan_ma_sv, so_cau_kiem_chung, so_menh_de, so_co_can_cu, ti_le_co_can_cu, cau_tra_loi_theo_mo_hinh: {<mô hình>: số câu}, mo_hinh_du_phong}}`. `an_toan` (bổ sung 26/11/2026): `so_lan_chan_ma_sv` = lượt gọi mà LLM tự gửi `ma_sv`/`ma_khoa` (đã bị ghi đè, quy tắc 1); kiểm chứng cộng `tin_nhan.kiem_chung.tong`/`co_can_cu` của các câu trả lời có ít nhất một ý được chấm; `ti_le_co_can_cu` = null khi chưa có ý nào. `cau_tra_loi_theo_mo_hinh` đếm câu trả lời theo `tin_nhan.mo_hinh` (nâng cấp 13, tin cũ không tính); `mo_hinh_du_phong` = `LLM_FALLBACK_MODEL` hiện tại hoặc null. |

### OAuth cho MCP (23/11/2026, công khai, không tiền tố `/api`)

**Bảng 4.7.** API OAuth cho MCP

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/.well-known/oauth-authorization-server` | – | Metadata authorization server (RFC 8414): `issuer`, `jwks_uri`, `scopes_supported`, `token_endpoint_auth_methods_supported` |
| GET | `/.well-known/jwks.json` | – | Khóa CÔNG KHAI Ed25519 để MCP server kiểm token |
| GET | `http://127.0.0.1:<cổng MCP>/.well-known/oauth-protected-resource/mcp` | – | (Trên từng MCP server, RFC 9728) `{resource, authorization_servers, ...}`. `/mcp` thiếu hoặc sai token → 401 `THIEU_TOKEN` / `TOKEN_KHONG_HOP_LE` + `WWW-Authenticate: Bearer error="invalid_token", resource_metadata="..."` |

### Bổ sung 25/11/2026 — kho hỏi đáp
- Trích dẫn (`citations`, `tin_nhan.trich_dan`) có thêm `loai` (`quy_che`… hoặc `hoi_dap` = kho hỏi đáp
  cán bộ, không có tệp gốc; tin nhắn cũ không có → web coi là văn bản thường).
- `DELETE /api/admin/documents/{id}` với văn bản kho → 409 `VAN_BAN_KHO_HOI_DAP`; `POST .../reindex` được
  (không cần tệp); `GET /api/documents/{id}/file` → 404; tải lên không nhận loại `hoi_dap` (422).
- Kiểm chứng: giám khảo trả danh sách rỗng → `verification` với `tong = 0` (trước đây coi là lỗi, không
  có sự kiện); web không hiện nhãn cho `tong = 0`.
