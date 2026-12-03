// Trạng thái mạng của trình duyệt (bổ sung 03/12/2026): wifi trường chập chờn thì báo rõ "mất
// mạng" và giữ câu hỏi lại, thay vì gửi đi rồi hiện lỗi chung chung.
// navigator.onLine = false là đáng tin (không có mạng); = true chỉ nghĩa là có kết nối nội bộ,
// còn máy chủ có trả lời không thì banner /health (StatusBanner) lo.
import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/** true khi trình duyệt có mạng; đổi ngay khi rớt / có lại mạng. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}

/** Lý do không cho gửi câu hỏi lúc mất mạng (hiện ở nút Gửi). */
export const OFFLINE_SEND_HINT = 'Đang mất mạng: câu hỏi được giữ lại, có mạng em bấm Gửi nhé'
