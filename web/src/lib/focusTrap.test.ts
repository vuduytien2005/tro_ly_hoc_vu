import { describe, expect, it } from 'vitest'
import { trapTarget } from './focusTrap'

describe('trapTarget', () => {
  it('Tab ở phần tử cuối quay về đầu', () => {
    expect(trapTarget(2, 3, false)).toBe(0)
  })
  it('Shift+Tab ở phần tử đầu nhảy về cuối', () => {
    expect(trapTarget(0, 3, true)).toBe(2)
  })
  it('ở giữa thì để trình duyệt tự chuyển', () => {
    expect(trapTarget(1, 3, false)).toBeNull()
    expect(trapTarget(1, 3, true)).toBeNull()
  })
  it('tiêu điểm đang ở ngoài thì kéo vào trong hộp thoại', () => {
    expect(trapTarget(-1, 3, false)).toBe(0)
    expect(trapTarget(-1, 3, true)).toBe(2)
  })
  it('chỉ có một phần tử thì đứng yên tại chỗ', () => {
    expect(trapTarget(0, 1, false)).toBe(0)
    expect(trapTarget(0, 1, true)).toBe(0)
  })
  it('không có phần tử nào', () => {
    expect(trapTarget(-1, 0, false)).toBeNull()
  })
})
