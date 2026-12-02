-- =====================================================================
-- 16_nang_cap_xac_nhan_dang_ky.sql — Nâng cấp CSDL ĐÃ CÓ (không mất dữ liệu), 02/12/2026.
-- Luồng "Xác nhận kết quả đăng ký" như cổng sinh viên HUNRE (student.hunre.edu.vn): mỗi học kỳ
-- nhà trường tự xếp lớp các học phần cho sinh viên; sinh viên chỉ bấm "Xác nhận kết quả đăng ký"
-- (từng lớp hoặc tất cả) và tự đăng ký lớp Giáo dục thể chất. Luồng sinh viên tự đăng ký cũ
-- GIỮ NGUYÊN (không chặn) để hệ thống dùng được cho các trường cho sinh viên tự đăng ký.
--
-- tlhv_qlsv:
--   * dang_ky_hoc_phan.nguon        : 'sinh_vien' (tự đăng ký, mặc định) | 'nha_truong' (trường xếp)
--   * dang_ky_hoc_phan.xac_nhan_luc : lúc sinh viên xác nhận lớp trường xếp; NULL = chưa xác nhận
--     (bản ghi 'sinh_vien' không cần xác nhận, luôn NULL)
--   * Dữ liệu HUNRE (chỉ khi đã chạy 12): trường xếp sẵn 3 học phần bắt buộc học kỳ 6 (HK2
--     2026-2027) cho 3 sinh viên K24, CHƯA xác nhận; lớp HK1 của K26 (trường đăng ký mặc định)
--     ghi lại là 'nha_truong', đã xác nhận. Thêm 2 lớp Giáo dục thể chất HK2 để sinh viên tự đăng ký.
--     Mã học phần, giảng viên, lịch GDTC là MÔ PHỎNG.
-- tlhv_assistant:
--   * cong_cu: confirm_registration_results (server dao_tao, ghi, cần xác nhận).
--
-- Không đụng dữ liệu sinh viên cũ (SV22001...), nên kịch bản TN3/TN4 (Chương 4) không đổi.
-- Máy cài mới (01 + 04) đã có cột và công cụ; chạy lại script này nhiều lần vẫn an toàn.
-- =====================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO
USE tlhv_qlsv;
GO
IF COL_LENGTH(N'dbo.dang_ky_hoc_phan', N'nguon') IS NULL
    ALTER TABLE dbo.dang_ky_hoc_phan ADD nguon NVARCHAR(20) NOT NULL
        CONSTRAINT df_dk_nguon DEFAULT N'sinh_vien'
        CONSTRAINT chk_dk_nguon CHECK (nguon IN (N'sinh_vien', N'nha_truong'));
GO
IF COL_LENGTH(N'dbo.dang_ky_hoc_phan', N'xac_nhan_luc') IS NULL
    ALTER TABLE dbo.dang_ky_hoc_phan ADD xac_nhan_luc DATETIME2(0) NULL;
GO

-- ----- Dữ liệu HUNRE (bỏ qua nếu chưa chạy 12_du_lieu_mo_phong_hunre.sql) -----
IF NOT EXISTS (SELECT 1 FROM sinh_vien WHERE ma_sv = N'2411100101')
BEGIN
    PRINT N'Chưa có dữ liệu HUNRE (12_du_lieu_mo_phong_hunre.sql) -> chỉ nâng cấp cấu trúc.';
    SET NOEXEC ON;
END;
GO
BEGIN TRANSACTION;

-- Giáo dục thể chất: học phần điều kiện, không tính vào 122 tín chỉ của chương trình (mô phỏng)
INSERT INTO hoc_phan (ma_hp, ten_hp, so_tin_chi)
SELECT v.ma_hp, v.ten_hp, v.tc FROM (VALUES
  (N'GDTC105', N'Giáo dục thể chất - Bóng chuyền', 1),
  (N'GDTC106', N'Giáo dục thể chất - Cầu lông', 1)
) AS v (ma_hp, ten_hp, tc)
WHERE NOT EXISTS (SELECT 1 FROM hoc_phan h WHERE h.ma_hp = v.ma_hp);

INSERT INTO lop_hoc_phan (ma_lop, hoc_phan_id, hoc_ky_id, giang_vien, si_so_toi_da, thu, tiet_bat_dau, tiet_ket_thuc, phong)
SELECT v.ma_lop, hp.id, hk.id, v.gv, v.si_so, v.thu, v.bd, v.kt, v.phong FROM (VALUES
  (N'GDTC105.01', N'GDTC105', N'2026-2027-HK2', N'ThS. Lê Văn Cường', 50, 7, 6, 7, N'NHA.TC1'),
  (N'GDTC106.01', N'GDTC106', N'2026-2027-HK2', N'ThS. Phạm Thu Hằng', 40, 7, 8, 9, N'NHA.TC2')
) AS v (ma_lop, ma_hp, ma_hk, gv, si_so, thu, bd, kt, phong)
JOIN hoc_phan hp ON hp.ma_hp = v.ma_hp JOIN hoc_ky hk ON hk.ma_hoc_ky = v.ma_hk
WHERE NOT EXISTS (SELECT 1 FROM lop_hoc_phan l WHERE l.ma_lop = v.ma_lop);

-- HK2 2026-2027: trường xếp 3 học phần bắt buộc học kỳ 6 (8 tín chỉ, không trùng lịch), CHƯA xác
-- nhận. Thu Hà đã tự đăng ký trước MTCM126.01, MTQT103.01 (dữ liệu 12) -> chỉ thêm MTCM117.02.
INSERT INTO dang_ky_hoc_phan (sinh_vien_id, lop_hoc_phan_id, trang_thai, thoi_gian_dang_ky, nguon)
SELECT sv.id, l.id, N'da_dang_ky', N'2026-11-15T08:00:00', N'nha_truong' FROM (VALUES
  (N'2411100101', N'MTCM117.02'),
  (N'2411100102', N'MTCM126.01'),
  (N'2411100102', N'MTQT103.01'),
  (N'2411100102', N'MTCM117.02'),
  (N'2411100103', N'MTCM126.01'),
  (N'2411100103', N'MTQT103.01'),
  (N'2411100103', N'MTCM117.02')
) AS v (ma_sv, ma_lop)
JOIN sinh_vien sv ON sv.ma_sv = v.ma_sv JOIN lop_hoc_phan l ON l.ma_lop = v.ma_lop
WHERE NOT EXISTS (
  SELECT 1 FROM dang_ky_hoc_phan d WHERE d.sinh_vien_id = sv.id AND d.lop_hoc_phan_id = l.id
);

-- HK1 2026-2027 của tân sinh viên K26: trường đăng ký mặc định, các em đã xác nhận đầu kỳ
UPDATE d SET d.nguon = N'nha_truong', d.xac_nhan_luc = N'2026-08-28T20:00:00'
FROM dang_ky_hoc_phan d
JOIN sinh_vien sv ON sv.id = d.sinh_vien_id
JOIN lop_hoc_phan l ON l.id = d.lop_hoc_phan_id
JOIN hoc_ky hk ON hk.id = l.hoc_ky_id
WHERE sv.ma_sv IN (N'2611100105', N'2611100117') AND hk.ma_hoc_ky = N'2026-2027-HK1'
  AND d.nguon = N'sinh_vien';

COMMIT TRANSACTION;
GO
SET NOEXEC OFF;
GO

-- ----- Công cụ MCP mới -----
USE tlhv_assistant;
GO
INSERT INTO cong_cu (mcp_server_id, ten, mo_ta, muc_rui_ro, can_xac_nhan, bat)
SELECT s.id, N'confirm_registration_results', N'Xác nhận kết quả đăng ký lớp do trường xếp',
       N'ghi', 1, 1
FROM mcp_server AS s
WHERE s.ten = N'dao_tao'
  AND NOT EXISTS (
    SELECT 1 FROM cong_cu AS c WHERE c.mcp_server_id = s.id AND c.ten = N'confirm_registration_results'
  );
GO
SELECT sv.ma_sv, l.ma_lop, d.nguon, d.xac_nhan_luc
FROM tlhv_qlsv.dbo.dang_ky_hoc_phan d
JOIN tlhv_qlsv.dbo.sinh_vien sv ON sv.id = d.sinh_vien_id
JOIN tlhv_qlsv.dbo.lop_hoc_phan l ON l.id = d.lop_hoc_phan_id
WHERE d.nguon = N'nha_truong' AND l.ma_lop NOT LIKE N'%.K26' AND sv.ma_sv LIKE N'2411%'
ORDER BY sv.ma_sv, l.ma_lop;
SELECT ten, muc_rui_ro, can_xac_nhan, bat FROM cong_cu WHERE ten = N'confirm_registration_results';
GO
