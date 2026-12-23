/**
 * Trang chat (nâng cấp 22/12/2026): mã đơn trong câu trả lời thành liên kết mở ngăn chi tiết ở
 * trang "Thủ tục của em"; nhãn trạng thái đơn in đậm thành huy hiệu màu.
 */

/** Mã đơn từ hệ thống QLSV, vd DT-2026-0208. */
const REQUEST_CODE = /DT-\d{4}-\d{4,}/g
const HREF_PREFIX = '#don:'

/**
 * Bọc mã đơn trong liên kết markdown `[DT-…](#don:DT-…)`. Bỏ qua đoạn code (`…`, ```…```) và mã
 * đã nằm trong một liên kết.
 */
export function linkRequestCodes(markdown: string): string {
  // Tách theo đoạn code để không sửa bên trong
  return markdown
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part.replace(REQUEST_CODE, (code, offset: number, whole: string) => {
            const before = whole.slice(Math.max(0, offset - 6), offset)
            // Đã là chữ của liên kết "[DT-…" hoặc là đích "(#don:DT-…" -> giữ nguyên
            if (before.endsWith('[') || before.endsWith(HREF_PREFIX)) return code
            return `[${code}](${HREF_PREFIX}${code})`
          }),
    )
    .join('')
}

/** Mã đơn từ href do linkRequestCodes tạo; không phải -> null. */
export function requestCodeFromHref(href: string | undefined): string | null {
  if (!href?.startsWith(HREF_PREFIX)) return null
  const code = href.slice(HREF_PREFIX.length)
  return /^DT-\d{4}-\d{4,}$/.test(code) ? code : null
}

/** Đường dẫn mở chi tiết đơn ở trang Thủ tục. */
export function requestDetailPath(code: string): string {
  return `/thu-tuc?don=${encodeURIComponent(code)}`
}

export type StatusTone = 'ok' | 'warn' | 'err' | 'neutral'

/** Nhãn trạng thái đơn (chữ in đậm trong câu trả lời) -> màu huy hiệu. */
const STATUS_TONES: Record<string, StatusTone> = {
  'hoàn tất': 'ok',
  'đã duyệt': 'ok',
  'đang xử lý': 'warn',
  'mới tạo': 'neutral',
  'chờ xử lý': 'neutral',
  'bị từ chối': 'err',
  'từ chối': 'err',
}

export function statusTone(text: string): StatusTone | null {
  return STATUS_TONES[text.trim().toLocaleLowerCase('vi')] ?? null
}

/** "12 giây", "1 phút 05 giây" — thời gian trợ lý đã làm việc. */
export function elapsedLabel(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  if (total < 60) return `${total} giây`
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m} phút ${String(s).padStart(2, '0')} giây`
}
