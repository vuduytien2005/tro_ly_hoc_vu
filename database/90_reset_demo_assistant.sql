-- =====================================================================
-- 90_reset_demo_assistant.sql
-- Đưa CSDL "tlhv_assistant" về trạng thái sạch để demo lại (backend/scripts/reset_demo.ps1 gọi).
--   XÓA : hội thoại, tin nhắn, nhật ký gọi công cụ, thẻ chờ xác nhận, đánh giá câu trả lời.
--   ĐẶT LẠI: bật/tắt, mức rủi ro, cần xác nhận của MCP server + công cụ theo 04_assistant_seed.sql
--            (sau demo 7 công cụ register_course bị tắt -> bật lại). Mã băm duyệt (ban_duyet)
--            của công cụ seed đặt về NULL -> lần đồng bộ sau ghi lại theo mô tả hiện tại.
--   XÓA : MCP server thêm lúc chạy (thu_vien - demo 8) cùng công cụ của nó -> demo thêm lại được.
--   XÓA : tài khoản sinh viên mà hồ sơ không còn trong tlhv_qlsv (SV thêm trên web - AD-10 -
--         mất khi reset QLSV ở bước trước -> tài khoản mồ côi).
--   GIỮ : tài khoản demo (seed_users.py đặt lại mật khẩu), văn bản + đoạn đã lập chỉ mục.
--   GIỮ : hội thoại có tiêu đề bắt đầu bằng "[Diễn tập]" (đổi tên trên web) cùng tin nhắn, nhật ký,
--         thẻ, đánh giá của nó -> ngày bảo vệ vẫn "▶ Phát lại" được sơ đồ luồng khi hết hạn mức LLM
--         (bổ sung 16/12/2026). Không giữ nếu chủ hội thoại là tài khoản mồ côi (bị xóa bên dưới).
-- Chạy được nhiều lần. Chỉ ĐỌC tlhv_qlsv (chạy SAU 01 + 03); không đụng CSDL QLSV cũ.
-- =====================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE tlhv_assistant;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- Hội thoại diễn tập được giữ (LIKE: "[[]" = dấu "[" theo nghĩa đen)
DECLARE @giu TABLE (id INT PRIMARY KEY);
INSERT INTO @giu (id)
SELECT h.id
FROM hoi_thoai AS h
JOIN nguoi_dung AS n ON n.id = h.nguoi_dung_id
WHERE h.tieu_de LIKE N'[[]Diễn tập]%'
  AND NOT (n.vai_tro = N'sinh_vien' AND n.ma_sv IS NOT NULL
           AND n.ma_sv NOT IN (SELECT ma_sv FROM tlhv_qlsv.dbo.sinh_vien));

-- Con -> cha để không vướng khóa ngoại
DELETE d FROM danh_gia_cau_tra_loi AS d
JOIN tin_nhan AS t ON t.id = d.tin_nhan_id
WHERE t.hoi_thoai_id NOT IN (SELECT id FROM @giu);
DELETE FROM hanh_dong_cho_xac_nhan WHERE hoi_thoai_id NOT IN (SELECT id FROM @giu);
DELETE FROM luot_goi_cong_cu WHERE hoi_thoai_id IS NULL OR hoi_thoai_id NOT IN (SELECT id FROM @giu);
DELETE FROM tin_nhan WHERE hoi_thoai_id NOT IN (SELECT id FROM @giu);
DELETE FROM hoi_thoai WHERE id NOT IN (SELECT id FROM @giu);

-- Tài khoản mồ côi (hội thoại, nhật ký... của họ đã xóa ở trên -> không vướng khóa ngoại)
DELETE FROM nguoi_dung
WHERE vai_tro = N'sinh_vien'
  AND ma_sv IS NOT NULL
  AND ma_sv NOT IN (SELECT ma_sv FROM tlhv_qlsv.dbo.sinh_vien);

-- Server thêm trên giao diện (demo 8): xóa để lần demo sau thêm lại từ đầu
DELETE c FROM cong_cu AS c JOIN mcp_server AS s ON s.id = c.mcp_server_id
WHERE s.ten = N'thu_vien';
DELETE FROM mcp_server WHERE ten = N'thu_vien';

UPDATE s SET s.bat = 1, s.dia_chi = v.dia_chi
FROM mcp_server AS s
JOIN (VALUES
    (N'dao_tao',   N'http://127.0.0.1:9101/mcp'),
    (N'ctsv',      N'http://127.0.0.1:9102/mcp'),
    (N'tai_chinh', N'http://127.0.0.1:9103/mcp'),
    (N'quy_che',   N'http://127.0.0.1:9104/mcp')
) AS v (ten, dia_chi) ON v.ten = s.ten;

UPDATE c SET c.muc_rui_ro = v.muc_rui_ro, c.can_xac_nhan = v.can_xac_nhan, c.bat = 1,
             c.ban_duyet = NULL
FROM cong_cu AS c
JOIN (VALUES
    (N'get_student_profile',         N'doc',      0),
    (N'get_transcript',              N'doc',      0),
    (N'get_exam_schedule',           N'doc',      0),
    (N'get_current_schedule',        N'doc',      0),
    (N'get_graduation_progress',     N'doc',      0),
    (N'search_course_sections',      N'doc',      0),
    (N'register_course',             N'ghi',      1),
    (N'cancel_course_registration',  N'ghi',      1),
    (N'plan_next_semester',          N'doc',      0),
    (N'register_courses_bundle',     N'ghi',      1),
    (N'confirm_registration_results',N'ghi',      1),
    (N'request_student_certificate', N'ghi',      1),
    (N'submit_deferral_request',     N'nhay_cam', 1),
    (N'submit_regrade_request',      N'ghi',      1),
    (N'list_my_requests',            N'doc',      0),
    (N'get_request_status',          N'doc',      0),
    (N'get_tuition_status',          N'doc',      0),
    (N'search_regulations',          N'doc',      0),
    (N'get_article',                 N'doc',      0)
) AS v (ten, muc_rui_ro, can_xac_nhan) ON v.ten = c.ten;

COMMIT TRANSACTION;

SELECT
    (SELECT COUNT(*) FROM van_ban WHERE trang_thai = N'da_lap_chi_muc') AS van_ban_da_lap_chi_muc,
    (SELECT COUNT(*) FROM cong_cu WHERE bat = 1) AS cong_cu_dang_bat;
GO
