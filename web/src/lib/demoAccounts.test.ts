import { describe, expect, it } from 'vitest'
import { parseDemoAccounts } from './demoAccounts'

describe('parseDemoAccounts', () => {
  it('rỗng / không đặt -> không có nút', () => {
    expect(parseDemoAccounts(undefined)).toEqual([])
    expect(parseDemoAccounts('')).toEqual([])
    expect(parseDemoAccounts('  ')).toEqual([])
  })

  it('đọc nhiều mục, cắt khoảng trắng', () => {
    expect(parseDemoAccounts(' SV22001 | sv22001@truong.example | Sv@123456 ;Quản trị|admin@truong.example|Admin@123456; ')).toEqual([
      { label: 'SV22001', email: 'sv22001@truong.example', password: 'Sv@123456' },
      { label: 'Quản trị', email: 'admin@truong.example', password: 'Admin@123456' },
    ])
  })

  it('bỏ mục sai định dạng (thiếu phần hoặc phần rỗng)', () => {
    expect(parseDemoAccounts('chi-co-email@x;A||mk;B|b@x|;C|c@x|mk')).toEqual([
      { label: 'C', email: 'c@x', password: 'mk' },
    ])
  })

  it('mật khẩu được chứa ký tự | sau phần thứ ba', () => {
    expect(parseDemoAccounts('A|a@x|p|q')).toEqual([{ label: 'A', email: 'a@x', password: 'p|q' }])
  })
})
