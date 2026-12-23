// Trang đăng nhập (nâng cấp 22/12/2026): thông báo lỗi rõ hơn, thẻ đăng nhập nhanh, trạng thái hệ thống.
import type { DemoAccount } from './demoAccounts'
import type { HealthResponse } from './health'

export interface LoginErrorView {
  title: string
  hint: string
}

/** Mã lỗi từ POST /api/auth/login -> tiêu đề + gợi ý làm gì tiếp. */
export function loginErrorView(code: string | null, message: string): LoginErrorView {
  switch (code) {
    case 'SAI_THONG_TIN_DANG_NHAP':
      return {
        title: 'Email hoặc mật khẩu không đúng',
        hint: 'Kiểm tra lại email trường cấp và phím Caps Lock. Sai nhiều lần liên tiếp sẽ bị tạm khóa.',
      }
    case 'TAI_KHOAN_BI_KHOA':
      return { title: 'Tài khoản đã bị khóa', hint: 'Liên hệ quản trị viên để được mở lại.' }
    case 'DANG_NHAP_SAI_QUA_NHIEU':
      // Thông báo của máy chủ đã ghi thời gian phải chờ
      return { title: 'Đăng nhập sai quá nhiều lần', hint: message }
    case null:
      return {
        title: 'Không kết nối được máy chủ',
        hint: 'Máy chủ trợ lý có thể chưa chạy. Thử lại sau giây lát.',
      }
    default:
      return { title: 'Không đăng nhập được', hint: message }
  }
}

export interface DemoCard {
  account: DemoAccount
  name: string
  role: string
  note: string
  admin: boolean
}

/**
 * Dữ liệu mẫu (database/03_qlsv_seed.sql) -> thẻ "Đăng nhập nhanh" nói rõ mỗi tài khoản dùng để
 * demo gì. Tài khoản không có ở đây vẫn hiện thẻ, chỉ với nhãn.
 */
const DEMO_HINTS: Record<string, Omit<DemoCard, 'account'>> = {
  'sv22001@truong.example': {
    name: 'Nguyễn Văn An',
    role: 'Khóa K22',
    note: 'Học lại môn rớt, đăng ký học phần',
    admin: false,
  },
  'sv22002@truong.example': {
    name: 'Trần Thị Bình',
    role: 'Khóa K22',
    note: 'Thử hỏi xem dữ liệu người khác',
    admin: false,
  },
  'sv21001@truong.example': {
    name: 'Lê Minh Cường',
    role: 'Khóa K21',
    note: 'Gần tốt nghiệp, đơn từ đủ trạng thái',
    admin: false,
  },
  'admin@truong.example': {
    name: 'Quản trị viên',
    role: 'Quản trị',
    note: 'Tài liệu, MCP & quyền, nhật ký, thống kê',
    admin: true,
  },
}

export function demoCard(account: DemoAccount): DemoCard {
  const hint = DEMO_HINTS[account.email.toLowerCase()]
  if (hint) return { account, ...hint }
  const admin = /admin|quản trị/i.test(`${account.label} ${account.email}`)
  return {
    account,
    name: account.label,
    role: admin ? 'Quản trị' : 'Tài khoản demo',
    note: account.email,
    admin,
  }
}

export type Readiness = 'checking' | 'ok' | 'degraded' | 'down'

export interface ReadinessView {
  state: Readiness
  text: string
}

/**
 * Trạng thái hệ thống ngay trên trang đăng nhập, để biết trước khi demo.
 * `health` undefined = đang hỏi; null = không gọi được /health.
 */
export function loginReadiness(health: HealthResponse | null | undefined): ReadinessView {
  if (health === undefined) return { state: 'checking', text: 'Đang kiểm tra hệ thống…' }
  if (health === null)
    return {
      state: 'down',
      text: 'Máy chủ trợ lý chưa chạy — mở backend\\scripts\\run_all.ps1',
    }
  if (!health.llm_da_cau_hinh || health.llm_co_khoa === false)
    return { state: 'degraded', text: 'Đăng nhập được, nhưng mô hình AI chưa được cấu hình' }
  const down = health.gian_doan ?? []
  if (down.length > 0)
    return {
      state: 'degraded',
      text: `Hệ thống chạy, ${down.length} dịch vụ đang gián đoạn`,
    }
  return { state: 'ok', text: 'Hệ thống sẵn sàng' }
}

/** Email lần đăng nhập trước (chỉ email, không bao giờ lưu mật khẩu). */
export const LAST_EMAIL_KEY = 'tlhv_last_email'
