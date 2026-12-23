// Hàm định dạng thuần (có test): trích dẫn, đồng hồ đếm ngược, ngày giờ.

import type { Citation, Message } from './types'

const CITATION_RE = /\[(\d{1,3})\](?!\()/g
/** LLM hay gộp "[1, 2]"; backend tách khi lưu, còn chữ đang phát trực tiếp thì tách ở đây. */
const CITATION_GROUP_RE = /\[\s*\d{1,3}(?:\s*[,;]\s*\d{1,3})+\s*\](?!\()/g

/**
 * Biến "[n]" trong câu trả lời thành liên kết markdown "#cite-n" (component Markdown hiển thị
 * thành nút trích dẫn). Chỉ đổi các số có trong danh sách nguồn; "[n](url)" giữ nguyên.
 */
export function linkCitations(text: string, citations: Citation[] | null | undefined): string {
  if (!citations?.length) return text
  const known = new Set(citations.map((c) => c.so))
  const single = text.replace(CITATION_GROUP_RE, (g) =>
    (g.match(/\d+/g) ?? []).map((n) => `[${n}]`).join(''),
  )
  return single.replace(CITATION_RE, (match, n: string) =>
    known.has(Number(n)) ? `[\\[${n}\\]](#cite-${n})` : match,
  )
}

export function citationNumber(href: string | undefined): number | null {
  const m = href?.match(/^#cite-(\d+)$/)
  return m ? Number(m[1]) : null
}

export function citationLocation(c: Citation): string {
  return [c.dieu, c.khoan, c.trang != null ? `trang ${c.trang}` : null].filter(Boolean).join(', ')
}

/** Số mili-giây còn lại -> "mm:ss" (âm -> "00:00"). */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const DATE = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : DATE_TIME.format(d)
}

export function formatDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+07:00` : iso)
  return Number.isNaN(d.getTime()) ? iso : DATE.format(d)
}

/** Tin user do hệ thống lưu khi sinh viên bấm Xác nhận / Hủy trên thẻ (xem backend loop.py). */
export const CONFIRM_PREFIX = 'Xác nhận: '
export const CANCEL_PREFIX = 'Hủy: '

/**
 * Câu hỏi cuối của sinh viên chưa có câu trả lời (lượt bị lỗi — vd mô hình ngôn ngữ hết hạn mức —
 * nên chỉ lưu tin của sinh viên). Trả về nội dung để gửi lại; tin Xác nhận / Hủy không gửi lại.
 */
export function unansweredQuestion(messages: Message[]): string | null {
  const last = messages.at(-1)
  if (!last) return null
  if (last.vai_tro === 'assistant') {
    if (last.noi_dung.trim()) return null
    return unansweredQuestion(messages.slice(0, -1))
  }
  if (last.noi_dung.startsWith(CONFIRM_PREFIX) || last.noi_dung.startsWith(CANCEL_PREFIX))
    return null
  return last.noi_dung
}

/** Khung chat đang ở (gần) cuối -> tiếp tục tự cuộn theo chữ mới; đã cuộn lên đọc lại thì thôi. */
export function isNearBottom(
  el: { scrollTop: number; clientHeight: number; scrollHeight: number },
  threshold = 80,
): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold
}

/** Số thập phân kiểu Việt Nam, cố định `digits` chữ số: 3.25 -> "3,25", 20.5 -> "20,5". */
export function formatDecimal(value: number, digits: number): string {
  return value.toLocaleString('vi-VN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/**
 * Id câu hỏi được phép sửa: câu hỏi CUỐI CÙNG của sinh viên, không phải tin Xác nhận / Hủy, và
 * cuộc trò chuyện không còn thẻ chờ xác nhận (backend cũng kiểm tra lại, xem `sua_tu`).
 */
export function editableQuestionId(messages: Message[], pendingCards: number): number | null {
  if (pendingCards > 0) return null
  const last = messages.findLast((m) => m.vai_tro === 'user')
  if (!last) return null
  if (last.noi_dung.startsWith(CONFIRM_PREFIX) || last.noi_dung.startsWith(CANCEL_PREFIX))
    return null
  return last.id
}

/** Tham số `?tin=<id>` (bấm kết quả tìm kiếm): id tin nhắn cần cuộn tới, sai định dạng -> null. */
export function targetMessageId(search: string): number | null {
  const raw = new URLSearchParams(search).get('tin')
  if (!raw || !/^\d+$/.test(raw)) return null
  const id = Number(raw)
  return id > 0 && Number.isSafeInteger(id) ? id : null
}

/** Đường dẫn mở cuộc trò chuyện và cuộn tới một tin nhắn (kết quả tìm kiếm). */
export function messageLink(conversationId: number, messageId: number): string {
  return `/chat/${conversationId}?tin=${messageId}`
}
