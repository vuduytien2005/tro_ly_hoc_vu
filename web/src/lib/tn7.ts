// Chế độ "Buổi thử TN7" (bổ sung 02/12/2026): thanh nhỏ cho NGƯỜI ĐIỀU PHỐI trên trang Chat, ghi
// thời gian + số tin nhắn từng nhiệm vụ N1–N5 thay cho bấm giờ / đếm tay, xuất đúng tệp
// `ghi_nhiem_vu.csv` mà evaluation/run_tn7.py đọc (evaluation/tn7/huong_dan_tn7.md mục 7).
// Chỉ ở trình duyệt (localStorage): không đụng backend, không còn lại gì trong CSDL, và vẫn giữ sau
// reset_demo.ps1 (lệnh đó xóa hội thoại trước mỗi người). Bật/tắt bằng ?tn7=1 / ?tn7=0 trên URL.
import { useCallback, useEffect, useState } from 'react'
import { csvCell, downloadCsv } from './statsCsv'

export const TN7_TASKS = ['N1', 'N2', 'N3', 'N4', 'N5'] as const
export type Tn7Task = (typeof TN7_TASKS)[number]

export const TN7_RESULTS = {
  dat: 'Đạt',
  dat_co_tro_giup: 'Đạt có trợ giúp',
  khong_dat: 'Không đạt',
} as const
export type Tn7Result = keyof typeof TN7_RESULTS

/** Một dòng của ghi_nhiem_vu.csv. */
export interface Tn7Record {
  ma_nguoi: string
  nhiem_vu: Tn7Task
  ket_qua: Tn7Result
  thoi_gian_s: number
  so_tin_nhan: number
  ghi_chu: string
}

/** Nhiệm vụ đang bấm giờ. */
export interface Tn7Running {
  task: Tn7Task
  startedAt: number // ms (Date.now)
  messages: number
}

export interface Tn7State {
  person: string // "P01"
  running: Tn7Running | null
  records: Tn7Record[]
}

export const TN7_LIMIT_S = 5 * 60 // tối đa 5 phút mỗi nhiệm vụ (huong_dan_tn7.md mục 4)

export const EMPTY_TN7: Tn7State = { person: 'P01', running: null, records: [] }

/** "P1", "p01 " -> "P01"; chuỗi khác giữ nguyên (đã cắt khoảng trắng, chữ hoa). */
export function normalizePerson(code: string): string {
  const s = code.trim().toUpperCase()
  const m = /^P(\d{1,3})$/.exec(s)
  return m ? `P${m[1].padStart(2, '0')}` : s
}

/** P03 -> P04 (người tiếp theo). */
export function nextPerson(code: string): string {
  const m = /^P(\d+)$/.exec(normalizePerson(code))
  return m ? `P${String(Number(m[1]) + 1).padStart(2, '0')}` : code
}

/** Nhiệm vụ đầu tiên người này chưa có kết quả (null nếu xong cả 5). */
export function nextTask(state: Tn7State, person = state.person): Tn7Task | null {
  const done = new Set(state.records.filter((r) => r.ma_nguoi === person).map((r) => r.nhiem_vu))
  return TN7_TASKS.find((t) => !done.has(t)) ?? null
}

export function hasRecord(state: Tn7State, person: string, task: Tn7Task): boolean {
  return state.records.some((r) => r.ma_nguoi === person && r.nhiem_vu === task)
}

export function startTask(state: Tn7State, task: Tn7Task, now: number): Tn7State {
  return { ...state, running: { task, startedAt: now, messages: 0 } }
}

/** Người tham gia vừa gửi một tin nhắn (gõ, bấm câu gợi ý, gửi lại). Không có nhiệm vụ chạy -> bỏ qua. */
export function countMessage(state: Tn7State): Tn7State {
  if (!state.running) return state
  return { ...state, running: { ...state.running, messages: state.running.messages + 1 } }
}

export function elapsedSeconds(running: Tn7Running, now: number): number {
  return Math.max(0, Math.floor((now - running.startedAt) / 1000))
}

/** Kết thúc nhiệm vụ đang chạy; trùng (người, nhiệm vụ) thì dòng mới thay dòng cũ. */
export function finishTask(
  state: Tn7State,
  result: Tn7Result,
  note: string,
  now: number,
): Tn7State {
  const run = state.running
  if (!run) return state
  const record: Tn7Record = {
    ma_nguoi: state.person,
    nhiem_vu: run.task,
    ket_qua: result,
    // run_tn7.py nhận 1–3600 giây
    thoi_gian_s: Math.min(3600, Math.max(1, Math.round((now - run.startedAt) / 1000))),
    so_tin_nhan: Math.min(100, run.messages),
    ghi_chu: note.trim(),
  }
  const others = state.records.filter(
    (r) => !(r.ma_nguoi === record.ma_nguoi && r.nhiem_vu === record.nhiem_vu),
  )
  return { ...state, running: null, records: [...others, record] }
}

export function cancelTask(state: Tn7State): Tn7State {
  return { ...state, running: null }
}

export function removeRecord(state: Tn7State, person: string, task: Tn7Task): Tn7State {
  return {
    ...state,
    records: state.records.filter((r) => !(r.ma_nguoi === person && r.nhiem_vu === task)),
  }
}

const CSV_HEADER = ['ma_nguoi', 'nhiem_vu', 'ket_qua', 'thoi_gian_s', 'so_tin_nhan', 'ghi_chu']

/** ghi_nhiem_vu.csv: UTF-8 có BOM (Excel mở đúng tiếng Việt), sắp theo người rồi nhiệm vụ. */
export function tn7ToCsv(records: Tn7Record[]): string {
  const sorted = [...records].sort(
    (a, b) => a.ma_nguoi.localeCompare(b.ma_nguoi) || a.nhiem_vu.localeCompare(b.nhiem_vu),
  )
  const lines = [
    CSV_HEADER,
    ...sorted.map((r) => [
      r.ma_nguoi,
      r.nhiem_vu,
      r.ket_qua,
      r.thoi_gian_s,
      r.so_tin_nhan,
      r.ghi_chu,
    ]),
  ]
  return '﻿' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function downloadTn7Csv(records: Tn7Record[]): void {
  downloadCsv(tn7ToCsv(records), 'ghi_nhiem_vu.csv')
}

// ----- lưu trữ + bật/tắt ---------------------------------------------------------------
const STATE_KEY = 'tlhv_tn7'
const ENABLED_KEY = 'tlhv_tn7_bat'

export function parseTn7State(raw: string | null): Tn7State {
  if (!raw) return EMPTY_TN7
  try {
    const data = JSON.parse(raw) as Partial<Tn7State>
    const records = Array.isArray(data.records)
      ? data.records.filter(
          (r): r is Tn7Record =>
            !!r &&
            typeof r.ma_nguoi === 'string' &&
            (TN7_TASKS as readonly string[]).includes(r.nhiem_vu) &&
            r.ket_qua in TN7_RESULTS &&
            Number.isFinite(r.thoi_gian_s) &&
            Number.isFinite(r.so_tin_nhan),
        )
      : []
    const run = data.running
    const running =
      run &&
      (TN7_TASKS as readonly string[]).includes(run.task) &&
      Number.isFinite(run.startedAt) &&
      Number.isFinite(run.messages)
        ? run
        : null
    return {
      person: typeof data.person === 'string' && data.person ? data.person : 'P01',
      running,
      records,
    }
  } catch {
    return EMPTY_TN7
  }
}

/** ?tn7=1 bật, ?tn7=0 tắt (nhớ trong trình duyệt); không có tham số -> giữ như lần trước. */
export function tn7EnabledFromUrl(search: string, stored: boolean): boolean {
  const v = new URLSearchParams(search).get('tn7')
  if (v === '1') return true
  if (v === '0') return false
  return stored
}

export function useTn7Enabled(search: string): boolean {
  const on = tn7EnabledFromUrl(search, localStorage.getItem(ENABLED_KEY) === '1')
  useEffect(() => {
    localStorage.setItem(ENABLED_KEY, on ? '1' : '0') // nhớ để các trang /chat/:id sau vẫn bật
  }, [on])
  return on
}

/** Trạng thái phiên TN7, lưu localStorage sau mỗi thay đổi (tải lại trang không mất). */
export function useTn7Session(): [Tn7State, (update: (s: Tn7State) => Tn7State) => void] {
  const [state, setState] = useState<Tn7State>(() =>
    parseTn7State(localStorage.getItem(STATE_KEY)),
  )
  const update = useCallback((fn: (s: Tn7State) => Tn7State) => {
    setState((prev) => {
      const next = fn(prev)
      if (next !== prev) localStorage.setItem(STATE_KEY, JSON.stringify(next))
      return next
    })
  }, [])
  return [state, update]
}
