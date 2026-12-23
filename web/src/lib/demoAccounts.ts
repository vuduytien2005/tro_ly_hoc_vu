// Đăng nhập nhanh khi demo: danh sách tài khoản lấy từ biến VITE_DEMO_ACCOUNTS trong .env gốc dự án
// ("Nhãn|email|mật khẩu;..."). Không đặt -> không có nút. KHÔNG ghi mật khẩu trong code; biến này
// nằm trong bản build nên chỉ đặt trên máy demo. Bấm nút chỉ điền form rồi gọi API đăng nhập thường.

export interface DemoAccount {
  label: string
  email: string
  password: string
}

export function parseDemoAccounts(raw: string | undefined): DemoAccount[] {
  if (!raw) return []
  return raw.split(';').flatMap((item) => {
    const [label, email, ...rest] = item.split('|').map((part) => part.trim())
    const password = rest.join('|')
    return label && email && password ? [{ label, email, password }] : []
  })
}

export const DEMO_ACCOUNTS: DemoAccount[] = parseDemoAccounts(import.meta.env.VITE_DEMO_ACCOUNTS)
