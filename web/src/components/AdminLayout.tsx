import { KeyRound, LogOut, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { countBadge } from '../lib/admin'
import { ADMIN_PAGES } from '../lib/adminPages'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { EMBLEM_SRC, SCHOOL_NAME, SCHOOL_SHORT, pageTitle } from '../lib/branding'
import ChangePasswordDialog from './ChangePasswordDialog'
import ErrorBoundary from './ErrorBoundary'
import { useEscape } from '../lib/useEscape'
import { PageLoading } from './PageLoading'
import { useFontScale } from '../lib/presentation'
import { FontButtons } from './FontButtons'
import { ThemeButton } from './ThemeButton'
import { TopBar } from './TopBar'
import { StatusBanner } from './chat/StatusBanner'

/** Đơn mới chưa xử lý (khóa nằm dưới ['admin','requests'] -> xử lý đơn xong là tự cập nhật). */
function usePendingRequests(): number | undefined {
  const q = useQuery({
    queryKey: ['admin', 'requests', 'moi-tao'],
    queryFn: () => api<{ tong: number }>('/api/admin/requests?trang_thai=moi_tao&page_size=1'),
    refetchInterval: 30_000,
    retry: false,
  })
  return q.data?.tong
}

const LINKS = ADMIN_PAGES

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const [changingPassword, setChangingPassword] = useState(false)
  const pendingRequests = usePendingRequests()
  const location = useLocation()
  // Menu trượt (màn hình nhỏ) gắn với trang đang mở -> chuyển trang là tự đóng
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === location.pathname
  useEscape(() => open && setOpenOn(null))
  const [fontScale, setFontScale] = useFontScale()

  return (
    <div className="flex h-full">
      <a
        href="#noi-dung"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[10px] focus:bg-white focus:px-4 focus:py-2 focus:font-medium focus:text-navy focus:shadow-lg"
      >
        Bỏ qua menu, tới nội dung
      </a>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpenOn(null)} />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 transform flex-col bg-gradient-to-b from-navy to-[#063d26] text-slate-200 transition-[transform,visibility] md:static md:translate-x-0 ${
          open ? 'translate-x-0' : 'max-md:invisible -translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
          <img
            src={EMBLEM_SRC}
            alt="Trường Đại học Tài nguyên và Môi trường Hà Nội"
            className="h-10 w-10 shrink-0 rounded-full bg-[#fff] p-0.5 shadow-md ring-2 ring-white/30"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight text-white">Quản trị</p>
            <p
              className="truncate text-[11px] leading-tight text-emerald-100/80"
              title={SCHOOL_NAME}
            >
              {SCHOOL_SHORT}
            </p>
          </div>
          <ThemeButton />
          <button
            onClick={() => setOpenOn(null)}
            aria-label="Đóng menu"
            className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-white/10 md:hidden"
          >
            <X size={20} />
          </button>
        </div>
        <nav aria-label="Menu quản trị" className="flex-1 space-y-1 overflow-y-auto px-3 pt-3">
          {LINKS.map(({ to, label, icon: Icon }) => {
            const badge = to === '/admin/don-tu' ? countBadge(pendingRequests) : ''
            return (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex h-11 items-center gap-3 rounded-[10px] px-3 text-sm hover:bg-white/10 ${
                    isActive
                      ? 'bg-white/15 font-medium text-white shadow-[inset_3px_0_0_var(--color-accent)]'
                      : ''
                  }`
                }
              >
                <Icon size={18} /> <span className="flex-1">{label}</span>
                {badge && (
                  <span
                    className="min-w-6 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-xs font-semibold text-white"
                    aria-label={`${badge} đơn mới chưa xử lý`}
                  >
                    {badge}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>
        <div className="flex items-center gap-3 border-t border-white/10 p-3">
          <div className="min-w-0 flex-1 px-2">
            <p className="truncate text-sm font-medium text-white">{user?.ho_ten}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
          <button
            onClick={() => setChangingPassword(true)}
            aria-label="Đổi mật khẩu"
            title="Đổi mật khẩu"
            className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-white/10"
          >
            <KeyRound size={18} />
          </button>
          <button
            onClick={logout}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-white/10"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={pageTitle(location.pathname)}
          userName={user?.ho_ten}
          userDetail="Quản trị viên"
          onOpenMenu={() => setOpenOn(location.pathname)}
        />
        <StatusBanner audience="admin" />
        <main id="noi-dung" tabIndex={-1} className="admin-area min-h-0 flex-1 outline-none overflow-y-auto">
          <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6">
            {/* Phóng chữ khi trình chiếu (dùng chung cỡ chữ với chế độ trình bày ở trang chat) */}
            <div className="-mt-3 mb-2 flex justify-end">
              <FontButtons scale={fontScale} onScale={setFontScale} />
            </div>
            <ErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<PageLoading />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  )
}
