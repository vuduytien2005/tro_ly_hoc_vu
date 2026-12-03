// Nhập câu hỏi bằng giọng nói (Web Speech API của trình duyệt, tiếng Việt).
// Chrome / Edge hỗ trợ; Firefox chưa có -> nút micro không hiện. Âm thanh do TRÌNH DUYỆT gửi tới
// dịch vụ nhận dạng của hãng (Google / Microsoft), không đi qua backend của hệ thống; chữ nhận
// được chỉ điền vào ô nhập, sinh viên xem lại rồi mới bấm Gửi.
import { useEffect, useRef, useState } from 'react'

// Kiểu tối thiểu (TypeScript DOM lib chưa có SpeechRecognition)
interface RecognitionResult {
  readonly isFinal: boolean
  readonly 0: { readonly transcript: string }
}
interface RecognitionEvent {
  readonly results: ArrayLike<RecognitionResult>
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor
    webkitSpeechRecognition?: RecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Ghép phần đã gõ với phần vừa nói (cách nhau một dấu cách), cắt theo giới hạn ký tự. */
export function mergeTranscript(base: string, spoken: string, maxLength: number): string {
  const said = spoken.trim()
  if (!said) return base
  const head = base.trimEnd()
  return (head ? `${head} ${said}` : said).slice(0, maxLength)
}

/** Ghép mọi đoạn (đã chốt + đang nghe) thành một câu. */
export function joinResults(results: ArrayLike<{ 0: { transcript: string } }>): string {
  return Array.from(results, (r) => r[0].transcript).join('')
}

/** Mã lỗi của trình duyệt -> câu tiếng Việt cho sinh viên. */
export function speechErrorMessage(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null // chính em bấm dừng
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Trình duyệt chưa được phép dùng micro. Em bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.'
    case 'no-speech':
      return 'Chưa nghe thấy gì, em thử nói lại nhé.'
    case 'audio-capture':
      return 'Không tìm thấy micro trên máy.'
    case 'network':
      return 'Không kết nối được dịch vụ nhận giọng nói của trình duyệt.'
    default:
      return 'Chưa nhận được giọng nói, em thử lại hoặc gõ câu hỏi nhé.'
  }
}

export interface SpeechInput {
  supported: boolean
  listening: boolean
  error: string | null
  /** Bắt đầu nghe; `base` là chữ đang có trong ô, `onText` nhận cả câu đã ghép. */
  start: (base: string, onText: (text: string) => void) => void
  stop: () => void
}

export function useSpeechInput(maxLength: number): SpeechInput {
  const [supported] = useState(() => recognitionCtor() !== null)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<Recognition | null>(null)

  useEffect(() => () => ref.current?.abort(), [])

  function start(base: string, onText: (text: string) => void) {
    const Ctor = recognitionCtor()
    if (!Ctor || ref.current) return
    const rec = new Ctor()
    rec.lang = 'vi-VN'
    rec.interimResults = true // chữ hiện dần trong lúc nói
    rec.continuous = false // ngừng nói một lúc là tự dừng
    rec.onresult = (e) => onText(mergeTranscript(base, joinResults(e.results), maxLength))
    rec.onerror = (e) => setError(speechErrorMessage(e.error))
    rec.onend = () => {
      ref.current = null
      setListening(false)
    }
    ref.current = rec
    setError(null)
    setListening(true)
    try {
      rec.start()
    } catch {
      ref.current = null
      setListening(false)
      setError(speechErrorMessage(''))
    }
  }

  function stop() {
    ref.current?.stop()
  }

  return { supported, listening, error, start, stop }
}
