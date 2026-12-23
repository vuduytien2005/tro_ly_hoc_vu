/**
 * Câu báo cho trình đọc màn hình sau một lượt hỏi. Đang trả lời thì để trống: chữ chạy ra từng mẩu,
 * đọc theo sẽ ngắt quãng liên tục.
 */
export function turnAnnouncement(turn: {
  asked: boolean
  busy: boolean
  failed: boolean
  cards: number
}): string {
  if (!turn.asked || turn.busy || turn.failed) return ''
  return turn.cards > 0
    ? 'Trợ lý đã trả lời xong. Có đề xuất đang chờ em xác nhận.'
    : 'Trợ lý đã trả lời xong.'
}
