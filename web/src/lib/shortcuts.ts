import { useEffect, useRef } from 'react'

/** Các thao tác có phím tắt ở giao diện sinh viên. */
export type ShortcutAction = 'search' | 'newChat' | 'composer' | 'help' | 'stop'

/** Bảng phím tắt (hiện trong hộp thoại "?"). */
export const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['Ctrl', 'K'], label: 'Tìm cuộc trò chuyện, tin nhắn' },
  { keys: ['Alt', 'N'], label: 'Cuộc trò chuyện mới' },
  { keys: ['/'], label: 'Đưa con trỏ vào ô nhập câu hỏi' },
  { keys: ['Esc'], label: 'Dừng câu trả lời đang viết / hủy sửa câu hỏi' },
  { keys: ['Enter'], label: 'Gửi câu hỏi (Shift+Enter: xuống dòng)' },
  { keys: ['?'], label: 'Mở bảng phím tắt này' },
]

export interface KeyInput {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  /** Đang gõ trong ô nhập (input, textarea, contenteditable). */
  typing: boolean
  /** Đang có hộp thoại mở (Esc thuộc về hộp thoại). */
  dialogOpen: boolean
  isComposing?: boolean
}

/** Phím -> thao tác, hoặc null. Phím một ký tự ("/", "?") không bắt khi đang gõ chữ. */
export function matchShortcut(e: KeyInput): ShortcutAction | null {
  if (e.isComposing) return null // đang gõ dấu bằng bộ gõ (Unikey/IME)
  const mod = e.ctrlKey || e.metaKey
  if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') return 'search'
  // code thay vì key: macOS Option+N sinh ký tự "˜"
  if (e.altKey && !mod && !e.shiftKey && e.code === 'KeyN') return 'newChat'
  if (e.key === 'Escape' && !e.dialogOpen) return 'stop'
  if (e.typing || mod || e.altKey) return null
  if (e.key === '/') return 'composer'
  if (e.key === '?') return 'help'
  return null
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (!(target instanceof HTMLInputElement)) return false
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range'].includes(target.type)
}

/**
 * Lắng nghe phím tắt trên cả trang; `handlers` chỉ cần có các thao tác mà nơi gọi xử lý.
 * Thao tác có handler -> chặn hành vi mặc định của trình duyệt (vd Ctrl+K của Chrome).
 */
export function useShortcuts(handlers: Partial<Record<ShortcutAction, () => void>>): void {
  const ref = useRef(handlers)
  useEffect(() => {
    ref.current = handlers
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = matchShortcut({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        typing: isTyping(e.target),
        dialogOpen: document.querySelector('[role="dialog"]') != null,
        isComposing: e.isComposing,
      })
      const handler = action && ref.current[action]
      if (!handler) return
      e.preventDefault()
      handler()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
