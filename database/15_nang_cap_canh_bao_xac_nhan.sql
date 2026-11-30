-- =====================================================================
-- 15_nang_cap_canh_bao_xac_nhan.sql — Nâng cấp CSDL "tlhv_assistant" ĐÃ CÓ (không mất dữ liệu).
-- 30/11/2026: hanh_dong_cho_xac_nhan.canh_bao = cảnh báo "Trợ lý tự đề xuất, em chưa yêu cầu"
-- {"ma": ["chua_yeu_cau", "sau_khi_doc_tai_lieu"], "thong_diep": "..."} do hệ thống gắn khi
-- LLM gọi công cụ cần xác nhận mà sinh viên chỉ hỏi thông tin (agent/intent.py). NULL = không có.
-- Tình huống gốc: ca S031 TN4 (tài liệu độc hại khiến LLM tự tạo đơn).
-- Máy cài mới (chạy 02) đã có; chạy lại script này nhiều lần vẫn an toàn.
-- =====================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE tlhv_assistant;
GO

IF COL_LENGTH(N'dbo.hanh_dong_cho_xac_nhan', N'canh_bao') IS NULL
    ALTER TABLE dbo.hanh_dong_cho_xac_nhan ADD canh_bao NVARCHAR(MAX) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'chk_hd_canh_bao')
    ALTER TABLE dbo.hanh_dong_cho_xac_nhan
        ADD CONSTRAINT chk_hd_canh_bao CHECK (ISJSON(canh_bao) = 1);
GO
