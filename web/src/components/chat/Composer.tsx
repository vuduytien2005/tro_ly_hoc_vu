import { Mic, SendHorizontal, Square, StopCircle } from 'lucide-react'
import { charCounter } from '../../lib/conversations'
import { loadDraft, saveDraft } from '../../lib/drafts'
import { useSpeechInput } from '../../lib/speech'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

/** id ô nhập: phím tắt "/" đưa con trỏ vào đây (ChatPage). */
export const COMPOSER_INPUT_ID = 'composer-input'
const MAX_HEIGHT = 200
const MAX_LENGTH = 2000 // khớp giới hạn backend (schemas.py)

/** Câu điền sẵn từ ngoài (chế độ trình bày); `n` tăng mỗi lần bấm để điền lại cùng một câu. */
export interface Draft {
  text: string
  n: number
}

/** Ô nhập tự giãn: Enter gửi, Shift+Enter xuống dòng. `toolbar` hiện phía trên ô nhập. */
export function Composer({
  disabled,
  onSend,
  onStop,
  draft,
  draftKey,
  sendBlocked,
  toolbar,
}: {
  disabled: boolean
  onSend: (text: string) => void
  /** Có khi trợ lý đang trả lời: nút Gửi đổi thành nút Dừng. */
  onStop?: () => void
  draft?: Draft | null
  /** Khóa lưu nháp (lib/drafts.ts) của hội thoại đang mở; không có thì không lưu nháp. */
  draftKey?: string
  /** Có lý do (vd mất mạng) thì chưa cho gửi; chữ vẫn giữ trong ô nhập. */
  sendBlocked?: string
  toolbar?: ReactNode
}) {
  // Khởi tạo bằng draft: đến từ nút "Hỏi trợ lý" ở trang khác thì ô nhập được tạo khi draft đã có
  // sẵn (seenDraft khởi tạo bằng chính draft nên khối bên dưới không điền lại)
  const [text, setText] = useState(() => draft?.text ?? (draftKey ? loadDraft(draftKey) : ''))
  const ref = useRef<HTMLTextAreaElement>(null)
  const speech = useSpeechInput(MAX_LENGTH)

  // Điền câu soạn sẵn vào ô nhập (KHÔNG gửi): người trình bày nói xong mới bấm Gửi.
  // Cập nhật state ngay trong lúc render khi `draft` đổi (mẫu "điều chỉnh state theo prop").
  const [seenDraft, setSeenDraft] = useState<Draft | null | undefined>(draft)
  if (draft !== seenDraft) {
    setSeenDraft(draft)
    if (draft) setText(draft.text)
  }
  // Đổi hội thoại -> hiện nháp của hội thoại đó. Chạy SAU khối draft ở trên: hủy sửa câu hỏi
  // (draft rỗng + khóa trở lại) thì nháp đang gõ trước khi bấm "Sửa" được trả lại.
  // Khóa thành undefined (đang sửa câu hỏi) thì giữ nguyên chữ câu hỏi đang sửa.
  const [seenKey, setSeenKey] = useState(draftKey)
  if (draftKey !== seenKey) {
    setSeenKey(draftKey)
    if (draftKey) setText(loadDraft(draftKey))
  }
  useEffect(() => {
    if (draftKey) saveDraft(draftKey, text)
  }, [draftKey, text])
  useEffect(() => {
    if (draft) ref.current?.focus()
  }, [draft])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
  }, [text])

  function submit() {
    const value = text.trim()
    if (!value || disabled || sendBlocked) return
    speech.stop()
    onSend(value)
    setText('')
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: đang gõ dấu bằng bộ gõ (Unikey/IME) -> Enter không phải lệnh gửi
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="border-t border-line bg-gradient-to-b from-white to-page px-3 pb-3 pt-3 sm:px-6">
      <div className="mx-auto max-w-3xl">
        {toolbar}
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-sm transition focus-within:border-primary focus-within:shadow-md focus-within:ring-4 focus-within:ring-primary/10">
          <textarea
            ref={ref}
            id={COMPOSER_INPUT_ID}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_LENGTH}
            placeholder="Hỏi về quy chế, điểm, lịch thi, thủ tục…"
            aria-label="Nội dung tin nhắn"
            className="max-h-[200px] min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 outline-none placeholder:truncate"
          />
          {speech.supported && (
            <button
              type="button"
              onClick={() =>
                speech.listening
                  ? speech.stop()
                  : speech.start(text, (t) => {
                      setText(t)
                      ref.current?.focus()
                    })
              }
              aria-pressed={speech.listening}
              aria-label={speech.listening ? 'Dừng nghe' : 'Nói câu hỏi'}
              title={
                speech.listening
                  ? 'Đang nghe… bấm để dừng'
                  : 'Nói câu hỏi bằng tiếng Việt (trình duyệt gửi giọng nói tới dịch vụ nhận dạng của hãng; em xem lại chữ rồi mới bấm Gửi)'
              }
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                speech.listening
                  ? 'animate-pulse bg-err-bg text-err'
                  : 'text-slate-500 hover:bg-page hover:text-primary'
              }`}
            >
              {speech.listening ? <Square size={18} /> : <Mic size={20} />}
            </button>
          )}
          {onStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Dừng trả lời"
              title="Dừng trả lời (thao tác đang chạy dở vẫn hoàn tất và được ghi nhật ký)"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line text-slate-700 hover:bg-page"
            >
              <StopCircle size={20} />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={disabled || !text.trim() || !!sendBlocked}
              aria-label="Gửi"
              title={sendBlocked}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white hover:bg-primary-dark disabled:opacity-40"
            >
              <SendHorizontal size={20} />
            </button>
          )}
        </div>
        <p className="mt-2 flex text-xs text-slate-400">
          <span className="flex-1 text-center" aria-live="polite">
            {speech.listening ? (
              <span className="font-medium text-err">Đang nghe… em nói câu hỏi nhé</span>
            ) : speech.error ? (
              <span className="text-warn">{speech.error}</span>
            ) : (
              <>
                Câu trả lời do AI tạo, hãy đối chiếu văn bản gốc.
                {/* máy có bàn phím: gợi ý bảng phím tắt (lib/shortcuts.ts) */}
                <span className="max-md:hidden"> Bấm ? để xem phím tắt.</span>
              </>
            )}
          </span>
          {charCounter(text.length, MAX_LENGTH) && (
            <span
              aria-live="polite"
              className={text.length >= MAX_LENGTH ? 'font-medium text-err' : 'text-warn'}
            >
              {charCounter(text.length, MAX_LENGTH)}
            </span>
          )}
        </p>
      </div>
    </div>
  )
}
