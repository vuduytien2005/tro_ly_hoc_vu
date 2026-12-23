// Trạng thái hệ thống từ GET /health (không cần đăng nhập) -> thông báo thân thiện cho sinh viên.

export interface HealthResponse {
  trang_thai: string
  mcp_server: Record<string, string>
  gian_doan?: string[]
  llm_da_cau_hinh: boolean
  llm_co_khoa?: boolean | null
  che_do_trinh_bay?: boolean
}

export interface HealthNotice {
  level: 'warn' | 'error'
  title: string
  detail: string
}

/** Tên MCP server -> nhóm chức năng sinh viên hiểu được. */
export const SERVER_LABELS: Record<string, string> = {
  dao_tao: 'Đào tạo (điểm, lịch thi, đăng ký học phần)',
  ctsv: 'Công tác sinh viên (giấy xác nhận, đơn từ)',
  tai_chinh: 'Học phí',
  quy_che: 'Tra cứu quy chế',
  thu_vien: 'Thư viện (sách đang mượn, gia hạn)',
}

export function serverLabel(name: string): string {
  return SERVER_LABELS[name] ?? name
}

/**
 * `health` = null khi không gọi được /health (assistant_api tắt hoặc mất mạng).
 * Trả null khi mọi thứ bình thường -> không hiện banner.
 */
/** Thiết bị mất mạng: đứng trước mọi thông báo khác (lúc này /health cũng lỗi, nhưng lỗi là ở
 * mạng của em chứ không phải máy chủ trợ lý). */
export const OFFLINE_NOTICE: HealthNotice = {
  level: 'error',
  title: 'Thiết bị đang mất mạng',
  detail: 'Câu em đang gõ vẫn được giữ lại. Có mạng lại thì em bấm Gửi nhé.',
}

export function healthNotice(
  health: HealthResponse | null,
  online: boolean = true,
): HealthNotice | null {
  if (!online) return OFFLINE_NOTICE
  if (health == null) {
    return {
      level: 'error',
      title: 'Mất kết nối máy chủ trợ lý',
      detail:
        'Đang tự kết nối lại… Câu em đang gõ vẫn được giữ lại; kết nối được là trang tự cập nhật, không cần tải lại.',
    }
  }
  if (!health.llm_da_cau_hinh || health.llm_co_khoa === false) {
    return {
      level: 'error',
      title: 'Trợ lý chưa sẵn sàng',
      detail: 'Mô hình ngôn ngữ chưa được cấu hình đầy đủ. Vui lòng báo quản trị viên.',
    }
  }
  const down = health.gian_doan ?? []
  if (down.length > 0) {
    return {
      level: 'warn',
      title: 'Một số chức năng đang gián đoạn',
      detail: `${down.map(serverLabel).join('; ')}. Các câu hỏi khác vẫn dùng bình thường, em thử lại phần này sau ít phút nhé.`,
    }
  }
  return null
}

/**
 * Banner ở trang quản trị: chỉ báo mất mạng / mất kết nối máy chủ (chi tiết từng MCP server đã có
 * ở trang Tổng quan). Lời lẽ trung tính, không xưng "em" như phía sinh viên.
 */
export function adminConnectionNotice(
  health: HealthResponse | null,
  online: boolean = true,
): HealthNotice | null {
  if (!online) {
    return {
      level: 'error',
      title: 'Thiết bị đang mất mạng',
      detail: 'Dữ liệu trên trang có thể chưa cập nhật; có mạng lại trang sẽ tự tải lại.',
    }
  }
  if (health == null) {
    return {
      level: 'error',
      title: 'Mất kết nối máy chủ trợ lý',
      detail:
        'Đang tự kết nối lại… Kết nối được là trang tự cập nhật. Nếu kéo dài, kiểm tra cửa sổ run_all.ps1 -Watch hoặc chạy lại run_all.ps1.',
    }
  }
  return null
}

/** Chu kỳ đọc /health: bình thường 30 giây; mất kết nối thì 5 giây để sống lại nhanh. */
export const HEALTH_POLL_MS = 30_000
export const HEALTH_RECONNECT_POLL_MS = 5_000

export function healthPollMs(health: HealthResponse | null | undefined): number {
  return health === null ? HEALTH_RECONNECT_POLL_MS : HEALTH_POLL_MS
}

/**
 * Vừa nối lại được máy chủ (lần trước null, lần này có dữ liệu) -> trang nên tải lại dữ liệu.
 * `previous` = undefined (chưa đọc lần nào) không tính là "vừa nối lại".
 */
export function justReconnected(
  previous: HealthResponse | null | undefined,
  current: HealthResponse | null | undefined,
): boolean {
  return previous === null && current != null
}

export async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const response = await fetch('/health', { cache: 'no-store' })
    if (!response.ok) return null
    return (await response.json()) as HealthResponse
  } catch {
    return null
  }
}

/** Lỗi khiến sinh viên nên bấm "Thử lại" (không phải lỗi do yêu cầu sai / không có quyền). */
export function isRetryable(code: string | undefined, status?: number): boolean {
  if (status != null && status >= 500) return true
  // GUI_QUA_NHANH (429, giới hạn tin nhắn mỗi phút): đợi chút rồi bấm "Thử lại" là gửi được
  return ['LOI_MO_HINH_NGON_NGU', 'LOI_HE_THONG', 'MAT_KET_NOI', 'GUI_QUA_NHANH'].includes(
    code ?? '',
  )
}
