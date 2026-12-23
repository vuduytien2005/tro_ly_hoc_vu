import { useEffect, useRef, useState, type RefObject } from 'react'
import { FOCUSABLE, trapTarget } from './focusTrap'
import { useEscape } from './useEscape'

/**
 * Hộp thoại dùng được bằng bàn phím: mở ra thì tiêu điểm vào trong, Tab chỉ đi vòng trong hộp,
 * Esc đóng, đóng xong tiêu điểm về lại nút đã mở. Gắn ref trả về vào phần tử role="dialog"
 * (kèm tabIndex={-1} và aria-modal="true").
 */
export function useDialog<T extends HTMLElement>(onClose: () => void): RefObject<T | null> {
  const ref = useRef<T>(null)
  // Ghi lúc render đầu, trước khi ô có autoFocus trong hộp thoại nhận tiêu điểm
  const [opener] = useState(() => document.activeElement)
  const first = useRef<HTMLElement | null>(null)
  useEscape(onClose)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    // StrictMode chạy effect hai lần -> nhớ ô autoFocus để lần sau trả tiêu điểm đúng chỗ
    if (!first.current) {
      const active = document.activeElement
      first.current = active instanceof HTMLElement && box.contains(active) ? active : box
    }
    first.current.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const active = document.activeElement as HTMLElement
      // Tiêu điểm đang ở một hộp thoại khác mở chồng lên -> để hộp thoại đó xử lý
      const dialog = active.closest('[role="dialog"]')
      if (dialog && !box.contains(dialog)) return
      const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0,
      )
      const index = items.indexOf(active)
      // Đứng ở phần tử không nằm trong danh sách nhưng vẫn trong hộp (vd vùng cuộn)
      if (index === -1 && active !== box && box.contains(active)) return
      const target = trapTarget(index, items.length, e.shiftKey)
      if (target == null) return
      e.preventDefault()
      items[target].focus()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [opener])
  return ref
}
