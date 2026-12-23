import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  CircleAlert,
  CircleCheck,
  Info,
  Pencil,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useParams } from 'react-router'
import { AnswerText, SourceList, VerificationBadge } from '../components/chat/Answer'
import { COMPOSER_INPUT_ID, Composer, type Draft } from '../components/chat/Composer'
import { ConversationBar } from '../components/chat/ConversationBar'
import { LiveProgress } from '../components/chat/LiveProgress'
import { Feedback } from '../components/chat/Feedback'
import { PrintableConversation } from '../components/chat/PrintableConversation'
import { PendingActionCard, type CardState } from '../components/chat/PendingActionCard'
import { toolLabel, type ToolChip } from '../components/chat/ToolChips'
import { TracePanel } from '../components/chat/TracePanel'
import { Tn7Bar } from '../components/chat/Tn7Bar'
import { ApiError, api } from '../lib/api'
import { turnAnnouncement } from '../lib/announce'
import { useAuth } from '../lib/auth'
import { EMBLEM_SRC, givenName, initials } from '../lib/branding'
import { DEMO_PROMPTS } from '../lib/demoPrompts'
import { draftKey } from '../lib/drafts'
import { OFFLINE_SEND_HINT, useOnline } from '../lib/online'
import { ACTION_AFFECTED_KEYS, OVERVIEW_QUERY } from '../lib/overview'
import { suggestionsFor } from '../lib/suggestions'
import { answerCopyText, dayBreaks, dayLabel, formatTime } from '../lib/conversations'
import {
  CANCEL_PREFIX,
  CONFIRM_PREFIX,
  editableQuestionId,
  isNearBottom,
  targetMessageId,
  unansweredQuestion,
} from '../lib/format'
import { fetchHealth, isRetryable } from '../lib/health'
import { readPrefill } from '../lib/reminders'
import { flowReducer, initialFlow } from '../lib/flow'
import { traceKey, useFontScale, usePresentationMode, useWideScreen } from '../lib/presentation'
import { printTitle } from '../lib/printConversation'
import { useShortcuts } from '../lib/shortcuts'
import { notifyIfHidden } from '../lib/tabNotice'
import { postSse } from '../lib/sse'
import { countMessage, useTn7Enabled, useTn7Session } from '../lib/tn7'
import type {
  AgentEvent,
  Citation,
  Conversation,
  Message,
  MessagesResponse,
  PendingAction,
  Verification,
} from '../lib/types'
import { ASK_STAFF_PROMPT } from '../lib/verification'

/** Lượt đang chạy (đang stream) — hiển thị tạm cho tới khi tải lại tin nhắn từ server. */
interface LiveTurn {
  userText: string
  text: string
  chips: ToolChip[]
  citations: Citation[] | null
  verifying: boolean
  verification: Verification | null
  breakNext: boolean // có tool chen giữa -> đoạn chữ tiếp theo xuống đoạn mới
  notice: string | null // vd đang dùng mô hình dự phòng (chậm hơn)
  finished: boolean
  stopped?: boolean // sinh viên bấm "Dừng"
}

/** Chờ backend lưu phần câu trả lời đã dừng (nó nhận ra mất kết nối gần như ngay) rồi tải lại. */
const STOP_REFRESH_MS = 1000

/**
 * Chưa tới được máy chủ (rớt mạng, backend đang khởi động lại): thẻ có thể vẫn đang chờ nên giữ nút
 * cho bấm lại. Bấm lại an toàn: backend khóa thẻ, thẻ đã xử lý thì trả 409 chứ không chạy lần hai.
 */
function canRetryCard(err: unknown): boolean {
  return !(err instanceof ApiError) || err.status === 0 || err.status >= 500
}

/** Lỗi hiển thị dưới cuộc trò chuyện; `retryText` = tin nhắn gửi lại khi bấm "Thử lại". */
interface ChatError {
  text: string
  retryText?: string
}

interface CardOverride {
  state: CardState | 'an'
  error?: string
}

export default function ChatPage() {
  const { id } = useParams()
  const conversationId = id ? Number(id) : null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const online = useOnline()

  const [live, setLive] = useState<LiveTurn | null>(null)
  const [asked, setAsked] = useState(false) // đã hỏi ít nhất một câu từ lúc mở trang
  const [flow, dispatchFlow] = useReducer(flowReducer, initialFlow)
  const [error, setError] = useState<ChatError | null>(null)
  const lastTextRef = useRef<string | null>(null)
  const [liveCards, setLiveCards] = useState<PendingAction[]>([])
  const [overrides, setOverrides] = useState<Record<string, CardOverride>>({})
  const abortRef = useRef<AbortController | null>(null)
  const stoppedRef = useRef(false)
  const justCreatedRef = useRef<number | null>(null)
  // Đang tạo hội thoại cho câu đầu tiên: chưa có luồng trả lời nên `busy` còn false. Ref chặn cú bấm
  // thứ hai đến trước lần vẽ lại, state để khóa nút.
  const creatingRef = useRef(false)
  const [creating, setCreating] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  // Chỉ tự cuộn theo chữ mới khi đang ở cuối; cuộn lên đọc lại thì giữ nguyên + hiện nút xuống cuối
  const stickRef = useRef(true)
  // Nút hiện cho hội thoại nào (đổi hội thoại -> tự ẩn, không cần effect)
  const [jumpFor, setJumpFor] = useState<number | null | undefined>(undefined)
  const showJump = jumpFor === conversationId
  const jumpToBottom = useCallback(() => {
    stickRef.current = true
    setJumpFor(undefined)
    bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [printedAt, setPrintedAt] = useState(() => new Date())
  // Đang sửa câu hỏi vừa gửi (gắn với hội thoại: chuyển hội thoại khác thì tự bỏ)
  const [editing, setEditing] = useState<{ convId: number; id: number } | null>(null)

  // Chuông nhắc việc chuyển sang /chat kèm câu hỏi soạn sẵn: đặt vào ô nhập (không tự gửi),
  // rồi xóa state để tải lại trang không đặt lại lần nữa.
  const location = useLocation()
  const prefill = readPrefill(location.state)
  const [seenPrefillKey, setSeenPrefillKey] = useState<string | null>(null)
  if (prefill && location.key !== seenPrefillKey) {
    setSeenPrefillKey(location.key)
    setDraft((d) => ({ text: prefill, n: (d?.n ?? 0) + 1 }))
  }
  useEffect(() => {
    if (prefill) navigate(location.pathname, { replace: true, state: null })
  }, [prefill, navigate, location.pathname])

  // Chế độ trình bày: chỉ khi backend bật CHE_DO_TRINH_BAY (dùng chung query /health với banner)
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
    retry: false,
  })
  const wideScreen = useWideScreen()
  const presentationAllowed = health.data?.che_do_trinh_bay === true && wideScreen
  const [presentationOn, setPresentationOn] = usePresentationMode()
  const presenting = presentationAllowed && presentationOn
  const [fontScale, setFontScale] = useFontScale()
  // Buổi thử TN7 (?tn7=1): thanh cho người điều phối, đếm tin nhắn mỗi lần gửi
  const tn7On = useTn7Enabled(location.search)
  const [tn7, updateTn7] = useTn7Session()
  const convIdRef = useRef<number | null>(conversationId)
  useEffect(() => {
    convIdRef.current = conversationId
  }, [conversationId])
  const refreshTrace = useCallback(
    (convId: number | null = convIdRef.current) =>
      queryClient.invalidateQueries({ queryKey: traceKey(convId) }),
    [queryClient],
  )

  const messages = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => api<MessagesResponse>(`/api/conversations/${conversationId}/messages`),
    enabled: conversationId != null,
  })

  // Chuyển hội thoại -> hủy luồng đang chạy, xóa trạng thái tạm.
  // Ngoại lệ: vừa tạo hội thoại mới trong lượt gửi đầu tiên (URL đổi nhưng luồng phải giữ).
  useEffect(() => {
    if (justCreatedRef.current != null && justCreatedRef.current === conversationId) {
      justCreatedRef.current = null
      return
    }
    abortRef.current?.abort()
    setLive(null)
    setError(null)
    setLiveCards([])
    setOverrides({})
    dispatchFlow({ type: 'reset' })
  }, [conversationId])

  useEffect(() => () => abortRef.current?.abort(), [])

  useEffect(() => {
    if (stickRef.current) bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.data, live?.text, live?.chips.length, liveCards.length])
  // Đổi hội thoại -> về cuối
  useEffect(() => {
    stickRef.current = true
  }, [conversationId])

  // Mở từ kết quả tìm kiếm (?tin=<id>): cuộn tới tin đó + tô sáng, KHÔNG tự cuộn xuống cuối nữa.
  // Effect này đặt SAU effect "về cuối" ở trên nên chạy sau nó trong cùng lần vẽ.
  const target = targetMessageId(location.search)
  const [highlightId, setHighlightId] = useState<number | null>(null)
  // Cập nhật state ngay trong lúc render khi có ?tin mới (mẫu "điều chỉnh state theo prop")
  const [seenTargetKey, setSeenTargetKey] = useState<string | null>(null)
  if (target != null && messages.data && location.key !== seenTargetKey) {
    setSeenTargetKey(location.key)
    if (messages.data.tin_nhan.some((m) => m.id === target)) {
      setHighlightId(target)
      setJumpFor(conversationId) // hiện nút "Cuộn xuống cuối"
    }
  }
  useEffect(() => {
    if (target == null || !messages.data) return
    const el = document.getElementById(`tin-${target}`)
    if (el) {
      stickRef.current = false
      el.scrollIntoView({ block: 'center' })
    }
    // Bỏ ?tin khỏi địa chỉ: tải lại trang / tin mới về thì không nhảy lại
    navigate(location.pathname, { replace: true })
  }, [target, messages.data, navigate, location.pathname])

  const busy = live != null && !live.finished
  /** Nút "Hỏi cán bộ" dưới câu trả lời chưa đủ căn cứ: điền sẵn ô chat, sinh viên tự gửi. */
  const askStaff = useCallback(
    () => setDraft((d) => ({ text: ASK_STAFF_PROMPT, n: (d?.n ?? 0) + 1 })),
    [],
  )

  const onEvent = useCallback(
    (event: AgentEvent) => {
      dispatchFlow(event) // sơ đồ luồng (chế độ trình bày)
      switch (event.event) {
        case 'token':
          setLive(
            (t) =>
              t && {
                ...t,
                text: t.text + (t.breakNext && t.text ? '\n\n' : '') + event.data.text,
                breakNext: false,
              },
          )
          break
        case 'reset_text':
          setLive((t) => t && { ...t, text: '', breakNext: false })
          break
        case 'tool_start':
          setLive(
            (t) =>
              t && {
                ...t,
                breakNext: true,
                chips: [
                  ...t.chips,
                  {
                    ten: event.data.ten,
                    nhan: toolLabel(event.data.ten, event.data.nhan),
                    trang_thai: 'dang_chay',
                  },
                ],
              },
          )
          break
        case 'tool_end':
          setLive((t) => {
            if (!t) return t
            const chips = [...t.chips]
            const i = chips.findLastIndex(
              (c) => c.ten === event.data.ten && c.trang_thai === 'dang_chay',
            )
            if (i >= 0)
              chips[i] = {
                ...chips[i],
                trang_thai: event.data.trang_thai === 'thanh_cong' ? 'thanh_cong' : 'loi',
              }
            return { ...t, chips }
          })
          refreshTrace()
          break
        case 'citations':
          setLive((t) => t && { ...t, citations: event.data })
          break
        case 'verifying':
          setLive((t) => t && { ...t, verifying: true })
          break
        case 'verification':
          setLive((t) => t && { ...t, verifying: false, verification: event.data })
          break
        case 'pending_action':
          setLiveCards((cards) => [...cards.filter((c) => c.ma !== event.data.ma), event.data])
          // Thẻ vừa xác nhận quay lại kèm biểu mẫu bổ sung (MCP elicitation) -> hiện lại thẻ
          setOverrides((o) => {
            const { [event.data.ma]: _hidden, ...rest } = o
            return rest
          })
          refreshTrace()
          break
        case 'notice':
          setLive((t) => t && { ...t, notice: event.data.text })
          break
        case 'error':
          // Lỗi trong luồng (vd mô hình ngôn ngữ quá tải / sai khóa API) -> cho thử lại nếu hợp lý
          setError({
            text: event.data.detail,
            retryText: isRetryable(event.data.code)
              ? (lastTextRef.current ?? undefined)
              : undefined,
          })
          break
        case 'done':
          refreshTrace()
          break
      }
    },
    [refreshTrace],
  )

  /** Chạy một luồng SSE rồi tải lại tin nhắn đã lưu ở server. */
  const runStream = useCallback(
    async (convId: number, path: string, body: unknown, userText: string) => {
      const controller = new AbortController()
      abortRef.current = controller
      setError(null)
      setAsked(true)
      setLive({
        userText,
        text: '',
        chips: [],
        citations: null,
        verifying: false,
        verification: null,
        breakNext: false,
        notice: null,
        finished: false,
      })
      dispatchFlow({ type: 'start' })
      try {
        await postSse(path, body, onEvent, controller.signal)
      } catch (err) {
        dispatchFlow({ type: 'reset' }) // bấm Dừng / đổi hội thoại / mất kết nối -> sơ đồ về nghỉ
        if (controller.signal.aborted) return
        throw err
      } finally {
        if (controller.signal.aborted && stoppedRef.current) {
          // Bấm "Dừng": giữ phần chữ đã hiện, backend lưu nó kèm ghi chú "đã dừng" -> tải lại
          stoppedRef.current = false
          setLive((t) => t && { ...t, finished: true, stopped: true })
          await new Promise((r) => setTimeout(r, STOP_REFRESH_MS))
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['messages', convId] }),
            queryClient.invalidateQueries({ queryKey: ['conversations'] }),
            refreshTrace(convId),
          ])
          if (abortRef.current === controller) {
            // chưa có lượt mới -> bỏ bản tạm, hiện bản đã lưu
            setLive(null)
            setLiveCards([])
          }
        } else if (!controller.signal.aborted) {
          setLive((t) => t && { ...t, finished: true })
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['messages', convId] }),
            queryClient.invalidateQueries({ queryKey: ['conversations'] }),
            refreshTrace(convId),
          ])
          // Em đang ở tab khác -> báo trên tiêu đề tab (thẻ xác nhận đang chờ thì báo cần xác nhận)
          const saved = queryClient.getQueryData<MessagesResponse>(['messages', convId])
          notifyIfHidden(saved?.hanh_dong_cho_xac_nhan?.length ? 'confirm' : 'answer')
          if (abortRef.current === controller) {
            // sinh viên có thể đã hỏi câu mới trong lúc tải lại -> không xóa lượt mới đó
            setLive(null)
            setLiveCards([])
          }
        }
      }
    },
    [onEvent, queryClient, refreshTrace],
  )

  /** Dừng câu trả lời đang viết. Công cụ đang chạy dở vẫn chạy xong và được ghi nhật ký. */
  function stop() {
    stoppedRef.current = true
    abortRef.current?.abort()
  }

  function startEdit(message: Message) {
    if (conversationId == null) return
    setEditing({ convId: conversationId, id: message.id })
    setDraft((d) => ({ text: message.noi_dung, n: (d?.n ?? 0) + 1 }))
  }

  function cancelEdit() {
    setEditing(null)
    setDraft((d) => ({ text: '', n: (d?.n ?? 0) + 1 }))
  }

  async function send(text: string) {
    if (creatingRef.current) return
    if (!online) {
      // Nút gợi ý gọi thẳng send(): mất mạng thì chỉ điền câu vào ô nhập (nháp được giữ), không gửi
      setDraft((d) => ({ text, n: (d?.n ?? 0) + 1 }))
      return
    }
    let convId = conversationId
    const edit = editing && editing.convId === convId ? editing : null
    setEditing(null)
    if (tn7On) updateTn7(countMessage)
    stickRef.current = true // vừa gửi câu hỏi -> theo dõi câu trả lời
    setJumpFor(undefined)
    lastTextRef.current = text
    try {
      if (convId == null) {
        creatingRef.current = true
        setCreating(true)
        try {
          const created = await api<Conversation>('/api/conversations', {
            method: 'POST',
            json: {},
          })
          convId = created.id
        } finally {
          creatingRef.current = false
          setCreating(false)
        }
        justCreatedRef.current = convId
        navigate(`/chat/${convId}`, { replace: true })
      }
      if (edit) {
        // Ẩn ngay lượt cũ (câu hỏi + trả lời); backend xóa nó trước khi chạy lượt mới
        queryClient.setQueryData<MessagesResponse>(
          ['messages', convId],
          (old) => old && { ...old, tin_nhan: old.tin_nhan.filter((m) => m.id < edit.id) },
        )
      }
      await runStream(
        convId,
        `/api/conversations/${convId}/messages`,
        edit ? { noi_dung: text, sua_tu: edit.id } : { noi_dung: text },
        text,
      )
    } catch (err) {
      // Sửa bị từ chối (vd lượt đã tạo thao tác cần xác nhận) -> hiện lại lượt cũ
      if (edit) queryClient.invalidateQueries({ queryKey: ['messages', convId] })
      const apiError = err instanceof ApiError ? err : null
      setError({
        text: apiError?.message ?? 'Không gửi được tin nhắn, vui lòng thử lại.',
        retryText: !apiError || isRetryable(apiError.code, apiError.status) ? text : undefined,
      })
    }
  }

  async function confirm(action: PendingAction) {
    if (conversationId == null) return
    setOverrides((o) => ({ ...o, [action.ma]: { state: 'an' } }))
    try {
      await runStream(
        conversationId,
        `/api/actions/${action.ma}/confirm`,
        undefined,
        CONFIRM_PREFIX + action.mo_ta,
      )
    } catch (err) {
      // Lỗi trước khi mở luồng: 409 đã xử lý / hết hạn, 403...
      const expired = err instanceof ApiError && err.code === 'HANH_DONG_HET_HAN'
      setOverrides((o) => ({
        ...o,
        [action.ma]: {
          state: expired ? 'het_han' : canRetryCard(err) ? 'cho' : 'loi',
          error: err instanceof ApiError ? err.message : 'Không thực hiện được, vui lòng thử lại.',
        },
      }))
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      refreshTrace()
    } finally {
      // Hành động đã chạy (đăng ký / hủy lớp, gửi đơn, gia hạn sách...): trang Học tập, Thủ tục
      // và nhắc việc đọc lại ngay, không đợi hết staleTime 5 phút (sửa 30/11/2026)
      for (const queryKey of ACTION_AFFECTED_KEYS) queryClient.invalidateQueries({ queryKey })
    }
  }

  async function submitInput(
    action: PendingAction,
    data: Record<string, string | number | boolean>,
  ) {
    if (conversationId == null) return
    setOverrides((o) => ({ ...o, [action.ma]: { state: 'an' } }))
    try {
      // Không hiện giá trị vừa điền trong khung chat (dữ liệu cá nhân, không qua trợ lý AI)
      await runStream(
        conversationId,
        `/api/actions/${action.ma}/input`,
        { du_lieu: data },
        'Đã gửi thông tin bổ sung qua biểu mẫu',
      )
    } catch (err) {
      // 422: dữ liệu chưa hợp lệ -> thẻ vẫn chờ bổ sung, hiện lỗi trên thẻ
      const invalid = err instanceof ApiError && err.code === 'DU_LIEU_BO_SUNG_KHONG_HOP_LE'
      setOverrides((o) => ({
        ...o,
        [action.ma]: {
          state: invalid || canRetryCard(err) ? 'cho' : 'loi',
          error: err instanceof ApiError ? err.message : 'Không gửi được, vui lòng thử lại.',
        },
      }))
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      refreshTrace()
    } finally {
      // Đơn được tạo ở bước này (không phải lúc bấm Xác nhận) -> trang Thủ tục đọc lại
      for (const queryKey of ACTION_AFFECTED_KEYS) queryClient.invalidateQueries({ queryKey })
    }
  }

  async function cancel(action: PendingAction) {
    if (conversationId == null) return
    setOverrides((o) => ({ ...o, [action.ma]: { state: 'dang_xu_ly' } }))
    try {
      await api(`/api/actions/${action.ma}/cancel`, { method: 'POST' })
      setOverrides((o) => ({ ...o, [action.ma]: { state: 'an' } }))
      setLiveCards((cards) => cards.filter((c) => c.ma !== action.ma))
      dispatchFlow({ type: 'reset' }) // hủy không qua luồng SSE -> sơ đồ thôi "chờ xác nhận"
    } catch (err) {
      setOverrides((o) => ({
        ...o,
        [action.ma]: {
          state: canRetryCard(err) ? 'cho' : 'loi',
          error: err instanceof ApiError ? err.message : 'Không hủy được, vui lòng thử lại.',
        },
      }))
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }),
      refreshTrace(),
    ])
  }

  // Thẻ hiển thị = thẻ còn hiệu lực từ server + thẻ vừa sinh trong luồng, trừ thẻ đã ẩn
  const cards = dedupe([...(messages.data?.hanh_dong_cho_xac_nhan ?? []), ...liveCards]).filter(
    (c) => overrides[c.ma]?.state !== 'an',
  )
  // Câu đầu của hội thoại mới: trang chuyển sang /chat/<id> và tải tin nhắn khi server đã lưu câu
  // hỏi -> bỏ câu đó khỏi danh sách trong lúc bong bóng đang trả lời còn hiện nó (khỏi hiện hai lần)
  const history = withoutLiveQuestion(messages.data?.tin_nhan ?? [], live?.userText)
  const newDays = dayBreaks(history)
  const editableId = busy ? null : editableQuestionId(history, cards.length)
  const editingId = editing?.convId === conversationId ? editing.id : null
  // Phím tắt của trang chat (phím chung ở StudentLayout): "/" vào ô nhập, Esc dừng / hủy sửa
  useShortcuts({
    composer: () => document.getElementById(COMPOSER_INPUT_ID)?.focus(),
    stop: busy ? stop : editingId != null ? cancelEdit : undefined,
  })
  const empty = conversationId == null || (messages.isSuccess && history.length === 0 && !live)
  // Lượt trước bị lỗi (vd mô hình hết hạn mức) rồi tải lại trang -> câu hỏi cuối chưa có trả lời
  const unanswered =
    messages.isSuccess && !live && !error && cards.length === 0 ? unansweredQuestion(history) : null

  // Tải lại thất bại khi đã có tin nhắn (rớt mạng chốc lát) -> giữ nguyên những gì đang hiện
  const notFound = messages.error instanceof ApiError && messages.error.status === 404
  if (messages.isError && (notFound || !messages.data)) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-slate-500">
        {notFound
          ? 'Không tìm thấy cuộc trò chuyện.'
          : 'Không tải được tin nhắn, vui lòng thử lại.'}
      </div>
    )
  }

  const presenterToolbar = presenting && (
    <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="Câu hỏi soạn sẵn">
      {DEMO_PROMPTS.map((p) => (
        <button
          key={p.label}
          type="button"
          disabled={busy}
          title={p.text}
          onClick={() => setDraft((d) => ({ text: p.text, n: (d?.n ?? 0) + 1 }))}
          className="rounded-full border border-line bg-slate-50 px-3 py-1 text-xs hover:border-primary hover:text-primary disabled:opacity-50"
        >
          {p.label}
        </button>
      ))}
    </div>
  )

  // Câu trả lời cuối: luôn hiện nút sao chép / đánh giá (các câu cũ hiện khi rê chuột)
  const lastAssistantId = history.findLast((m) => m.vai_tro === 'assistant')?.id
  const conversationTitle = queryClient
    .getQueryData<Conversation[]>(['conversations'])
    ?.find((c) => c.id === conversationId)?.tieu_de

  return (
    <>
      <div className="flex h-full flex-col print:hidden">
        {/* Trình đọc màn hình: báo khi trả lời xong, không đọc từng mẩu chữ đang chạy ra */}
        <p className="sr-only" role="status">
          {turnAnnouncement({ asked, busy, failed: error != null, cards: cards.length })}
        </p>
        {tn7On && <Tn7Bar state={tn7} update={updateTn7} />}
        <ConversationBar
          conversationId={conversationId ?? undefined}
          title={conversationTitle}
          hasMessages={history.length > 0}
          busy={busy}
          onPrint={() => printConversation(conversationTitle, setPrintedAt)}
          presentation={{
            allowed: presentationAllowed,
            on: presentationOn,
            onToggle: setPresentationOn,
            scale: fontScale,
            onScale: setFontScale,
          }}
        />
        <div className="flex min-h-0 flex-1 max-lg:flex-col">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div
              className="min-h-0 flex-1 overflow-y-auto"
              onScroll={(e) => {
                const near = isNearBottom(e.currentTarget)
                stickRef.current = near
                setJumpFor(near ? undefined : conversationId)
              }}
            >
              <div className="mx-auto max-w-3xl px-3 py-6 sm:px-6">
                {empty && !live && <Welcome onPick={send} disabled={busy || creating} />}

                {history.map((m) => (
                  <Fragment key={m.id}>
                    {newDays.has(m.id) && <DayDivider label={dayLabel(m.created_at)} />}
                    <div
                      id={`tin-${m.id}`}
                      className={m.id === highlightId ? 'search-hit scroll-mt-4' : 'scroll-mt-4'}
                    >
                      <MessageView
                        message={m}
                        last={m.id === lastAssistantId}
                        onAskStaff={askStaff}
                        editing={m.id === editingId}
                        onEdit={m.id === editableId ? () => startEdit(m) : undefined}
                      />
                    </div>
                  </Fragment>
                ))}

                {!live && !busy && history.at(-1)?.vai_tro === 'assistant' && (
                  <FollowUps items={messages.data?.goi_y ?? []} onPick={send} />
                )}

                {live && (
                  <>
                    <UserBubble text={live.userText} />
                    <AssistantBubble meta={live.finished ? 'vừa xong' : 'đang trả lời'}>
                      {live.notice && (
                        <p className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
                          <Info size={14} className="shrink-0" /> {live.notice}
                        </p>
                      )}
                      <LiveProgress
                        chips={live.chips}
                        streaming={!!live.text}
                        finished={live.finished}
                      />
                      {live.text && (
                        <AnswerText
                          text={live.text}
                          citations={live.citations}
                          verification={live.verification}
                        />
                      )}
                      {live.stopped && (
                        <p className="mt-2 text-xs italic text-slate-500">Đã dừng câu trả lời.</p>
                      )}
                      <SourceList citations={live.citations} />
                      <VerificationBadge
                        verification={live.verification}
                        verifying={live.verifying && !live.finished}
                        onAskStaff={busy ? undefined : askStaff}
                      />
                    </AssistantBubble>
                  </>
                )}

                {cards.map((action) => (
                  <PendingActionCard
                    key={action.ma}
                    action={action}
                    state={(overrides[action.ma]?.state as CardState | undefined) ?? 'cho'}
                    error={overrides[action.ma]?.error}
                    onConfirm={() => confirm(action)}
                    onCancel={() => cancel(action)}
                    onSubmitInput={(data) => submitInput(action, data)}
                  />
                ))}

                {unanswered && (
                  <div className="my-3 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    <CircleAlert size={18} className="mt-0.5 shrink-0" />
                    <span className="flex-1">
                      Câu hỏi này chưa được trả lời (lượt trước bị gián đoạn). Em gửi lại nhé.
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => send(unanswered)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-medium hover:bg-amber-100 disabled:opacity-50"
                    >
                      <RotateCcw size={14} /> Gửi lại câu hỏi
                    </button>
                  </div>
                )}
                {error && (
                  <div
                    role="alert"
                    className="my-3 flex items-start gap-2 rounded-xl bg-err-bg px-4 py-3 text-sm text-err"
                  >
                    <CircleAlert size={18} className="mt-0.5 shrink-0" />
                    <span className="flex-1">{error.text}</span>
                    {error.retryText && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => error.retryText && send(error.retryText)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-err/30 bg-white px-2.5 py-1 font-medium hover:bg-err-bg disabled:opacity-50"
                      >
                        <RotateCcw size={14} /> Thử lại
                      </button>
                    )}
                  </div>
                )}
                <div ref={bottomRef} />
                {showJump && (
                  <div className="pointer-events-none sticky bottom-3 flex justify-center">
                    <button
                      type="button"
                      onClick={jumpToBottom}
                      className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm text-slate-700 shadow-md hover:bg-page"
                    >
                      <ArrowDown size={16} /> Cuộn xuống cuối
                    </button>
                  </div>
                )}
              </div>
            </div>
            <Composer
              disabled={busy || creating}
              onSend={send}
              onStop={busy ? stop : undefined}
              draft={draft}
              sendBlocked={online ? undefined : OFFLINE_SEND_HINT}
              draftKey={user && editingId == null ? draftKey(user.id, conversationId) : undefined}
              toolbar={
                <>
                  {editingId != null && (
                    <div className="mb-2 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                      <Pencil size={14} className="shrink-0" />
                      <span className="flex-1">
                        Đang sửa câu hỏi vừa gửi: gửi đi thì câu trả lời cũ được thay bằng câu trả
                        lời mới.
                      </span>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        aria-label="Hủy sửa câu hỏi"
                        title="Hủy sửa"
                        className="rounded p-0.5 hover:bg-page hover:text-primary"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  {presenterToolbar}
                </>
              }
            />
          </div>
          {presenting && (
            <TracePanel
              conversationId={conversationId}
              flow={flow}
              servers={health.data ? Object.keys(health.data.mcp_server) : undefined}
            />
          )}
        </div>
      </div>
      <PrintableConversation
        title={conversationTitle}
        user={user}
        messages={history}
        printedAt={printedAt}
      />
    </>
  )
}

/** Đặt thời điểm in + tên tệp gợi ý (document.title) rồi mở hộp thoại in; in xong trả lại tiêu đề. */
function printConversation(title: string | undefined, setPrintedAt: (d: Date) => void): void {
  const now = new Date()
  const previous = document.title
  flushSync(() => setPrintedAt(now))
  document.title = printTitle(title, now)
  window.addEventListener('afterprint', () => (document.title = previous), {
    once: true,
  })
  window.print()
}

function withoutLiveQuestion(history: Message[], liveText: string | undefined): Message[] {
  const last = history.at(-1)
  return liveText != null && last?.vai_tro === 'user' && last.noi_dung === liveText
    ? history.slice(0, -1)
    : history
}

function dedupe(actions: PendingAction[]): PendingAction[] {
  const seen = new Set<string>()
  return actions.filter((a) => (seen.has(a.ma) ? false : (seen.add(a.ma), true)))
}

/** Gợi ý câu hỏi tiếp theo dưới câu trả lời cuối; bấm là gửi luôn (như gõ câu đó). */
function FollowUps({ items, onPick }: { items: string[]; onPick: (text: string) => void }) {
  if (items.length === 0) return null
  return (
    <div className="mb-3 ml-11 flex flex-wrap gap-1.5" role="group" aria-label="Gợi ý câu hỏi tiếp theo">
      {items.map((text) => (
        <button
          key={text}
          type="button"
          onClick={() => onPick(text)}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-xs text-slate-600 hover:border-primary hover:text-primary"
        >
          <Sparkles size={12} className="shrink-0" /> {text}
        </button>
      ))}
    </div>
  )
}

function DayDivider({ label }: { label: string }) {
  return (
    <div className="my-4 flex items-center gap-3 text-xs text-slate-400" role="separator">
      <span className="h-px flex-1 bg-line" />
      {label}
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

function MessageView({
  message,
  last,
  onAskStaff,
  editing,
  onEdit,
}: {
  message: Message
  last?: boolean
  onAskStaff: () => void
  editing?: boolean
  onEdit?: () => void
}) {
  const time = formatTime(message.created_at)
  if (message.vai_tro === 'user')
    return <UserBubble text={message.noi_dung} time={time} editing={editing} onEdit={onEdit} />
  return (
    <AssistantBubble meta={time}>
      <AnswerText
        text={message.noi_dung}
        citations={message.trich_dan}
        verification={message.kiem_chung}
      />
      <SourceList citations={message.trich_dan} />
      <VerificationBadge verification={message.kiem_chung} onAskStaff={onAskStaff} />
      {/* Câu cũ: nút sao chép / đánh giá hiện khi rê chuột hoặc Tab tới (màn hình cảm ứng luôn hiện) */}
      <div
        className={
          last
            ? ''
            : 'transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 [@media(hover:none)]:opacity-100'
        }
      >
        <Feedback
          messageId={message.id}
          initial={message.danh_gia}
          copyText={answerCopyText(message.noi_dung, message.trich_dan)}
        />
      </div>
    </AssistantBubble>
  )
}

function UserBubble({
  text,
  time,
  editing,
  onEdit,
}: {
  text: string
  time?: string
  editing?: boolean
  onEdit?: () => void
}) {
  // Tin hệ thống lưu khi sinh viên bấm trên thẻ xác nhận -> hiển thị dạng trạng thái
  if (text.startsWith(CONFIRM_PREFIX) || text.startsWith(CANCEL_PREFIX)) {
    const confirmed = text.startsWith(CONFIRM_PREFIX)
    const detail = text.slice((confirmed ? CONFIRM_PREFIX : CANCEL_PREFIX).length)
    return (
      <div className="my-3 flex justify-end">
        <div
          className={`flex max-w-[85%] items-start gap-2 rounded-2xl border px-4 py-2.5 text-sm ${
            confirmed ? 'border-ok/20 bg-ok-bg text-ok' : 'border-line bg-white text-slate-500'
          }`}
        >
          {confirmed ? (
            <CircleCheck size={18} className="mt-0.5 shrink-0" />
          ) : (
            <XCircle size={18} className="mt-0.5 shrink-0" />
          )}
          <span>
            <span className="font-medium">{confirmed ? 'Đã xác nhận: ' : 'Đã hủy: '}</span>
            {detail}
          </span>
        </div>
      </div>
    )
  }
  return (
    <div className="my-3 flex items-start justify-end gap-3">
      <div className="flex min-w-0 max-w-[85%] flex-col items-end">
        <div
          className={`whitespace-pre-wrap rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-white shadow-sm ${
            editing ? 'opacity-60 ring-2 ring-primary ring-offset-2' : ''
          }`}
        >
          {text}
        </div>
        {(time || onEdit) && (
          <span className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
            {onEdit && !editing && (
              <button
                type="button"
                onClick={onEdit}
                title="Sửa câu hỏi rồi hỏi lại (câu trả lời cũ được thay)"
                className="inline-flex items-center gap-1 rounded px-1 hover:text-primary"
              >
                <Pencil size={12} /> Sửa
              </button>
            )}
            {time}
          </span>
        )}
      </div>
      <UserAvatar />
    </div>
  )
}

/** Avatar chữ cái đầu tên sinh viên cạnh tin của em. */
function UserAvatar() {
  const { user } = useAuth()
  return (
    <div
      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ok-bg text-sm font-semibold text-primary ring-1 ring-primary/20 max-sm:hidden"
      aria-hidden="true"
    >
      {initials(user?.ho_ten)}
    </div>
  )
}

function AssistantBubble({ children, meta }: { children: React.ReactNode; meta?: string }) {
  return (
    <div className="group my-3 flex gap-3">
      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-navy to-primary text-accent shadow-sm">
        <Sparkles size={16} />
      </div>
      <div className="min-w-0 max-w-[85%] flex-1 rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3 shadow-sm">
        <p className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
          <span className="font-semibold text-primary">Trợ lý học vụ</span>
          {meta && <span>· {meta}</span>}
        </p>
        {children}
      </div>
    </div>
  )
}

function Welcome({ onPick, disabled }: { onPick: (text: string) => void; disabled: boolean }) {
  // Cùng khóa cache với trang "Học tập của em"; lỗi / đang tải -> gợi ý mặc định
  const overview = useQuery({ ...OVERVIEW_QUERY, retry: false })
  const suggestions = suggestionsFor(overview.data)
  const name = givenName(useAuth().user?.ho_ten)
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <div className="relative mb-5">
        <div
          className="absolute inset-0 -m-3 rounded-full bg-primary/10 blur-md"
          aria-hidden="true"
        />
        <img
          src={EMBLEM_SRC}
          alt="Trường Đại học Tài nguyên và Môi trường Hà Nội"
          className="relative h-20 w-20 rounded-full bg-[#fff] p-1 shadow-lg ring-4 ring-primary/15"
        />
      </div>
      <h1 className="mb-1 text-2xl font-semibold text-navy">
        Chào {name ?? 'em'}, mình có thể giúp gì?
      </h1>
      <p className="mb-7 max-w-md text-sm text-slate-500">
        Hỏi về quy chế đào tạo, điểm, lịch thi, học phí hoặc nhờ mình làm thủ tục học vụ.
      </p>
      <div className="grid w-full max-w-xl gap-2.5 sm:grid-cols-2">
        {suggestions.map((s) => (
          <button
            key={s.text}
            disabled={disabled}
            onClick={() => onPick(s.text)}
            className={`group flex min-h-12 items-start gap-2.5 rounded-xl border bg-white px-4 py-2.5 text-left text-sm shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:text-primary hover:shadow-md disabled:opacity-50 disabled:hover:translate-y-0 ${
              s.personal ? 'border-primary/40 bg-gradient-to-br from-white to-ok-bg' : 'border-line'
            }`}
          >
            <Sparkles
              size={16}
              className="mt-0.5 shrink-0 text-primary/60 group-hover:text-primary"
              aria-hidden="true"
            />
            <span>
              {s.personal && (
                <span className="mb-0.5 block text-[11px] font-medium uppercase tracking-wide text-primary">
                  Dành cho em
                </span>
              )}
              {s.text}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
