import { Keyboard, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { SHORTCUTS } from '../lib/shortcuts'
import { useDialog } from '../lib/useDialog'

/** Bảng phím tắt (mở bằng phím "?"). */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const box = useDialog<HTMLDivElement>(onClose)
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-5 text-slate-800 shadow-xl"
      >
        <div className="mb-4 flex items-center gap-2">
          <Keyboard size={20} className="text-primary" />
          <h2 id="shortcuts-title" className="flex-1 text-lg font-semibold text-navy">
            Phím tắt
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] hover:bg-page"
          >
            <X size={18} />
          </button>
        </div>
        <ul className="space-y-2 text-sm">
          {SHORTCUTS.map((s) => (
            <li key={s.label} className="flex items-center gap-3">
              <span className="flex-1">{s.label}</span>
              <span className="flex gap-1">
                {s.keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-7 rounded-md border border-line bg-slate-50 px-1.5 py-0.5 text-center font-mono text-xs"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Trên máy Mac: dùng ⌘ thay Ctrl, Option thay Alt.
        </p>
      </div>
    </div>,
    document.body,
  )
}
