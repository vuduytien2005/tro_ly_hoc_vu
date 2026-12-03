// Báo trên tiêu đề tab khi trợ lý trả lời xong lúc em đang ở tab khác (bổ sung 03/12/2026).
// Câu trả lời có tra cứu mất 5–20 giây, sinh viên hay chuyển tab trong lúc chờ. Không dùng
// Notification API (phải xin quyền, dễ bị coi là làm phiền); chỉ đổi tiêu đề, quay lại tab thì trả về.

export type TabNoticeKind = 'answer' | 'confirm'

const LABELS: Record<TabNoticeKind, string> = {
  answer: 'Trợ lý đã trả lời',
  confirm: 'Cần em xác nhận',
}

/** Tiêu đề có dấu chấm báo, giữ tên trang gốc phía sau. */
export function noticeTitle(base: string, kind: TabNoticeKind): string {
  return `● ${LABELS[kind]} – ${stripNotice(base)}`
}

/** Bỏ phần báo (nếu có) để lấy lại tên trang gốc. */
export function stripNotice(title: string): string {
  return title.replace(/^● [^–]+ – /, '')
}

/** Đang ở tab khác thì đổi tiêu đề; quay lại tab thì trả về tên gốc. */
export function notifyIfHidden(kind: TabNoticeKind, doc: Document = document): void {
  if (!doc.hidden) return
  doc.title = noticeTitle(doc.title, kind)
  const restore = () => {
    if (doc.hidden) return
    doc.title = stripNotice(doc.title)
    doc.removeEventListener('visibilitychange', restore)
  }
  doc.removeEventListener('visibilitychange', restore)
  doc.addEventListener('visibilitychange', restore)
}
