/** Phần tử nhận được tiêu điểm bàn phím bên trong hộp thoại. */
export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/**
 * Bấm Tab trong hộp thoại: vị trí cần nhảy tới, hoặc null khi cứ để trình duyệt tự chuyển.
 * `index` = vị trí đang đứng trong danh sách (-1: đang ở ngoài hoặc ở chính khung hộp thoại).
 */
export function trapTarget(index: number, count: number, backward: boolean): number | null {
  if (count === 0) return null
  if (backward) return index <= 0 ? count - 1 : null
  return index === -1 || index === count - 1 ? 0 : null
}
