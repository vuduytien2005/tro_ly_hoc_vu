-- =====================================================================
-- 17_nang_cap_cong_cu_dua_llm.sql — Nâng cấp CSDL ĐÃ CÓ (không mất dữ liệu), 16/12/2026.
-- Bảng "Bên trong Agent" (chế độ trình bày) hiện danh sách công cụ đã đưa cho LLM ở MỖI câu hỏi:
--   * tin_nhan.cong_cu_dua_llm (JSON, chỉ ghi ở tin vai_tro 'user'):
--     {"dua": [{"ten","server","tham_so_an":[...]}], "bi_loai": [{"ten","server","ly_do"}]}
--     ly_do: 'tat' (công cụ/server tắt) | 'khong_cung_cap' (server hiện không có công cụ này).
--   NULL = tin cũ (trước nâng cấp) hoặc không phải tin sinh viên.
-- Máy cài mới (02) đã có cột; chạy lại script này nhiều lần vẫn an toàn.
-- =====================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO
USE tlhv_assistant;
GO
IF COL_LENGTH(N'dbo.tin_nhan', N'cong_cu_dua_llm') IS NULL
    ALTER TABLE dbo.tin_nhan ADD cong_cu_dua_llm NVARCHAR(MAX) NULL
        CONSTRAINT chk_tn_cong_cu_dua_llm CHECK (ISJSON(cong_cu_dua_llm) = 1);
GO
PRINT N'Nâng cấp 17: đã có cột tin_nhan.cong_cu_dua_llm.';
GO
