// Chế độ trình bày (demo trước hội đồng): bật/tắt, cỡ chữ, định dạng một bước trong bảng
// "Bên trong Agent". Chỉ hiện khi backend bật CHE_DO_TRINH_BAY (/health.che_do_trinh_bay).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { TracePassage, TraceQuestion, TraceResponse, TraceStep } from './types'

const MODE_KEY = 'tlhv_trinh_bay'
const FONT_KEY = 'tlhv_co_chu'

export type FontScale = 100 | 115 | 130
export const FONT_SCALES: FontScale[] = [100, 115, 130]

function readFont(): FontScale {
  const v = Number(localStorage.getItem(FONT_KEY))
  return (FONT_SCALES as number[]).includes(v) ? (v as FontScale) : 100
}

export function usePresentationMode(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => localStorage.getItem(MODE_KEY) === '1')
  const set = (value: boolean) => {
    localStorage.setItem(MODE_KEY, value ? '1' : '0')
    setOn(value)
  }
  return [on, set]
}

const WIDE = '(min-width: 768px)'

/** Đủ rộng cho cột "Bên trong Agent": trên điện thoại cột này chiếm nửa màn hình chat nên ẩn đi.
 *  Ngưỡng tính cả khi phóng to trang 150% trên laptop lúc demo. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(WIDE)
      query.addEventListener('change', changed)
      return () => query.removeEventListener('change', changed)
    },
    () => window.matchMedia(WIDE).matches,
  )
}

/** Cỡ chữ gốc của trang (html font-size) — mọi kích thước rem phóng theo. */
export function useFontScale(): [FontScale, (s: FontScale) => void] {
  const [scale, setScale] = useState<FontScale>(readFont)
  useEffect(() => {
    document.documentElement.style.fontSize = `${scale}%`
  }, [scale])
  const set = (s: FontScale) => {
    localStorage.setItem(FONT_KEY, String(s))
    setScale(s)
  }
  return [scale, set]
}

/** Id mới xuất hiện so với lần tải trước (cùng `scope`) — để tô nổi bật ~1,2 giây.
 *  Lần tải đầu của một scope (đổi hội thoại / bộ lọc) không tính là "mới". */
export function useFreshIds(ids: number[] | undefined, scope: unknown): Set<number> {
  const prev = useRef<{ scope: unknown; ids: Set<number> | null }>({ scope: undefined, ids: null })
  const [fresh, setFresh] = useState<Set<number>>(() => new Set())
  const key = ids?.join(',')
  useEffect(() => {
    if (key == null) return
    const ids = key === '' ? [] : key.split(',').map(Number)
    const known = prev.current.scope === scope ? prev.current.ids : null
    prev.current = { scope, ids: new Set(ids) }
    const added = known ? ids.filter((id) => !known.has(id)) : []
    if (added.length === 0) return
    setFresh(new Set(added))
    const timer = setTimeout(() => setFresh(new Set()), 1200)
    return () => clearTimeout(timer)
  }, [key, scope])
  return fresh
}

export const traceKey = (conversationId: number | null) => ['trace', conversationId] as const

function show(value: unknown): string {
  if (Array.isArray(value)) return value.map(show).join(', ')
  if (value !== null && typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export interface TraceLines {
  /** "ma_lop=IT004.02, thu=2"; null = hệ thống tự gọi (không qua LLM). */
  llm: string | null
  /** Tham số hệ thống điền; `overridden` = giá trị LLM gửi nhưng bị ghi đè. */
  system: { key: string; value: string; overridden?: string }[]
}

export function traceLines(step: TraceStep): TraceLines {
  const sent = step.tham_so_llm
  const llm =
    sent == null
      ? null
      : Object.entries(sent)
          .map(([k, v]) => `${k}=${show(v)}`)
          .join(', ') || '(không có)'
  const system = Object.entries(step.tham_so_he_thong_dien).map(([key, v]) => {
    const line: { key: string; value: string; overridden?: string } = { key, value: show(v) }
    if (sent != null && key in sent) line.overridden = show(sent[key])
    return line
  })
  return { llm, system }
}

export interface TraceGroup {
  /** null = lượt không thuộc câu hỏi nào (dữ liệu cũ / backend chưa gom nhóm). */
  question: TraceQuestion | null
  steps: TraceStep[]
}

/** Gom lượt gọi theo câu hỏi (theo `luot_goi_ids`); lượt mồ côi vào một nhóm đặt đầu. */
export function groupTrace(res: TraceResponse): TraceGroup[] {
  const byId = new Map(res.luot_goi.map((s) => [s.id, s]))
  const used = new Set<number>()
  const groups: TraceGroup[] = (res.cau_hoi ?? []).map((question) => ({
    question,
    steps: question.luot_goi_ids.flatMap((id) => {
      const step = byId.get(id)
      if (!step) return []
      used.add(id)
      return [step]
    }),
  }))
  const orphans = res.luot_goi.filter((s) => !used.has(s.id))
  return orphans.length ? [{ question: null, steps: orphans }, ...groups] : groups
}

/** "Quy chế ĐT (2023) · Điều 12 · Khoản 2 · trang 5" (bỏ phần thiếu). */
export function passageLabel(p: TracePassage): string {
  const doc = p.van_ban ? (p.phien_ban ? `${p.van_ban} (${p.phien_ban})` : p.van_ban) : null
  return [doc, p.dieu, p.khoan, p.trang != null ? `trang ${p.trang}` : null].filter(Boolean).join(' · ')
}

/** Ghi chú trên thẻ lượt gọi cần xác nhận; `questionId` = câu đang hiện thẻ (lượt có ở hai câu). */
export function confirmNote(step: TraceStep, questionId: number | null): string | null {
  const c = step.xac_nhan
  if (!c) return null
  if (c.tin_nhan_id != null && c.tin_nhan_id === questionId) {
    return c.trang_thai === 'da_huy'
      ? 'Sinh viên bấm Hủy — không gọi MCP server.'
      : 'Thực thi sau khi sinh viên bấm Xác nhận.'
  }
  if (c.tin_nhan_id != null) {
    return `Tạo thẻ chờ xác nhận → sinh viên đã bấm ${c.trang_thai === 'da_huy' ? 'Hủy' : 'Xác nhận'} ở câu sau.`
  }
  if (c.trang_thai === 'het_han') return 'Tạo thẻ chờ xác nhận → thẻ đã hết hạn, không thực thi.'
  return 'Tạo thẻ chờ xác nhận — chưa thực thi cho đến khi sinh viên bấm Xác nhận.'
}
