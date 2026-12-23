/**
 * Số liệu phụ cho trang "Học tập của em" (bổ sung 22/12/2026), tính trên trình duyệt từ dữ liệu
 * /api/my/overview: điểm trung bình từng học kỳ, phân bố điểm chữ, đếm ngược ngày thi, cột "hôm nay"
 * trên thời khóa biểu.
 */
import type { TranscriptRow } from './overview'

/** Quy đổi điểm chữ -> thang 4 (khớp cột diem_he_4 trong CSDL tlhv_qlsv). */
export const GRADE_POINTS: Record<string, number> = {
  A: 4,
  'B+': 3.5,
  B: 3,
  'C+': 2.5,
  C: 2,
  'D+': 1.5,
  D: 1,
  F: 0,
}

export const GRADE_ORDER = ['A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'] as const

export interface SemesterGpa {
  hoc_ky: string
  /** Trung bình thang 4 có trọng số tín chỉ, mọi học phần có điểm chữ trong kỳ (kể cả F) */
  gpa: number
  tin_chi: number
}

/** Điểm trung bình từng học kỳ, cũ -> mới. Kỳ chưa có điểm chữ nào thì bỏ qua. */
export function semesterGpas(rows: TranscriptRow[]): SemesterGpa[] {
  const acc = new Map<string, { points: number; credits: number }>()
  for (const r of rows) {
    const p = r.diem_chu == null ? undefined : GRADE_POINTS[r.diem_chu]
    if (p === undefined || r.tin_chi <= 0) continue
    const cur = acc.get(r.hoc_ky) ?? { points: 0, credits: 0 }
    cur.points += p * r.tin_chi
    cur.credits += r.tin_chi
    acc.set(r.hoc_ky, cur)
  }
  return [...acc.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hoc_ky, v]) => ({
      hoc_ky,
      gpa: Math.round((v.points / v.credits) * 100) / 100,
      tin_chi: v.credits,
    }))
}

/** Số học phần theo điểm chữ (A, B+, … F), giữ thứ tự từ cao xuống thấp, bỏ mức không có. */
export function gradeDistribution(rows: TranscriptRow[]): { grade: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const r of rows) {
    if (r.diem_chu && r.diem_chu in GRADE_POINTS) {
      counts.set(r.diem_chu, (counts.get(r.diem_chu) ?? 0) + 1)
    }
  }
  return GRADE_ORDER.filter((g) => counts.has(g)).map((g) => ({ grade: g, count: counts.get(g)! }))
}

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam của một thời điểm. */
export function vnDate(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
}

/** Số ngày từ hôm nay (giờ Việt Nam) tới ngày thi `YYYY-MM-DD`; âm = đã qua. */
export function daysUntil(isoDate: string, now: Date = new Date()): number {
  const a = Date.parse(`${vnDate(now)}T00:00:00Z`)
  const b = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

export function countdownLabel(days: number): { text: string; tone: 'soon' | 'later' | 'past' } {
  if (days < 0) return { text: 'Đã thi', tone: 'past' }
  if (days === 0) return { text: 'Hôm nay', tone: 'soon' }
  if (days === 1) return { text: 'Ngày mai', tone: 'soon' }
  return { text: `Còn ${days} ngày`, tone: days <= 7 ? 'soon' : 'later' }
}

const VN_WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

/** Nhãn thứ hôm nay theo giờ Việt Nam ("Thứ 2" … "Chủ nhật") để tô cột trên thời khóa biểu. */
export function todayLabel(now: Date = new Date()): string {
  const day = new Date(`${vnDate(now)}T00:00:00Z`).getUTCDay()
  return VN_WEEKDAYS[day]
}
