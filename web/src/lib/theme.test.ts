import { describe, expect, it } from 'vitest'
import { nextTheme, resolveTheme } from './theme'

describe('resolveTheme', () => {
  it('dùng lựa chọn đã lưu, bỏ qua cài đặt hệ điều hành', () => {
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('chưa chọn hoặc giá trị lạ -> theo hệ điều hành', () => {
    expect(resolveTheme(null, true)).toBe('dark')
    expect(resolveTheme(null, false)).toBe('light')
    expect(resolveTheme('xanh', true)).toBe('dark')
  })
})

describe('nextTheme', () => {
  it('đảo sáng <-> tối', () => {
    expect(nextTheme('light')).toBe('dark')
    expect(nextTheme('dark')).toBe('light')
  })
})
