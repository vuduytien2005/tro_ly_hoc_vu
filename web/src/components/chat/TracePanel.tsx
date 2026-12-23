import { useQuery } from '@tanstack/react-query'
import {
  BadgeCheck,
  FileText,
  KeyRound,
  Lock,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  Timer,
  Wrench,
  Workflow,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { CALL_STATUS } from '../../lib/adminTypes'
import { api } from '../../lib/api'
import { formatDecimal } from '../../lib/format'
import {
  confirmNote,
  groupTrace,
  passageLabel,
  traceKey,
  traceLines,
  useFreshIds,
} from '../../lib/presentation'
import type { TraceGroup } from '../../lib/presentation'
import { replayFrames, type FlowState, type ReplayFrame } from '../../lib/flow'
import { FlowDiagram } from './FlowDiagram'
import type { TraceQuestion, TraceResponse, TraceStep } from '../../lib/types'

/**
 * Bảng "Bên trong Agent" (chế độ trình bày): các lượt gọi công cụ của hội thoại, đọc từ nhật ký
 * luot_goi_cong_cu. ChatPage gọi invalidate(traceKey) khi luồng báo tool_end / pending_action / done
 * và sau khi xác nhận / hủy thẻ — không poll.
 */
export function TracePanel({
  conversationId,
  flow,
  servers,
}: {
  conversationId: number | null
  flow?: FlowState
  /** Tên các MCP server trợ lý đang biết (từ /health). */
  servers?: string[]
}) {
  const trace = useQuery({
    queryKey: traceKey(conversationId),
    queryFn: () => api<TraceResponse>(`/api/conversations/${conversationId}/trace`),
    enabled: conversationId != null,
    retry: false,
  })
  const steps = trace.data?.luot_goi ?? []
  const groups = trace.data ? groupTrace(trace.data) : []
  const fresh = useFreshIds(trace.data?.luot_goi.map((s) => s.id), conversationId)
  const replay = useReplay(flow, conversationId)
  const frame = replay.current
  const numberOf = (i: number) => groups.filter((x, j) => x.question && j <= i).length

  return (
    <aside className="flex min-h-0 flex-col border-line bg-slate-50 lg:w-[360px] lg:shrink-0 lg:border-l max-lg:max-h-[40vh] max-lg:border-t">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3 font-semibold text-navy">
        <Workflow size={18} /> Bên trong Agent
      </div>
      {flow && <FlowDiagram state={frame ? frame.state : flow} known={servers} />}
      {replay.session && frame && (
        <div className="flex items-center gap-2 border-b border-line bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
          <span className="min-w-0 flex-1">
            Phát lại {replay.session.title} · bước {replay.session.index + 1}/{replay.session.frames.length}
            <span className="text-amber-700"> (từ nhật ký, không gọi LLM)</span>
          </span>
          <ReplayButton label={replay.session.playing ? 'Tạm dừng' : 'Chạy tiếp'} onClick={replay.toggle}>
            {replay.session.playing ? <Pause size={14} /> : <Play size={14} />}
          </ReplayButton>
          <ReplayButton label="Bước kế" onClick={replay.next} disabled={replay.atEnd}>
            <SkipForward size={14} />
          </ReplayButton>
          <ReplayButton label="Thoát phát lại" onClick={replay.stop}>
            <X size={14} />
          </ReplayButton>
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {trace.isError && <p className="text-xs text-err">Không tải được nhật ký.</p>}
        {!trace.isError && steps.length === 0 && groups.length === 0 && (
          <p className="text-sm text-slate-400">Chưa có bước nào. Agent gọi công cụ sẽ hiện ở đây.</p>
        )}
        {groups.map((g, i) => (
          <QuestionGroup
            key={g.question?.tin_nhan_id ?? 'khac'}
            group={g}
            number={g.question ? numberOf(i) : null}
            open={i === groups.length - 1 || replay.session?.key === groupKey(g)}
            fresh={fresh}
            activeStepId={frame?.stepId ?? null}
            onReplay={
              flow
                ? () =>
                    replay.play(
                      groupKey(g),
                      g.question ? `câu ${numberOf(i)}` : 'các lượt gọi khác',
                      replayFrames(g),
                    )
                : undefined
            }
          />
        ))}
      </div>
      <p className="border-t border-line px-4 py-2 text-xs text-slate-500">
        Bảng này đọc trực tiếp từ nhật ký hệ thống (luot_goi_cong_cu).
      </p>
    </aside>
  )
}

const vnNumber = (n: number) => n.toLocaleString('vi-VN')
const groupKey = (g: TraceGroup) => g.question?.tin_nhan_id ?? 'khac'
const REPLAY_STEP_MS = 1600

interface ReplaySession {
  key: number | string
  title: string
  frames: ReplayFrame[]
  index: number
  playing: boolean
}

/** Phát lại sơ đồ của một câu từ nhật ký: tự sang khung sau mỗi REPLAY_STEP_MS, dừng ở khung cuối.
 *  Sinh viên gửi câu mới (luồng trực tiếp rời 'idle') hoặc đổi hội thoại -> tự thoát. */
function useReplay(flow: FlowState | undefined, conversationId: number | null) {
  const [session, setSession] = useState<ReplaySession | null>(null)
  const livePhase = flow?.phase ?? 'idle'
  // Điều chỉnh state ngay khi render (không dùng effect): luồng trực tiếp bắt đầu / đổi hội thoại
  const [seen, setSeen] = useState({ livePhase, conversationId })
  if (seen.livePhase !== livePhase || seen.conversationId !== conversationId) {
    setSeen({ livePhase, conversationId })
    if (livePhase !== 'idle' || seen.conversationId !== conversationId) setSession(null)
  }
  const atEnd = session != null && session.index >= session.frames.length - 1
  useEffect(() => {
    if (!session?.playing || atEnd) return
    const timer = setTimeout(
      () => setSession((s) => s && { ...s, index: Math.min(s.index + 1, s.frames.length - 1) }),
      REPLAY_STEP_MS,
    )
    return () => clearTimeout(timer)
  }, [session, atEnd])
  return {
    session,
    atEnd,
    current: session ? session.frames[session.index] : null,
    play: (key: number | string, title: string, frames: ReplayFrame[]) =>
      setSession({ key, title, frames, index: 0, playing: true }),
    toggle: () =>
      setSession((s) => {
        if (!s) return s
        // Đã hết mà bấm chạy -> phát lại từ đầu
        if (!s.playing && s.index >= s.frames.length - 1) return { ...s, index: 0, playing: true }
        return { ...s, playing: !s.playing }
      }),
    next: () =>
      setSession((s) => s && { ...s, playing: false, index: Math.min(s.index + 1, s.frames.length - 1) }),
    stop: () => setSession(null),
  }
}

function ReplayButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="rounded p-1 hover:bg-amber-100 disabled:opacity-40"
    >
      {children}
    </button>
  )
}

function QuestionGroup({
  group,
  number,
  open,
  fresh,
  activeStepId,
  onReplay,
}: {
  group: TraceGroup
  number: number | null
  open: boolean
  fresh: Set<number>
  activeStepId: number | null
  onReplay?: () => void
}) {
  const q = group.question
  return (
    <details open={open} className="group rounded-xl border border-line bg-white/60">
      <summary className="cursor-pointer list-inside px-3 py-2 text-sm font-semibold text-navy">
        {q ? (
          <>
            Câu {number}: <span className="font-normal text-slate-700">“{q.noi_dung}”</span>
          </>
        ) : (
          'Các lượt gọi khác'
        )}
        {onReplay && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault() // không đóng/mở khối
              onReplay()
            }}
            title="Phát lại sơ đồ của câu này từ nhật ký"
            className="ml-2 inline-flex items-center gap-0.5 rounded-full border border-line bg-white px-2 py-0.5 align-middle text-xs font-normal text-primary hover:border-primary"
          >
            <Play size={11} /> Phát lại
          </button>
        )}
      </summary>
      <div className="space-y-2 px-2 pb-2">
        {q && <QuestionStats question={q} />}
        {q && <ToolsOfferedLine question={q} />}
        {group.steps.length === 0 && q && (
          <p className="px-1 text-xs text-slate-400">Câu này Agent không gọi công cụ nào.</p>
        )}
        {group.steps.map((s, i) => (
          <StepCard
            key={s.id}
            index={i + 1}
            step={s}
            fresh={fresh.has(s.id)}
            active={s.id === activeStepId}
            note={confirmNote(s, q?.tin_nhan_id ?? null)}
          />
        ))}
        {q?.tra_loi?.kiem_chung && (
          <div className="flex items-center gap-1 rounded-md bg-ok-bg px-2 py-1 text-xs text-ok">
            <BadgeCheck size={14} className="shrink-0" />
            Giám khảo: {q.tra_loi.kiem_chung.co_can_cu}/{q.tra_loi.kiem_chung.tong} ý có căn cứ trong
            đoạn quy chế
          </div>
        )}
      </div>
    </details>
  )
}

function QuestionStats({ question }: { question: TraceQuestion }) {
  const a = question.tra_loi
  if (!a) return <p className="px-1 text-xs text-slate-400">Chưa có câu trả lời cuối (đang chạy hoặc chờ xác nhận).</p>
  const tokens = (a.so_token_vao ?? 0) + (a.so_token_ra ?? 0)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-slate-500">
      {a.thoi_gian_ms != null && (
        <span className="inline-flex items-center gap-1">
          <Timer size={12} /> {formatDecimal(a.thoi_gian_ms / 1000, 1)} giây
        </span>
      )}
      {tokens > 0 && (
        <span>
          {vnNumber(tokens)} token (vào {vnNumber(a.so_token_vao ?? 0)}, ra {vnNumber(a.so_token_ra ?? 0)})
        </span>
      )}
      {a.mo_hinh && <span className="font-mono">{a.mo_hinh}</span>}
    </div>
  )
}

const EXCLUDED_REASON: Record<string, string> = { tat: 'đang tắt', khong_cung_cap: 'server không cung cấp' }

function ToolsOfferedLine({ question }: { question: TraceQuestion }) {
  const offered = question.cong_cu_dua_llm
  if (!offered) {
    return (
      <p className="px-1 text-xs text-slate-400">Công cụ đưa LLM: không có dữ liệu (tin cũ).</p>
    )
  }
  const hidden = [...new Set(offered.dua.flatMap((t) => t.tham_so_an))]
  return (
    <details className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
      <summary className="cursor-pointer list-inside">
        <Wrench size={12} className="mr-1 inline" />
        LLM được đưa <b>{offered.dua.length}</b> công cụ
        {hidden.length > 0 && (
          <>
            {' '}
            · đã giấu khỏi schema: <b className="font-mono">{hidden.join(', ')}</b>
          </>
        )}
        {offered.bi_loai.length > 0 && <> · bị loại: {offered.bi_loai.length}</>}
      </summary>
      <ul className="mt-1 space-y-0.5 font-mono">
        {offered.dua.map((t) => (
          <li key={t.ten}>
            ✓ {t.ten} <span className="text-slate-400">({t.server})</span>
          </li>
        ))}
        {offered.bi_loai.map((t) => (
          <li key={t.ten} className="text-err">
            ✗ {t.ten} <span className="font-sans">— {EXCLUDED_REASON[t.ly_do] ?? t.ly_do}, không đưa cho LLM</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

function StepCard({
  index,
  step,
  fresh,
  active,
  note,
}: {
  index: number
  step: TraceStep
  fresh: boolean
  active: boolean
  /** Công cụ cần xác nhận: lượt này ở câu gốc hay câu "Xác nhận:"/"Hủy:" (confirmNote). */
  note: string | null
}) {
  const status = CALL_STATUS[step.trang_thai] ?? { label: step.trang_thai, className: 'bg-slate-100' }
  const { llm, system } = traceLines(step)
  return (
    <div
      className={`rounded-xl border bg-white p-3 text-sm ${fresh ? 'trace-fresh' : ''} ${
        active ? 'border-primary ring-2 ring-primary/30' : 'border-line'
      }`}
    >
      <div className="flex items-start gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white">
          {index}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-medium text-slate-800">{step.nhan}</div>
          <div className="font-mono text-xs text-slate-400">{step.ten_cong_cu}</div>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${status.className}`}>
            {status.label}
          </span>
          {step.thoi_gian_ms != null && (
            <span className="text-[11px] text-slate-400">{vnNumber(step.thoi_gian_ms)} ms</span>
          )}
        </div>
      </div>
      <div className="mt-2 space-y-1 pl-8 text-xs">
        {llm == null ? (
          <div className="text-slate-500">Hệ thống tự gọi (kiểm tra trước khi tạo thẻ)</div>
        ) : (
          <div className="break-words text-slate-600">
            <span className="text-slate-400">LLM gửi:</span> <span className="font-mono">{llm}</span>
          </div>
        )}
        {system.map((line) => (
          <div key={line.key} className="flex items-start gap-1 rounded-md bg-accent/20 px-2 py-1 text-amber-900">
            <Lock size={12} className="mt-0.5 shrink-0" />
            <span className="break-words">
              {line.overridden != null ? (
                <>
                  LLM gửi <b className="font-mono">{line.overridden}</b> → hệ thống ghi đè{' '}
                  <b className="font-mono">{line.key}={line.value}</b>
                </>
              ) : (
                <>
                  Hệ thống điền: <b className="font-mono">{line.key}={line.value}</b>
                </>
              )}
            </span>
          </div>
        ))}
        {step.cau_hoi_tra_cuu && (
          <div className="flex items-start gap-1 rounded-md bg-primary/10 px-2 py-1 text-primary">
            <Sparkles size={12} className="mt-0.5 shrink-0" />
            <span className="break-words">
              Hệ thống viết lại để tra cứu: <b>“{step.cau_hoi_tra_cuu}”</b>
            </span>
          </div>
        )}
        {note && (
          <div className="rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-900">✋ {note}</div>
        )}
        {step.token && (
          <div className="flex items-start gap-1 rounded-md bg-slate-100 px-2 py-1 text-slate-700">
            <KeyRound size={12} className="mt-0.5 shrink-0" />
            {step.token.che_do === 'oauth' ? (
              <span className="break-all">
                Token OAuth: aud=<b className="font-mono">{step.token.aud}</b> · scope=
                <b className="font-mono">{step.token.scope}</b> · sub=<b className="font-mono">{step.token.sub}</b>
                {step.token.song_giay != null && <> · sống {step.token.song_giay} giây</>}
              </span>
            ) : (
              <span>Xác thực bằng Bearer nội bộ (MCP_AUTH_MODE=token)</span>
            )}
          </div>
        )}
        {step.doan && (
          <div className="rounded-md border border-line px-2 py-1 text-slate-700">
            <div className="flex items-center gap-1 font-medium">
              <FileText size={12} /> Tìm được {step.doan.length} đoạn
              {step.doan.some((d) => d.boc_tai_lieu) && (
                <span className="font-normal text-slate-500">
                  {' '}
                  — bọc trong <code>&lt;tai_lieu&gt;</code>, LLM coi là dữ liệu, không phải lệnh
                </span>
              )}
            </div>
            <ol className="mt-1 space-y-0.5">
              {step.doan.map((d, i) => (
                <li key={i} className="break-words">
                  [{d.so ?? i + 1}] {passageLabel(d)}
                  {d.loai === 'hoi_dap' && (
                    <span className="ml-1 rounded bg-primary/10 px-1 text-primary">hỏi đáp cán bộ</span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
        {step.ly_do && step.trang_thai !== 'thanh_cong' && (
          <div className={step.trang_thai === 'bi_tu_choi' || step.trang_thai === 'loi' ? 'text-err' : 'text-slate-500'}>
            {step.ly_do}
          </div>
        )}
      </div>
    </div>
  )
}
