// Trang quản trị "Tổng quan": gom việc cần xử lý + tình trạng hệ thống từ các API sẵn có.
import { waitingAge } from './admin'
import { serverLabel } from './health'
import type { Gap } from './knowledge'

const VN_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })

/** Khoảng `days` ngày gần nhất (tính cả hôm nay, theo ngày Việt Nam) cho /api/admin/stats. */
export function lastDaysRange(days: number, now: Date = new Date()): { tu: string; den: string } {
  const den = VN_DAY.format(now)
  const start = new Date(`${den}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - (days - 1))
  return { tu: start.toISOString().slice(0, 10), den }
}

export type ServerState = 'ok' | 'tat' | 'loi'

export interface ServerRow {
  name: string
  label: string
  state: ServerState
  detail: string
}

const STATE_ORDER: Record<ServerState, number> = { loi: 0, ok: 1, tat: 2 }

/** Trạng thái MCP server từ /health: "ok" | "tắt" | thông báo lỗi. Gián đoạn lên đầu. */
export function serverRows(status: Record<string, string>): ServerRow[] {
  return Object.entries(status)
    .map(([name, value]): ServerRow => {
      const state: ServerState = value === 'ok' ? 'ok' : value === 'tắt' ? 'tat' : 'loi'
      const detail = state === 'loi' ? value : ''
      return { name, label: serverLabel(name), state, detail }
    })
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.name.localeCompare(b.name))
}

/** Lỗ hổng tri thức chưa được đưa vào kho hỏi đáp (việc cán bộ còn phải làm). */
export function pendingGapCount(gaps: Gap[]): number {
  return gaps.filter((g) => !g.da_vao_kho).length
}

/** Trạng thái đơn còn việc phải làm (đếm đơn chờ lâu). */
export const OPEN_REQUEST_STATUSES = ['moi_tao', 'dang_xu_ly', 'da_duyet'] as const

/**
 * Số đơn đang mở đã chờ quá OVERDUE_DAYS ngày. `pages` = một trang (mới nhất trước) cho mỗi trạng
 * thái; trang không chứa hết đơn của trạng thái đó -> `partial` (số đếm là "ít nhất").
 */
export function overdueSummary(
  pages: { tong: number; don: { created_at: string; trang_thai: string }[] }[],
  now: Date = new Date(),
): { count: number; partial: boolean } {
  let count = 0
  let partial = false
  for (const page of pages) {
    if (page.tong > page.don.length) partial = true
    for (const d of page.don) if (waitingAge(d.created_at, d.trang_thai, now)?.overdue) count++
  }
  return { count, partial }
}

// ---- Dải chào và mức độ gấp của các ô "Việc cần xử lý" (nâng cấp 22/12/2026) ----

const VN_TIME = { timeZone: 'Asia/Ho_Chi_Minh' } as const

/** "Chào buổi sáng" (5–11 giờ), "buổi trưa" (11–13), "buổi chiều" (13–18), "buổi tối" — giờ VN. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { ...VN_TIME, hour: 'numeric', hourCycle: 'h23' }).format(now),
  )
  if (hour >= 5 && hour < 11) return 'Chào buổi sáng'
  if (hour >= 11 && hour < 13) return 'Chào buổi trưa'
  if (hour >= 13 && hour < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

/** "Thứ Ba, 22/12/2026" theo giờ Việt Nam. */
export function longDate(now: Date = new Date()): string {
  const text = new Intl.DateTimeFormat('vi-VN', {
    ...VN_TIME,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(now)
  return text.charAt(0).toLocaleUpperCase('vi') + text.slice(1)
}

export type TaskTone = 'calm' | 'todo' | 'urgent' | 'unknown'

/**
 * Mức độ của một ô việc: chưa có số -> unknown; 0 -> calm; > 0 -> todo, hoặc urgent nếu ô thuộc
 * loại gấp (vd đơn chờ quá hạn).
 */
export function taskTone(value: number | undefined, urgentKind = false): TaskTone {
  if (value === undefined) return 'unknown'
  if (value === 0) return 'calm'
  return urgentKind ? 'urgent' : 'todo'
}

/** Trạng thái chung: số thành phần gián đoạn (bỏ qua server đang tắt có chủ ý). */
export function systemProblems(rows: ServerRow[], llmOk: boolean): number {
  return rows.filter((r) => r.state === 'loi').length + (llmOk ? 0 : 1)
}
