import { Search, X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { adminPageFor } from '../../lib/adminPages'
import { passwordProblem } from '../../lib/admin'
import { useDialog } from '../../lib/useDialog'

/**
 * Đầu trang quản trị: ô biểu tượng + tiêu đề + một dòng mô tả (lấy theo đường dẫn từ
 * lib/adminPages.ts, truyền `description` để thay). `children`: nút thao tác bên phải.
 */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  const page = adminPageFor(useLocation().pathname)
  const Icon = page?.icon
  const text = description ?? page?.description
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      {Icon && (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-navy to-primary text-[#fff] shadow-sm">
          <Icon size={22} />
        </span>
      )}
      <div className="min-w-[12rem] flex-1">
        <h1 className="text-xl font-semibold leading-tight text-navy">{title}</h1>
        {text && <p className="mt-0.5 text-sm text-slate-500">{text}</p>}
      </div>
      {children}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line bg-white shadow-sm ${className}`}>
      {children}
    </div>
  )
}

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {children}
    </span>
  )
}

export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-primary' : 'bg-slate-500'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}

/** Ngăn trượt bên phải (chi tiết nhật ký, các đoạn của văn bản). */
export function Drawer({
  title,
  onClose,
  children,
  wide,
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const box = useDialog<HTMLElement>(onClose)
  const titleId = useId()
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`flex h-full w-full flex-col bg-white ${wide ? 'max-w-3xl' : 'max-w-xl'}`}
      >
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-lg font-semibold text-navy">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-page"
          >
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  )
}

export function JsonBlock({ value, highlight }: { value: unknown; highlight?: Set<string> }) {
  if (value && typeof value === 'object' && !Array.isArray(value) && highlight?.size) {
    // Tô vàng các khóa do hệ thống tiêm (ma_sv, ma_khoa)
    const entries = Object.entries(value as Record<string, unknown>)
    return (
      <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
        {'{\n'}
        {entries.map(([k, v], i) => (
          <span key={k} className={highlight.has(k) ? 'bg-accent/40 text-white' : undefined}>
            {`  ${JSON.stringify(k)}: ${JSON.stringify(v)}${i < entries.length - 1 ? ',' : ''}\n`}
          </span>
        ))}
        {'}'}
      </pre>
    )
  }
  return (
    <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
      {JSON.stringify(value, null, 2)}
    </pre>
  )
}

export const inputClass =
  'h-10 rounded-[10px] border border-line bg-white px-3 text-sm outline-none focus:border-primary'
export const primaryButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-primary px-4 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50'
export const secondaryButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-line bg-white px-4 text-sm font-medium hover:bg-page disabled:opacity-50'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  )
}

/** Ô mật khẩu tạm: hiện rõ chữ (quản trị viên cần đọc lại để giao cho sinh viên). */
export function PasswordInput({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const problem = value ? passwordProblem(value) : null
  return (
    <Field label="Mật khẩu tạm">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="new-password"
        className={`${inputClass} w-full font-mono`}
        placeholder="Ít nhất 8 ký tự, có chữ và số"
      />
      {problem && <span className="mt-1 block text-xs text-err">{problem}</span>}
    </Field>
  )
}

export type Tone = 'ok' | 'warn' | 'err' | 'neutral'

export const TONE_CLASS: Record<Tone, string> = {
  ok: 'bg-ok-bg text-ok',
  warn: 'bg-warn-bg text-warn',
  err: 'bg-err-bg text-err',
  neutral: 'bg-slate-100 text-slate-600',
}

/** Ô số liệu đầu trang: biểu tượng, số, nhãn. `value` undefined = đang tải; null = không lấy được. */
export function StatTile({
  icon,
  label,
  value,
  tone = 'ok',
}: {
  icon: ReactNode
  label: string
  value: number | string | null | undefined
  tone?: Tone
}) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE_CLASS[tone]}`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-semibold leading-tight tabular-nums text-navy">
          {value === undefined
            ? '…'
            : value === null
              ? '—'
              : typeof value === 'number'
                ? value.toLocaleString('vi-VN')
                : value}
        </p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </Card>
  )
}

/** Nút lọc bo tròn, có thể kèm số đếm. */
export function FilterChip({
  label,
  count,
  active,
  onClick,
  title,
}: {
  label: string
  count?: number | string
  active: boolean
  onClick: () => void
  title?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={title}
      className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm ${
        active
          ? 'border-primary bg-primary text-white'
          : 'border-line bg-white hover:border-primary'
      }`}
    >
      {label}
      {count !== undefined && (
        <span
          className={`min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums ${
            active ? 'bg-white/20' : TONE_CLASS.neutral
          }`}
        >
          {count}
        </span>
      )}
    </button>
  )
}

export function SearchBox({
  value,
  onChange,
  label,
  placeholder,
  className = 'w-full sm:w-72',
}: {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder: string
  className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <Search
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        placeholder={placeholder}
        className={`${inputClass} w-full pl-9`}
      />
    </div>
  )
}

/** Vòng tròn chữ cái đầu của TÊN (từ cuối trong họ tên Việt Nam). */
export function Initial({ name, muted }: { name: string; muted?: boolean }) {
  const letter = name.trim().split(/\s+/).pop()?.charAt(0).toLocaleUpperCase('vi') || '?'
  return (
    <span
      aria-hidden="true"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
        muted ? TONE_CLASS.neutral : 'bg-primary/10 text-primary'
      }`}
    >
      {letter}
    </span>
  )
}
