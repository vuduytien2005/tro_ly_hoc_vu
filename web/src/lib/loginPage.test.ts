import { describe, expect, it } from 'vitest'
import type { HealthResponse } from './health'
import { demoCard, loginErrorView, loginReadiness } from './loginPage'

const health = (over: Partial<HealthResponse> = {}): HealthResponse => ({
  trang_thai: 'ok',
  mcp_server: {},
  llm_da_cau_hinh: true,
  ...over,
})

describe('loginErrorView', () => {
  it('theo mã lỗi của máy chủ', () => {
    expect(loginErrorView('SAI_THONG_TIN_DANG_NHAP', 'x').title).toBe(
      'Email hoặc mật khẩu không đúng',
    )
    expect(loginErrorView('TAI_KHOAN_BI_KHOA', 'x').title).toBe('Tài khoản đã bị khóa')
    expect(loginErrorView('DANG_NHAP_SAI_QUA_NHIEU', 'Thử lại sau 5 phút.').hint).toBe(
      'Thử lại sau 5 phút.',
    )
  })

  it('mất kết nối và mã lạ', () => {
    expect(loginErrorView(null, '').title).toBe('Không kết nối được máy chủ')
    expect(loginErrorView('KHAC', 'Lỗi gì đó')).toEqual({
      title: 'Không đăng nhập được',
      hint: 'Lỗi gì đó',
    })
  })
})

describe('demoCard', () => {
  it('tài khoản mẫu có tên + mục đích demo', () => {
    const c = demoCard({ label: 'SV21001', email: 'SV21001@truong.example', password: 'p' })
    expect(c.name).toBe('Lê Minh Cường')
    expect(c.admin).toBe(false)
  })

  it('tài khoản lạ: dùng nhãn, đoán quản trị theo tên', () => {
    const c = demoCard({ label: 'Quản trị 2', email: 'x@y.vn', password: 'p' })
    expect(c).toMatchObject({ name: 'Quản trị 2', role: 'Quản trị', admin: true })
  })
})

describe('loginReadiness', () => {
  it('các trạng thái', () => {
    expect(loginReadiness(undefined).state).toBe('checking')
    expect(loginReadiness(null).state).toBe('down')
    expect(loginReadiness(health()).state).toBe('ok')
    expect(loginReadiness(health({ llm_co_khoa: false })).state).toBe('degraded')
    expect(loginReadiness(health({ gian_doan: ['ctsv', 'tai_chinh'] })).text).toBe(
      'Hệ thống chạy, 2 dịch vụ đang gián đoạn',
    )
  })
})
