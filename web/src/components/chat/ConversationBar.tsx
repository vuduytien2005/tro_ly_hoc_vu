import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Download, Pencil, Presentation, Printer, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import type { FontScale } from '../../lib/presentation'
import type { Conversation } from '../../lib/types'
import { FontButtons } from '../FontButtons'
import { downloadConversation } from './conversationActions'

const TOOL =
  'inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 hover:bg-page hover:text-primary disabled:opacity-50'

/**
 * Một hàng mỏng trên khung chat (nâng cấp 22/12/2026, gộp hai hàng cũ): thao tác với cuộc trò
 * chuyện đang mở (Đổi tên, Tải .txt, In / Lưu PDF) bên trái; chế độ trình bày + cỡ chữ bên phải.
 */
export function ConversationBar({
  conversationId,
  title,
  hasMessages,
  busy,
  onPrint,
  presentation,
}: {
  conversationId?: number
  title?: string
  hasMessages: boolean
  busy: boolean
  onPrint: () => void
  presentation: {
    allowed: boolean
    on: boolean
    onToggle: (on: boolean) => void
    scale: FontScale
    onScale: (s: FontScale) => void
  } | null
}) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const rename = useMutation({
    mutationFn: (tieu_de: string) =>
      api<Conversation>(`/api/conversations/${conversationId}`, {
        method: 'PATCH',
        json: { tieu_de },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  })
  const showActions = conversationId != null && hasMessages
  const showPresenter = presentation?.allowed ?? false
  if (!showActions && !showPresenter) return null

  const save = () => {
    const t = draft.trim()
    if (t && t !== title) rename.mutate(t)
    setEditing(false)
  }

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-1 border-b border-line bg-white px-3 py-1 print:hidden sm:px-4">
      {showActions &&
        (editing ? (
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save()
                if (e.key === 'Escape') setEditing(false)
              }}
              aria-label="Tiêu đề mới của cuộc trò chuyện"
              maxLength={200}
              className="h-8 min-w-0 max-w-md flex-1 rounded-lg border border-primary px-2 text-sm outline-none"
            />
            <button type="button" onClick={save} className={TOOL} aria-label="Lưu tiêu đề">
              <Check size={14} /> Lưu
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className={TOOL}
              aria-label="Hủy đổi tên"
            >
              <X size={14} />
            </button>
          </div>
        ) : (
          <div className="flex flex-1 flex-wrap items-center gap-0.5">
            <button
              type="button"
              className={TOOL}
              onClick={() => {
                setDraft(title ?? '')
                setEditing(true)
              }}
              title="Đổi tên cuộc trò chuyện"
            >
              <Pencil size={14} /> <span className="max-sm:hidden">Đổi tên</span>
            </button>
            <button
              type="button"
              className={TOOL}
              onClick={() => downloadConversation(conversationId!, title ?? 'Cuộc trò chuyện')}
              title="Tải về máy (.txt, kèm nguồn trích dẫn)"
            >
              <Download size={14} /> <span className="max-sm:hidden">Tải .txt</span>
            </button>
            <button
              type="button"
              className={TOOL}
              disabled={busy}
              onClick={onPrint}
              title="In hoặc lưu hội thoại kèm nguồn trích dẫn thành tệp PDF"
            >
              <Printer size={14} /> <span className="max-sm:hidden">In / Lưu PDF</span>
            </button>
          </div>
        ))}
      {!showActions && <div className="flex-1" />}
      {presentation && showPresenter && (
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-page">
            <input
              type="checkbox"
              checked={presentation.on}
              onChange={(e) => presentation.onToggle(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <Presentation size={14} /> Chế độ trình bày
          </label>
          {presentation.on && (
            <FontButtons scale={presentation.scale} onScale={presentation.onScale} />
          )}
        </div>
      )}
    </div>
  )
}
