import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'
import type { ToolChip } from '../../lib/toolChips'

export function ToolChips({ chips }: { chips: ToolChip[] }) {
  if (!chips.length) return null
  return (
    <div className="mb-2 flex flex-wrap gap-2" aria-live="polite">
      {chips.map((chip, i) => {
        const done = chip.trang_thai !== 'dang_chay'
        const failed = chip.trang_thai === 'loi'
        return (
          <span
            key={`${chip.ten}-${i}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
              failed
                ? 'border-warn/30 bg-warn-bg text-warn'
                : done
                  ? 'border-ok/20 bg-ok-bg text-ok'
                  : 'border-line bg-white text-slate-600'
            }`}
          >
            {failed ? (
              <CircleAlert size={14} />
            ) : done ? (
              <CircleCheck size={14} />
            ) : (
              <LoaderCircle size={14} className="animate-spin" />
            )}
            {done ? chip.nhan.replace(/^Đang /, 'Đã ') : `${chip.nhan}…`}
          </span>
        )
      })}
    </div>
  )
}
