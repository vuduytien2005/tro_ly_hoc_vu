-- =====================================================================
-- 14_lop_bo_sung_hk2.sql — (TÙY CHỌN) mở sẵn lớp các môn cơ sở ở HK2 2026-2027 cho "tlhv_qlsv".
-- Bổ sung 30/11/2026. Lý do: sinh viên mới thêm ở trang "Sinh viên (QLSV)" (vd HTTT K23, chưa có
-- điểm) đăng ký môn thì "không có môn": IT001, IS101 không có lớp ở học kỳ đang mở đăng ký, nên
-- các môn sau bị chặn dây chuyền vì tiên quyết (IT001 → IT004 → IS201 → IS204, IS101 → IS102).
-- Hai lớp dưới đây đúng là hai lớp đã mở qua trang "Lớp học phần" (AD-12) khi sửa lỗi đó.
--
-- KHÔNG chạy mặc định: 11_bo_sung_du_lieu_demo.sql giữ nguyên lịch mở lớp HK2 của học phần cũ
-- để các kịch bản thực nghiệm TN3/TN4 (Chương 4) đúng như đã báo cáo. Chạy khi demo bằng:
--   .\scripts\reset_demo.ps1 -LopBoSung
-- Trước khi chạy lại TN3/TN4: reset KHÔNG có -LopBoSung (hoặc đóng hai lớp này ở trang Lớp học phần).
-- Chạy sau 03 + 11 + 12; chạy lại an toàn (đã có mã lớp thì bỏ qua).
-- =====================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO
USE tlhv_qlsv;
GO
DECLARE @hk INT = (SELECT id FROM hoc_ky WHERE ma_hoc_ky = N'2026-2027-HK2');
IF @hk IS NULL
BEGIN
    RAISERROR (N'Chưa có học kỳ 2026-2027-HK2: chạy 03_qlsv_seed.sql trước.', 16, 1);
    RETURN;
END;

INSERT INTO lop_hoc_phan (ma_lop, hoc_phan_id, hoc_ky_id, giang_vien, si_so_toi_da, thu, tiet_bat_dau, tiet_ket_thuc, phong)
SELECT v.ma_lop, hp.id, @hk, v.giang_vien, v.si_so, v.thu, v.bd, v.kt, v.phong
FROM (VALUES
    (N'IT001.01', N'IT001', N'ThS. Lâm Văn Đức', 60, 2, 1, 3, N'C1.101'),
    (N'IS101.01', N'IS101', N'TS. Kiều Anh Tú',  60, 3, 1, 3, N'C1.101')
) AS v (ma_lop, ma_hp, giang_vien, si_so, thu, bd, kt, phong)
JOIN hoc_phan hp ON hp.ma_hp = v.ma_hp
WHERE NOT EXISTS (SELECT 1 FROM lop_hoc_phan l WHERE l.ma_lop = v.ma_lop);

DECLARE @n INT = (SELECT COUNT(*) FROM lop_hoc_phan WHERE ma_lop IN (N'IT001.01', N'IS101.01'));
PRINT N'14_lop_bo_sung_hk2: đã có ' + CAST(@n AS NVARCHAR(10)) + N'/2 lớp bổ sung.';
GO
