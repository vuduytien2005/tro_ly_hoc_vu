import { describe, expect, it } from 'vitest'
import type { TranscriptRow } from './overview'
import {
  countdownLabel,
  daysUntil,
  gradeDistribution,
  semesterGpas,
  todayLabel,
} from './studyStats'

const row = (hoc_ky: string, tin_chi: number, diem_chu: string | null): TranscriptRow => ({
  ma_hp: `${hoc_ky}-${tin_chi}-${diem_chu}`,
  ten_hp: 'Môn',
  tin_chi,
  hoc_ky,
  diem_tong_ket: null,
  diem_chu,
  lan_hoc: 1,
})

describe('semesterGpas', () => {
  it('trung bình có trọng số tín chỉ, cũ -> mới, tính cả F', () => {
    const rows = [
      row('2025-2026-HK1', 3, 'A'),
      row('2025-2026-HK1', 2, 'C'),
      row('2024-2025-HK2', 3, 'B+'),
      row('2024-2025-HK2', 3, 'F'),
    ]
    expect(semesterGpas(rows)).toEqual([
      { hoc_ky: '2024-2025-HK2', gpa: 1.75, tin_chi: 6 },
      { hoc_ky: '2025-2026-HK1', gpa: 3.2, tin_chi: 5 },
    ])
  })

  it('bỏ học phần chưa có điểm chữ; kỳ trống không xuất hiện', () => {
    expect(semesterGpas([row('2026-2027-HK1', 3, null), row('2026-2027-HK1', 3, 'X')])).toEqual([])
  })
})

describe('gradeDistribution', () => {
  it('đếm theo điểm chữ, thứ tự cao -> thấp', () => {
    const rows = [row('a', 1, 'B'), row('a', 1, 'A'), row('a', 1, 'B'), row('a', 1, null)]
    expect(gradeDistribution(rows)).toEqual([
      { grade: 'A', count: 1 },
      { grade: 'B', count: 2 },
    ])
  })
})

describe('đếm ngược ngày thi', () => {
  // 22/12/2026 23:30 giờ Việt Nam = 16:30 UTC
  const now = new Date('2026-12-22T16:30:00Z')

  it('tính theo ngày Việt Nam', () => {
    expect(daysUntil('2026-12-22', now)).toBe(0)
    expect(daysUntil('2026-12-23', now)).toBe(1)
    expect(daysUntil('2027-01-05', now)).toBe(14)
    expect(daysUntil('2026-12-20', now)).toBe(-2)
    // 17:30 UTC đã sang ngày 23 ở Việt Nam
    expect(daysUntil('2026-12-23', new Date('2026-12-22T17:30:00Z'))).toBe(0)
  })

  it('nhãn', () => {
    expect(countdownLabel(-1)).toEqual({ text: 'Đã thi', tone: 'past' })
    expect(countdownLabel(0).text).toBe('Hôm nay')
    expect(countdownLabel(1).text).toBe('Ngày mai')
    expect(countdownLabel(7)).toEqual({ text: 'Còn 7 ngày', tone: 'soon' })
    expect(countdownLabel(8).tone).toBe('later')
  })

  it('thứ hôm nay', () => {
    expect(todayLabel(now)).toBe('Thứ 3') // 22/12/2026 là thứ Ba
    expect(todayLabel(new Date('2026-12-26T17:30:00Z'))).toBe('Chủ nhật')
  })
})
