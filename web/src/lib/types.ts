import type { FormSchema } from './elicitation'

// Kiểu dữ liệu khớp docs/04-api.md (assistant_api).

export type Role = 'sinh_vien' | 'admin'

export interface User {
  id: number
  email: string
  ho_ten: string
  vai_tro: Role
  ma_sv: string | null
  ma_khoa: string | null
}

export interface LoginResponse {
  access_token: string
  token_type: string
  het_han_luc: string
  nguoi_dung: User
}

export interface Conversation {
  id: number
  tieu_de: string
  kenh: string
  created_at: string
  updated_at: string
}

export interface Citation {
  so: number
  doan_id: number | null
  van_ban_id: number | null
  van_ban: string | null
  phien_ban: string | null
  /** hoi_dap = kho hỏi đáp cán bộ (không có tệp gốc); tin nhắn cũ không có trường này. */
  loai?: string | null
  dieu: string | null
  khoan: string | null
  trang: number | null
  trich_doan: string | null
}

/** Kết quả LLM giám khảo kiểm chứng câu trả lời quy chế (agent/verifier.py). */
export interface VerifiedClaim {
  cau: string
  ket_luan: 'co_can_cu' | 'khong_co_can_cu'
  doan: number[]
  ly_do: string
}

export interface Verification {
  tong: number
  co_can_cu: number
  y: VerifiedClaim[]
  mo_hinh: string
  thoi_gian_ms: number
}

export interface Message {
  id: number
  vai_tro: 'user' | 'assistant'
  noi_dung: string
  trich_dan: Citation[] | null
  kiem_chung?: Verification | null
  danh_gia: 1 | -1 | null
  created_at: string
}

export interface PendingAction {
  ma: string
  ten_cong_cu: string
  mo_ta: string
  het_han_luc: string
  /** MCP elicitation: server cần sinh viên điền thêm biểu mẫu sau khi bấm Xác nhận. */
  bo_sung?: { thong_diep: string; schema: FormSchema } | null
  /** Hệ thống gắn khi sinh viên chỉ hỏi thông tin mà trợ lý tự đề xuất thao tác (agent/intent.py). */
  canh_bao?: { ma: string[]; thong_diep: string } | null
}

export interface MessagesResponse {
  tin_nhan: Message[]
  hanh_dong_cho_xac_nhan: PendingAction[]
  /** Gợi ý câu hỏi tiếp theo cho câu trả lời cuối (chọn theo công cụ vừa dùng). */
  goi_y?: string[]
}

// ----- Sự kiện SSE (docs/02 mục 5) -----
export type AgentEvent =
  | { event: 'token'; data: { text: string } }
  /** Đoạn chữ vừa truyền là JSON (mô hình viết lời gọi công cụ thành chữ) -> xóa, chờ phần sau */
  | { event: 'reset_text'; data: Record<string, never> }
  | { event: 'tool_start'; data: { ten: string; nhan: string; server?: string } }
  | { event: 'tool_end'; data: { ten: string; trang_thai: string } }
  | { event: 'citations'; data: Citation[] }
  | { event: 'verifying'; data: Record<string, never> }
  | { event: 'verification'; data: Verification }
  | { event: 'pending_action'; data: PendingAction }
  | { event: 'done'; data: { tin_nhan_id: number } }
  | { event: 'error'; data: { detail: string; code: string } }
  /** Đã chuyển sang mô hình dự phòng (mô hình chính hết hạn mức / quá tải) — chỉ để báo. */
  | { event: 'notice'; data: { text: string; code: string } }

// ----- Thủ tục của em -----
export interface RequestSummary {
  ma_don: string
  loai_don: string
  trang_thai: string
  ma_trang_thai: string
  tao_boi: string
  ngay_tao: string
  ngay_cap_nhat?: string
  /** Lớp đã có chỗ theo đề nghị của em (chưa đăng ký lớp đó). */
  lop_da_mo?: string
}

export interface RequestListResponse {
  don: RequestSummary[]
  thong_bao: string
}

export interface RequestDetail {
  ma_don: string
  loai_don: string
  noi_dung: Record<string, unknown>
  trang_thai: string
  ma_trang_thai: string
  tao_boi: string
  ghi_chu_xu_ly: string | null
  /** Mã loại đơn (vd 'hoi_dap' = câu hỏi gửi cán bộ). */
  ma_loai_don?: string
  ngay_tao: string
  cap_nhat_luc: string
  thong_bao: string
}

// ----- Chế độ trình bày: GET /api/conversations/{id}/trace -----
export interface TraceStep {
  id: number
  thoi_diem: string
  ten_cong_cu: string
  nhan: string
  mcp_server: string
  tham_so_llm: Record<string, unknown> | null // null = hệ thống tự gọi
  tham_so_he_thong_dien: Record<string, unknown>
  trang_thai: string
  ly_do: string | null
  thoi_gian_ms: number | null
  /** search_regulations: câu hệ thống đã viết lại để tra cứu (null = tìm bằng câu LLM gửi). */
  cau_hoi_tra_cuu?: string | null
  /** Claim token OAuth đã cấp cho lượt này (không có chuỗi token); null = server không được gọi. */
  token?: TraceToken | null
  /** search_regulations: các đoạn tìm được (chỉ tóm tắt); null = không phải tra cứu. */
  doan?: TracePassage[] | null
  /** Công cụ cần xác nhận: trạng thái thẻ + tin "Xác nhận:"/"Hủy:" (null = chưa bấm). Lượt này
   *  có mặt ở CẢ câu gốc (chờ) và câu của tin đó (thực thi / hủy). */
  xac_nhan?: { trang_thai: string; tin_nhan_id: number | null } | null
}

export interface TraceToken {
  che_do: 'oauth' | 'token'
  aud: string | null
  scope: string | null
  sub: string | null
  song_giay: number | null
}

export interface TracePassage {
  so: number | null
  van_ban: string | null
  phien_ban: string | null
  loai: string | null
  dieu: string | null
  khoan: string | null
  trang: number | null
  boc_tai_lieu: boolean
}

export interface ToolsOffered {
  dua: { ten: string; server: string; tham_so_an: string[] }[]
  bi_loai: { ten: string; server: string; ly_do: 'tat' | 'khong_cung_cap' | string }[]
}

export interface TraceQuestion {
  tin_nhan_id: number
  noi_dung: string
  thoi_diem: string
  /** null = tin cũ (trước nâng cấp 17). */
  cong_cu_dua_llm: ToolsOffered | null
  luot_goi_ids: number[]
  tra_loi: {
    tin_nhan_id: number
    thoi_gian_ms: number | null
    so_token_vao: number | null
    so_token_ra: number | null
    mo_hinh: string | null
    kiem_chung: Verification | null
  } | null
}

export interface TraceResponse {
  luot_goi: TraceStep[]
  /** Gom theo câu hỏi sinh viên (thiếu ở backend cũ). */
  cau_hoi?: TraceQuestion[]
}

// ---- Nhắc việc (/api/my/reminders) ----
export interface Reminder {
  loai: 'hoc_phi' | 'lich_thi' | 'sach' | 'don'
  muc_do: 'khan' | 'sap_toi'
  tieu_de: string
  chi_tiet: string
  han: string
  con_ngay: number
  cau_hoi: string
}

export interface RemindersResponse {
  ngay: string
  nhac_viec: Reminder[]
  nguon_loi: string[]
}

/** Kết quả tìm trong nội dung tin nhắn (GET /api/conversations/search); trích = truoc+khop+sau. */
export interface SearchHit {
  hoi_thoai_id: number
  tieu_de: string
  tin_nhan_id: number
  vai_tro: 'user' | 'assistant'
  truoc: string
  khop: string
  sau: string
  created_at: string
}
