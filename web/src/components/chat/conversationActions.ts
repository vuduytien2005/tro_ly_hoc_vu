import { api } from '../../lib/api'
import { conversationText, exportFileName } from '../../lib/conversations'
import type { MessagesResponse } from '../../lib/types'

/** Tải cuộc trò chuyện về máy dạng .txt (kèm nguồn trích dẫn). Dùng ở thanh bên và trang chat. */
export async function downloadConversation(id: number, title: string): Promise<void> {
  try {
    const data = await api<MessagesResponse>(`/api/conversations/${id}/messages`)
    const text = conversationText(title, data.tin_nhan)
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = exportFileName(title)
    a.click()
    URL.revokeObjectURL(url)
  } catch {
    window.alert('Không tải được cuộc trò chuyện, vui lòng thử lại.')
  }
}
