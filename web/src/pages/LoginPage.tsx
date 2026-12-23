import { useQuery } from '@tanstack/react-query'
import {
  BookOpenCheck,
  CircleAlert,
  Eye,
  EyeOff,
  FileCheck2,
  GraduationCap,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { ApiError } from '../lib/api'
import { homeFor, useAuth } from '../lib/auth'
import { BANNER_SRC, EMBLEM_SRC, SCHOOL_NAME, initials } from '../lib/branding'
import { DEMO_ACCOUNTS, type DemoAccount } from '../lib/demoAccounts'
import { fetchHealth } from '../lib/health'
import {
  LAST_EMAIL_KEY,
  demoCard,
  loginErrorView,
  loginReadiness,
  type LoginErrorView,
  type Readiness,
} from '../lib/loginPage'

function readLastEmail(): string {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

const INPUT =
  'h-11 w-full rounded-[10px] border border-line bg-white pl-10 outline-none focus:border-primary focus:ring-4 focus:ring-primary/10'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState(readLastEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [error, setError] = useState<LoginErrorView | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={homeFor(user.vai_tro)} replace />

  async function signIn(emailValue: string, passwordValue: string) {
    setError(null)
    setBusy(true)
    try {
      const me = await login(emailValue.trim(), passwordValue)
      try {
        // Chỉ ghi nhớ email, không bao giờ lưu mật khẩu
        localStorage.setItem(LAST_EMAIL_KEY, emailValue.trim())
      } catch {
        // trình duyệt chặn lưu trữ -> chỉ mất tiện ích ghi nhớ email
      }
      navigate(homeFor(me.vai_tro), { replace: true })
    } catch (err) {
      setError(
        err instanceof ApiError ? loginErrorView(err.code, err.message) : loginErrorView(null, ''),
      )
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void signIn(email, password)
  }

  /** Đăng nhập nhanh (demo): điền form cho người xem thấy rồi đăng nhập như bấm nút. */
  function quickSignIn(account: DemoAccount) {
    setEmail(account.email)
    setPassword(account.password)
    void signIn(account.email, account.password)
  }

  const watchCaps = (e: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(e.getModifierState?.('CapsLock') ?? false)

  return (
    <div className="login-bg relative flex min-h-full items-center justify-center overflow-hidden p-4 lg:p-8">
      <div className="grid w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl shadow-[#0b5e3a]/15 ring-1 ring-line lg:max-w-5xl lg:grid-cols-[1.05fr_1fr]">
        <IntroPanel />

        <div className="flex flex-col px-6 py-8 sm:px-10">
          {/* Màn hẹp: cột giới thiệu ẩn -> dải logo trường ở đầu form (nền trắng thật cả khi tối) */}
          <div className="mb-6 rounded-xl bg-[#fff] px-3 py-2 ring-1 ring-[#0b5e3a]/10 lg:hidden">
            <img src={BANNER_SRC} alt={SCHOOL_NAME} className="mx-auto h-auto w-full max-w-md" />
          </div>

          <h1 className="text-2xl font-semibold text-navy">Đăng nhập</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">
            Dùng tài khoản sinh viên hoặc quản trị do nhà trường cấp.
          </p>

          <form onSubmit={submit}>
            <Field id="email" label="Email" icon={Mail}>
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                autoFocus={!email}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`${INPUT} pr-3`}
                placeholder="sv22001@truong.example"
              />
            </Field>

            <Field id="password" label="Mật khẩu" icon={LockKeyhole}>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                autoFocus={!!email}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={watchCaps}
                onKeyUp={watchCaps}
                onBlur={() => setCapsLock(false)}
                aria-describedby={capsLock ? 'caps-warning' : undefined}
                className={`${INPUT} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-page hover:text-primary"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </Field>
            {capsLock && (
              <p
                id="caps-warning"
                className="-mt-2 mb-4 flex items-center gap-1.5 text-xs font-medium text-warn"
              >
                <KeyRound size={13} /> Đang bật Caps Lock
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 flex gap-2.5 rounded-xl border border-err/20 bg-err-bg px-3.5 py-3 text-sm text-err"
              >
                <CircleAlert size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">{error.title}</p>
                  <p className="mt-0.5 text-[13px] opacity-90">{error.hint}</p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-primary font-medium text-white shadow-sm hover:bg-primary-dark disabled:opacity-60"
            >
              {busy && <LoaderCircle size={18} className="animate-spin" />}
              Đăng nhập
            </button>
          </form>

          {DEMO_ACCOUNTS.length > 0 && <DemoAccounts busy={busy} onPick={quickSignIn} />}

          <SystemStatus />
        </div>
      </div>
    </div>
  )
}

function Field({
  id,
  label,
  icon: Icon,
  children,
}: {
  id: string
  label: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <div className="mb-4">
      <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <Icon
          size={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        {children}
      </div>
    </div>
  )
}

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: BookOpenCheck,
    title: 'Tra cứu quy chế có trích dẫn',
    text: 'Mỗi câu trả lời ghi rõ điều, khoản trong văn bản gốc.',
  },
  {
    icon: GraduationCap,
    title: 'Điểm, lịch thi, học phí của em',
    text: 'Xem nhanh tiến độ tốt nghiệp và lịch thi sắp tới.',
  },
  {
    icon: FileCheck2,
    title: 'Làm thủ tục học vụ',
    text: 'Đơn chỉ được gửi khi em xem lại và bấm Xác nhận.',
  },
  {
    icon: ShieldCheck,
    title: 'Chỉ dữ liệu của chính em',
    text: 'Trợ lý không thể xem thông tin của sinh viên khác.',
  },
]

/** Cột giới thiệu (màn hình rộng): trợ lý làm được gì + một đoạn hội thoại minh họa. */
function IntroPanel() {
  return (
    <div className="relative hidden flex-col overflow-hidden bg-gradient-to-br from-[#0b5e3a] via-[#0d6b42] to-[#063d26] p-10 text-[#fff] lg:flex">
      <div className="login-dots pointer-events-none absolute inset-0" aria-hidden="true" />
      <img
        src={EMBLEM_SRC}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -right-16 h-72 w-72 opacity-[0.07]"
      />

      <div className="relative flex items-center gap-3">
        <img
          src={EMBLEM_SRC}
          alt=""
          className="h-12 w-12 rounded-full bg-[#fff] p-0.5 shadow-md ring-2 ring-[#fff]/30"
        />
        <div>
          <p className="text-lg font-semibold leading-tight">Trợ lý học vụ</p>
          <p className="text-xs text-[#d1fae5]/80">{SCHOOL_NAME}</p>
        </div>
      </div>

      <h2 className="relative mt-8 text-[26px] font-semibold leading-snug">
        Hỏi quy chế, xem điểm,
        <br />
        làm thủ tục — <span className="text-[#fbbf24]">chỉ cần nhắn.</span>
      </h2>

      <ul className="relative mt-6 space-y-3.5">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff]/10 ring-1 ring-[#fff]/15">
              <Icon size={18} className="text-[#fbbf24]" />
            </span>
            <span>
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block text-[13px] text-[#ecfdf5]/75">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      {/* Hội thoại minh họa (không phải dữ liệu thật) */}
      <div className="relative mt-8 space-y-2 text-[13px]" aria-hidden="true">
        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-md bg-[#fff] px-3.5 py-2 text-[#0b5e3a] shadow">
          Sinh viên được nghỉ học tạm thời khi nào?
        </div>
        <div className="flex gap-2">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fff]/15">
            <Sparkles size={13} className="text-[#fbbf24]" />
          </span>
          <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-[#fff]/10 px-3.5 py-2 ring-1 ring-[#fff]/15">
            Em được nghỉ học tạm thời khi được điều động vào lực lượng vũ trang, bị ốm phải điều trị
            dài ngày… <span className="rounded bg-[#fff]/20 px-1 text-[11px]">Điều 15</span>
          </div>
        </div>
      </div>

      <p className="relative mt-auto pt-8 text-xs text-[#d1fae5]/60">
        Khóa luận tốt nghiệp · Công nghệ phần mềm
      </p>
    </div>
  )
}

function DemoAccounts({ busy, onPick }: { busy: boolean; onPick: (a: DemoAccount) => void }) {
  return (
    <div className="mt-7">
      <div className="mb-3 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-line" />
        Đăng nhập nhanh (demo)
        <span className="h-px flex-1 bg-line" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {DEMO_ACCOUNTS.map(demoCard).map((card) => (
          <button
            key={card.account.email}
            type="button"
            disabled={busy}
            onClick={() => onPick(card.account)}
            title={card.account.email}
            className="group flex items-start gap-2.5 rounded-xl border border-line bg-white p-2.5 text-left transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md disabled:opacity-60 disabled:hover:translate-y-0"
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                card.admin ? 'bg-navy text-accent' : 'bg-ok-bg text-primary ring-1 ring-primary/20'
              }`}
              aria-hidden="true"
            >
              {card.admin ? <ShieldCheck size={17} /> : initials(card.name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-800 group-hover:text-primary">
                {card.name}
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-400">
                {card.admin ? card.role : `${card.account.label} · ${card.role}`}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-slate-500">{card.note}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

const DOT: Record<Readiness, string> = {
  checking: 'bg-slate-300',
  ok: 'bg-ok',
  degraded: 'bg-warn',
  down: 'bg-err',
}

/** Dòng trạng thái hệ thống: biết ngay máy chủ đã chạy chưa, trước khi demo. */
function SystemStatus() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: (q) => (q.state.data == null ? 5_000 : 30_000),
    retry: false,
  })
  const view = loginReadiness(health.isPending ? undefined : (health.data ?? null))
  return (
    <p
      role="status"
      className={`mt-6 flex items-center justify-center gap-2 text-xs ${
        view.state === 'down'
          ? 'text-err'
          : view.state === 'degraded'
            ? 'text-warn'
            : 'text-slate-500'
      }`}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        {view.state === 'ok' && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-50" />
        )}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${DOT[view.state]}`} />
      </span>
      {view.text}
    </p>
  )
}
