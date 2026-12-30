import { CircleAlert, CircleCheck, LoaderCircle, PenLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import { elapsedLabel } from '../../lib/chatLinks'
import type { ToolChip } from '../../lib/toolChips'

/**
 * Trợ lý đang làm việc (nâng cấp 22/12/2026, thay ba chấm nhảy): các bước thành dòng thời gian
 * nhỏ — mỗi công cụ một bước ("Đang tra cứu quy chế…" -> "Đã tra cứu quy chế"), bước cuối "Đang
 * viết câu trả lời…" khi mọi công cụ đã xong — kèm số giây đã trôi. Khi chữ bắt đầu chạy ra, bảng
 * thu lại thành một dòng tóm tắt các bước đã làm.
 */
export function LiveProgress({
  chips,
  streaming,
  finished,
}: {
  chips: ToolChip[]
  /** Đã có chữ câu trả lời */
  streaming: boolean
  finished: boolean
}) {
  // Component gắn khi lượt trả lời bắt đầu -> mốc thời gian lúc gắn
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(start)
  useEffect(() => {
    if (finished) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [finished])

  const running = chips.some((c) => c.trang_thai === 'dang_chay')
  const elapsed = elapsedLabel(now - start)

  if (streaming) {
    if (chips.length === 0) return null
    return (
      <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        {chips.map((c, i) => (
          <span key={`${c.ten}-${i}`} className="inline-flex items-center gap-1">
            <StepIcon state={c.trang_thai} size={13} />
            {done(c.nhan, c.trang_thai)}
          </span>
        ))}
        {!finished && <span className="tabular-nums text-slate-400">· {elapsed}</span>}
      </p>
    )
  }

  return (
    <div className="py-1" aria-live="polite">
      <ol className="space-y-1.5">
        {chips.map((c, i) => (
          <li key={`${c.ten}-${i}`} className="flex items-center gap-2 text-sm">
            <StepIcon state={c.trang_thai} />
            <span
              className={
                c.trang_thai === 'dang_chay'
                  ? 'font-medium text-navy'
                  : c.trang_thai === 'loi'
                    ? 'text-warn'
                    : 'text-slate-500'
              }
            >
              {c.trang_thai === 'dang_chay' ? `${c.nhan}…` : done(c.nhan, c.trang_thai)}
            </span>
          </li>
        ))}
        {!running && !finished && (
          <li className="flex items-center gap-2 text-sm font-medium text-navy">
            <span className="relative flex h-4 w-4 items-center justify-center text-primary">
              <PenLine size={15} />
            </span>
            {chips.length === 0 ? 'Đang suy nghĩ…' : 'Đang viết câu trả lời…'}
          </li>
        )}
      </ol>
      {!finished && (
        <p className="mt-2 text-xs tabular-nums text-slate-400">Đã làm việc {elapsed}</p>
      )}
    </div>
  )
}

function done(label: string, state: ToolChip['trang_thai']): string {
  if (state === 'loi') return `${label.replace(/^Đang /, '')} — chưa được`
  return label.replace(/^Đang /, 'Đã ')
}

function StepIcon({ state, size = 16 }: { state: ToolChip['trang_thai']; size?: number }) {
  if (state === 'dang_chay')
    return <LoaderCircle size={size} className="shrink-0 animate-spin text-primary" />
  if (state === 'loi') return <CircleAlert size={size} className="shrink-0 text-warn" />
  return <CircleCheck size={size} className="shrink-0 text-ok" />
}
