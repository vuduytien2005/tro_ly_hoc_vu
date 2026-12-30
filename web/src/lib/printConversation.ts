import { citationLocation } from './format'
import { isKnowledgeCitation } from './knowledge'
import type { Citation, Message } from './types'

/**
 * Bản in / Lưu PDF hội thoại (bổ sung 07/12/2026): sinh viên lưu câu trả lời kèm nguồn Điều/Khoản để
 * đối chiếu hoặc nộp kèm đơn. Dùng hộp thoại in của trình duyệt (chọn "Lưu dưới dạng PDF").
 */

const EXCERPT_MAX = 240

/** Một dòng nguồn: "Quy chế đào tạo (2021) — Điều 9, Khoản 2, trang 4". */
export function sourceLine(c: Citation): string {
  const name = isKnowledgeCitation(c)
    ? `${c.van_ban ?? 'Hỏi đáp cán bộ'} (cán bộ trả lời)`
    : `${c.van_ban ?? 'Văn bản'}${c.phien_ban ? ` (${c.phien_ban})` : ''}`
  const where = citationLocation(c)
  return where ? `${name} — ${where}` : name
}

/** Trích đoạn rút gọn cho bản in (bỏ xuống dòng thừa, cắt ở ranh giới từ). */
export function shortExcerpt(text: string | null, max = EXCERPT_MAX): string | null {
  if (!text) return null
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/** Tên tệp gợi ý khi lưu PDF (trình duyệt lấy theo document.title). */
export function printTitle(title: string | undefined, printedAt: Date): string {
  const day = printedAt.toLocaleDateString('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  const clean = (title ?? '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `Hoi-thoai_${clean || 'tro-ly-hoc-vu'}_${day}`
}

/** Tin nhắn đưa vào bản in: bỏ tin rỗng (lượt bị dừng giữa chừng). */
export function printableMessages(messages: Message[]): Message[] {
  return messages.filter((m) => m.noi_dung.trim().length > 0)
}
