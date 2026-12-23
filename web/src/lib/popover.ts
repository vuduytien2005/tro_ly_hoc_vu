interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Vị trí khung nổi so với nút bấm (px, tính từ góc trái trên của nút): căn giữa, nằm phía trên;
 * dịch ngang để không lọt ra ngoài khung cuộn, và lật xuống dưới khi phía trên không đủ chỗ.
 */
export function popoverOffset(
  anchor: Box,
  size: { width: number; height: number },
  bounds: Box,
  gap = 8,
): { left: number; top: number } {
  const wanted = (anchor.left + anchor.right) / 2 - size.width / 2
  const x = Math.max(bounds.left + gap, Math.min(wanted, bounds.right - gap - size.width))
  const roomAbove = anchor.top - bounds.top
  const roomBelow = bounds.bottom - anchor.bottom
  const below = roomAbove < size.height + 2 * gap && roomBelow > roomAbove
  return {
    left: x - anchor.left,
    top: below ? anchor.bottom - anchor.top + gap : -size.height - gap,
  }
}
