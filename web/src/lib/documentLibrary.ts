// Trang "Tài liệu" (nâng cấp 22/12/2026): số liệu kho, bộ lọc, loại tệp, dải phạm vi theo khóa.
import { DOC_TYPES, type DocumentItem } from './adminTypes'

export const DOC_STATUS: Record<string, { label: string; className: string }> = {
  dang_xu_ly: { label: 'Đang xử lý', className: 'bg-warn-bg text-warn' },
  da_lap_chi_muc: { label: 'Đã lập chỉ mục', className: 'bg-ok-bg text-ok' },
  loi: { label: 'Lỗi', className: 'bg-err-bg text-err' },
}

export function typeLabel(type: string): string {
  return type === 'hoi_dap' ? 'Hỏi đáp' : (DOC_TYPES[type] ?? type)
}

export interface LibraryStats {
  total: number
  chunks: number
  processing: number
  errors: number
}

export function libraryStats(docs: DocumentItem[]): LibraryStats {
  return {
    total: docs.length,
    chunks: docs.reduce((sum, d) => sum + d.so_doan, 0),
    processing: docs.filter((d) => d.trang_thai === 'dang_xu_ly').length,
    errors: docs.filter((d) => d.trang_thai === 'loi').length,
  }
}

/** Chữ thường, bỏ dấu tiếng Việt (đ -> d) để tìm "quy che" ra "Quy chế". */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

export interface DocFilter {
  q: string
  /** '' = mọi loại */
  type: string
  /** '' = mọi trạng thái */
  status: string
}

export function filterDocs(docs: DocumentItem[], f: DocFilter): DocumentItem[] {
  const q = fold(f.q.trim())
  return docs.filter(
    (d) =>
      (!f.type || d.loai === f.type) &&
      (!f.status || d.trang_thai === f.status) &&
      (!q || fold(`${d.ten} ${d.ten_tep} ${d.phien_ban}`).includes(q)),
  )
}

/** Số văn bản theo một trường (loai / trang_thai), để ghi số trên nút lọc. */
export function countBy(docs: DocumentItem[], key: 'loai' | 'trang_thai'): Record<string, number> {
  const out: Record<string, number> = {}
  for (const d of docs) out[d[key]] = (out[d[key]] ?? 0) + 1
  return out
}

export type FileKind = 'pdf' | 'docx' | 'txt' | 'qa' | 'other'

export function fileKind(doc: Pick<DocumentItem, 'loai' | 'ten_tep'>): FileKind {
  if (doc.loai === 'hoi_dap') return 'qa'
  const ext = doc.ten_tep.split('.').pop()?.toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (ext === 'docx' || ext === 'doc') return 'docx'
  if (ext === 'txt' || ext === 'md') return 'txt'
  return 'other'
}

export interface TimelineRow {
  doc: DocumentItem
  /** Cột bắt đầu / kết thúc (chỉ số trong `cohorts`, gồm cả hai đầu) */
  start: number
  end: number
  /** Không giới hạn phía trước / phía sau -> vẽ mờ dần ra mép */
  openStart: boolean
  openEnd: boolean
  /** Có văn bản khác cùng tên gốc trùng ít nhất một khóa */
  overlap: boolean
}

export interface Timeline {
  cohorts: number[]
  rows: TimelineRow[]
}

/** Tên gốc để nhận ra các phiên bản của cùng một văn bản: bỏ dấu, bỏ năm và phần trong ngoặc. */
export function baseName(name: string): string {
  return fold(name)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Dải "áp dụng cho khóa nào": mỗi văn bản (trừ kho hỏi đáp — luôn áp dụng mọi khóa) một thanh
 * ngang theo khóa. Trục khóa trải từ khóa nhỏ nhất đến lớn nhất có ghi, thêm một khóa mỗi bên để
 * thấy phần "không giới hạn". Hai phiên bản cùng tên gốc mà khoảng khóa giao nhau -> `overlap`
 * (trợ lý có thể trích nhầm bản).
 */
export function cohortTimeline(docs: DocumentItem[], minSpan = 6): Timeline {
  const scoped = docs.filter((d) => d.loai !== 'hoi_dap')
  const bounds = scoped.flatMap((d) =>
    [d.ap_dung_tu_khoa, d.ap_dung_den_khoa].filter((n): n is number => n != null),
  )
  const lo = bounds.length ? Math.min(...bounds) - 1 : 20
  let hi = bounds.length ? Math.max(...bounds) + 1 : 25
  // Trục quá ngắn -> nới về phía khóa mới
  hi = Math.max(hi, lo + minSpan - 1)
  const cohorts = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)

  const range = (d: DocumentItem): [number, number] => [
    d.ap_dung_tu_khoa ?? -Infinity,
    d.ap_dung_den_khoa ?? Infinity,
  ]
  const rows = [...scoped]
    .sort(
      (a, b) =>
        baseName(a.ten).localeCompare(baseName(b.ten), 'vi') ||
        (a.ap_dung_tu_khoa ?? -1) - (b.ap_dung_tu_khoa ?? -1),
    )
    .map((doc) => {
      const [from, to] = range(doc)
      const overlap = scoped.some((other) => {
        if (other.id === doc.id || baseName(other.ten) !== baseName(doc.ten)) return false
        const [oFrom, oTo] = range(other)
        return Math.max(from, oFrom) <= Math.min(to, oTo)
      })
      return {
        doc,
        start: doc.ap_dung_tu_khoa == null ? 0 : doc.ap_dung_tu_khoa - lo,
        end: doc.ap_dung_den_khoa == null ? cohorts.length - 1 : doc.ap_dung_den_khoa - lo,
        openStart: doc.ap_dung_tu_khoa == null,
        openEnd: doc.ap_dung_den_khoa == null,
        overlap,
      }
    })
  return { cohorts, rows }
}

/** Tệp kéo thả có đúng định dạng nhận không. */
export function acceptedFile(name: string): boolean {
  return /\.(pdf|docx|txt)$/i.test(name)
}
