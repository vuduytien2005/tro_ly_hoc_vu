import { describe, expect, it } from 'vitest'
import { popoverOffset } from './popover'

const bounds = { left: 300, right: 900, top: 100, bottom: 700 }
const size = { width: 320, height: 150 }
const at = (left: number, top: number) => ({ left, right: left + 20, top, bottom: top + 20 })

describe('popoverOffset', () => {
  it('đủ chỗ: căn giữa, nằm trên nút', () => {
    expect(popoverOffset(at(600, 400), size, bounds)).toEqual({ left: -150, top: -158 })
  })
  it('nút sát mép trái / phải: dịch vào trong khung', () => {
    expect(310 + popoverOffset(at(310, 400), size, bounds).left).toBe(308)
    expect(870 + popoverOffset(at(870, 400), size, bounds).left + 320).toBe(892)
  })
  it('nút sát mép trên: lật xuống dưới', () => {
    expect(popoverOffset(at(600, 120), size, bounds).top).toBe(28)
  })
  it('cả hai phía đều chật: chọn phía rộng hơn', () => {
    expect(popoverOffset(at(600, 200), size, { ...bounds, bottom: 260 }).top).toBe(-158)
  })
})
