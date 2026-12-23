# Bản xuất để nộp và bảo vệ

| Tệp | Là gì | Tạo lại bằng |
|---|---|---|
| `khoa_luan.docx` | Khóa luận ghép từ `docs/phan-dau-…`, `chuong-1…4`, `ket-luan`, `tai-lieu-tham-khao`, `phu-luc` | `tao_word.py`, rồi `cap_nhat_muc_luc.ps1` |
| `slide_bao_ve.pptx` | Slide 10 phút (1–11) và slide dự bị (12–19), có ghi chú diễn giả | `tao_slide.cjs` |
| `so_tay.docx` | Sổ tay cài đặt và sử dụng, từ `docs/so-tay.md` | `tao_word.py --so-tay` |
| `poster.pptx`, `poster.pdf` | Poster A3 dọc tóm tắt đề tài | `tao_poster.cjs`, rồi xuất PDF từ PowerPoint |
| `to_tom_tat.pptx`, `to_tom_tat.pdf` | Tờ A4 hai mặt phát cho hội đồng | `tao_to_tom_tat.cjs`, rồi xuất PDF từ PowerPoint |
| `hinh/` | Ảnh sơ đồ mermaid, biểu đồ Chương 4, công thức | `dung_hinh.mjs` (khi sửa sơ đồ hoặc công thức) |
| `anh_demo/` | Ảnh chụp 6 bước demo ngày 23/12/2026 | chụp lại bằng tay |

**Chạy lại sẽ ghi đè.** Khi nội dung còn đổi: sửa `docs/*.md` rồi tạo lại. Khi đã chốt nội dung: chép tệp Word ra
tên khác rồi chỉnh theo mẫu của khoa, không chạy lại nữa.

```powershell
cd backend
.venv\Scripts\python.exe ..\docs\xuat_ban\tao_word.py
..\docs\xuat_ban\cap_nhat_muc_luc.ps1 ..\docs\xuat_ban\khoa_luan.docx      # thêm -Pdf để xuất PDF
```

Chỗ tô vàng trong Word là chỗ còn phải điền: bìa, lời cảm ơn, giảng viên hướng dẫn, [Chờ chấm tay], [Chờ TN7], `[…]`.
