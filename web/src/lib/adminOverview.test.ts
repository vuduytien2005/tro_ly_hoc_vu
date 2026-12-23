import { describe, expect, it } from 'vitest'
import {
  greeting,
  lastDaysRange,
  longDate,
  overdueSummary,
  pendingGapCount,
  serverRows,
  systemProblems,
  taskTone,
} from './adminOverview'
import type { Gap } from './knowledge'

describe('lastDaysRange', () => {
  it('7 ngày gần nhất tính cả hôm nay, theo ngày Việt Nam', () => {
    // 23:30 ngày 26 giờ VN = 16:30 ngày 26 UTC; 00:30 ngày 27 VN = 17:30 ngày 26 UTC
    expect(lastDaysRange(7, new Date('2026-11-26T16:30:00Z'))).toEqual({
      tu: '2026-11-20',
      den: '2026-11-26',
    })
    expect(lastDaysRange(7, new Date('2026-11-26T17:30:00Z'))).toEqual({
      tu: '2026-11-21',
      den: '2026-11-27',
    })
  })
})

describe('serverRows', () => {
  it('trạng thái từng MCP server: hoạt động / tắt / gián đoạn, gián đoạn lên đầu', () => {
    const rows = serverRows({ dao_tao: 'ok', thu_vien: 'tắt', quy_che: 'không kết nối được' })
    expect(rows.map((r) => [r.name, r.state])).toEqual([
      ['quy_che', 'loi'],
      ['dao_tao', 'ok'],
      ['thu_vien', 'tat'],
    ])
    expect(rows[0].label).toBe('Tra cứu quy chế')
  })
})

describe('pendingGapCount', () => {
  const gap = (da_vao_kho: boolean): Gap => ({
    nguon: 'khong_can_cu',
    thoi_gian: '2026-11-26T08:00:00+07:00',
    cau_hoi: 'x',
    noi_dung: 'x',
    ly_do: null,
    tra_loi_can_bo: null,
    tin_nhan_id: 1,
    ma_don: null,
    phong_ban: null,
    trang_thai: null,
    da_vao_kho,
  })

  it('chỉ đếm lỗ hổng chưa được đưa vào kho hỏi đáp', () => {
    expect(pendingGapCount([gap(false), gap(true), gap(false)])).toBe(2)
  })
})

describe('overdueSummary', () => {
  const NOW = new Date('2026-11-26T10:00:00+07:00')
  const req = (created_at: string, trang_thai = 'moi_tao') =>
    ({ created_at, trang_thai }) as { created_at: string; trang_thai: string }

  it('đếm đơn chưa xong đã chờ quá 3 ngày trên mọi trạng thái đang mở', () => {
    const pages = [
      { tong: 2, don: [req('2026-11-26T08:00:00+07:00'), req('2026-11-20T08:00:00+07:00')] },
      { tong: 1, don: [req('2026-11-22T08:00:00+07:00', 'dang_xu_ly')] },
      { tong: 0, don: [] },
    ]
    expect(overdueSummary(pages, NOW)).toEqual({ count: 2, partial: false })
  })

  it('trang chưa lấy hết đơn (tong > số đã lấy) -> số đếm là "ít nhất"', () => {
    const pages = [{ tong: 150, don: [req('2026-11-20T08:00:00+07:00')] }]
    expect(overdueSummary(pages, NOW)).toEqual({ count: 1, partial: true })
  })
})

describe('dải chào tổng quan', () => {
  it('lời chào theo giờ Việt Nam', () => {
    expect(greeting(new Date('2026-12-22T01:00:00Z'))).toBe('Chào buổi sáng') // 08:00
    expect(greeting(new Date('2026-12-22T05:00:00Z'))).toBe('Chào buổi trưa') // 12:00
    expect(greeting(new Date('2026-12-22T09:30:00Z'))).toBe('Chào buổi chiều') // 16:30
    expect(greeting(new Date('2026-12-22T14:00:00Z'))).toBe('Chào buổi tối') // 21:00
    expect(greeting(new Date('2026-12-21T20:00:00Z'))).toBe('Chào buổi tối') // 03:00
  })

  it('ngày dài, viết hoa chữ đầu', () => {
    const d = longDate(new Date('2026-12-22T03:00:00Z'))
    expect(d).toMatch(/^Thứ Ba/)
    expect(d).toContain('22/12/2026')
  })

  it('mức độ ô việc', () => {
    expect(taskTone(undefined)).toBe('unknown')
    expect(taskTone(0, true)).toBe('calm')
    expect(taskTone(3)).toBe('todo')
    expect(taskTone(3, true)).toBe('urgent')
  })

  it('đếm thành phần gián đoạn', () => {
    const rows = serverRows({ a: 'ok', b: 'tắt', c: 'lỗi kết nối' })
    expect(systemProblems(rows, true)).toBe(1)
    expect(systemProblems(rows, false)).toBe(2)
  })
})
