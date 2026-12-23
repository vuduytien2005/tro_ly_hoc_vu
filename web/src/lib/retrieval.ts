// Trang "Thử truy xuất" (nâng cấp 23/12/2026): giải thích điểm RRF, tô cụm từ khớp, so sánh cấu hình.
import type { RagHit } from './adminTypes'

/** Hằng số k của RRF và số ứng viên mỗi nhánh (mặc định ở backend/src/rag/retriever.py). */
export const RRF_K = 60
export const CANDIDATES = 20

export const SAMPLE_QUESTIONS = [
  'Học lại học phần bị điểm F như thế nào?',
  'Bị cảnh báo học vụ khi nào?',
  'Điều kiện xét tốt nghiệp là gì?',
  'Muốn bảo lưu kết quả học tập thì làm sao?',
]

export type HitSource = 'ca_hai' | 'vector' | 'tu_khoa'

export function hitSource(hit: Pick<RagHit, 'hang_vector' | 'hang_tu_khoa'>): HitSource {
  if (hit.hang_vector != null && hit.hang_tu_khoa != null) return 'ca_hai'
  return hit.hang_vector != null ? 'vector' : 'tu_khoa'
}

export const SOURCE_LABELS: Record<HitSource, string> = {
  ca_hai: 'Cả hai nhánh tìm ra',
  vector: 'Chỉ vector tìm ra',
  tu_khoa: 'Chỉ từ khóa tìm ra',
}

/** Độ dài thanh hạng (%): hạng 1 đầy thanh, hạng cuối danh sách ứng viên gần như trống. */
export function rankWidth(rank: number | null): number {
  if (rank == null) return 0
  return Math.max(5, ((CANDIDATES - rank + 1) / CANDIDATES) * 100)
}

/**
 * Công thức RRF của một đoạn, vd "1/(60+1) + 1/(60+3) = 0,0323". Chỉ trả về khi cộng ra ĐÚNG điểm
 * hệ thống trả: có viết lại câu hỏi thì điểm còn cộng từ các danh sách khác, có rerank thì điểm là
 * của cross-encoder -> null (không giải thích sai).
 */
export function rrfFormula(hit: RagHit): string | null {
  if (hit.diem_rerank != null) return null
  const ranks = [hit.hang_vector, hit.hang_tu_khoa].filter((r): r is number => r != null)
  const sum = ranks.reduce((total, r) => total + 1 / (RRF_K + r), 0)
  if (ranks.length === 0 || Math.abs(sum - hit.diem) > 5e-5) return null
  const terms = ranks.map((r) => `1/(${RRF_K}+${r})`).join(' + ')
  return `${terms} = ${sum.toFixed(4).replace('.', ',')}`
}

/** Bỏ dấu từng ký tự, GIỮ NGUYÊN độ dài để dóng vị trí về văn bản gốc. */
function foldChar(ch: string): string {
  if (ch === 'đ' || ch === 'Đ') return 'd'
  return ch.normalize('NFD').charAt(0).toLowerCase()
}

interface Word {
  text: string
  start: number
  end: number
}

function words(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({
    text: Array.from(m[0], foldChar).join(''),
    start: m.index,
    end: m.index + m[0].length,
  }))
}

export interface Segment {
  text: string
  hit: boolean
}

/**
 * Tô các cụm từ ≥ 2 âm tiết liền nhau có trong câu hỏi (không phân biệt dấu). Không tô âm tiết lẻ:
 * tiếng Việt ghép từ nhiều âm tiết nên "học", "là" khớp khắp nơi mà không nói lên điều gì.
 */
export function highlight(text: string, queries: (string | null | undefined)[]): Segment[] {
  const source = text.normalize('NFC')
  const pairs = new Set<string>()
  for (const q of queries) {
    const w = words((q ?? '').normalize('NFC'))
    for (let i = 0; i + 1 < w.length; i++) pairs.add(`${w[i].text} ${w[i + 1].text}`)
  }
  const list = words(source)
  const ranges: [number, number][] = []
  for (let i = 0; i + 1 < list.length; i++) {
    // Hai âm tiết phải liền nhau (chỉ cách khoảng trắng), không vắt qua dấu câu
    if (!/^\s+$/.test(source.slice(list[i].end, list[i + 1].start))) continue
    if (!pairs.has(`${list[i].text} ${list[i + 1].text}`)) continue
    const last = ranges[ranges.length - 1]
    if (last && list[i].start <= last[1]) last[1] = list[i + 1].end
    else ranges.push([list[i].start, list[i + 1].end])
  }
  const out: Segment[] = []
  let at = 0
  for (const [start, end] of ranges) {
    if (start > at) out.push({ text: source.slice(at, start), hit: false })
    out.push({ text: source.slice(start, end), hit: true })
    at = end
  }
  if (at < source.length) out.push({ text: source.slice(at), hit: false })
  return out
}

/** Ba cấu hình đặt cạnh nhau ở nút "So sánh 3 cách tìm". */
export const COMPARE_CONFIGS = [
  { key: 'vector', label: 'Chỉ vector', use_vector: true, use_keyword: false },
  { key: 'keyword', label: 'Chỉ từ khóa (BM25)', use_vector: false, use_keyword: true },
  { key: 'hybrid', label: 'Kết hợp (RRF)', use_vector: true, use_keyword: true },
] as const

/** Đoạn xuất hiện ở mấy cấu hình (theo doan_id) -> biết đoạn nào chỉ một cách tìm ra. */
export function appearances(lists: Pick<RagHit, 'doan_id'>[][]): Map<number, number> {
  const count = new Map<number, number>()
  for (const list of lists)
    for (const id of new Set(list.map((h) => h.doan_id))) count.set(id, (count.get(id) ?? 0) + 1)
  return count
}
