import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  ClipboardList,
  Download,
  GraduationCap,
  KeyRound,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { api } from '../lib/api'
import { groupConversations } from '../lib/conversations'
import { useAuth } from '../lib/auth'
import { EMBLEM_SRC, SCHOOL_NAME, SCHOOL_SHORT, pageTitle } from '../lib/branding'
import { countBadge } from '../lib/admin'
import { useRequestUpdates } from '../lib/requestUpdates'
import { useShortcuts } from '../lib/shortcuts'
import { useEscape } from '../lib/useEscape'
import ChangePasswordDialog from './ChangePasswordDialog'
import ErrorBoundary from './ErrorBoundary'
import { PageLoading } from './PageLoading'
import { RemindersBell } from './RemindersBell'
import { MessageSearchResults } from './MessageSearchResults'
import { ShortcutsDialog } from './ShortcutsDialog'
import { StatusBanner } from './chat/StatusBanner'
import { downloadConversation } from './chat/conversationActions'
import { ThemeButton } from './ThemeButton'
import { TopBar } from './TopBar'
import type { Conversation } from '../lib/types'

const SEARCH_INPUT_ID = 'sidebar-search'
/** Mục đang chọn ở thanh bên: nền sáng hơn + vạch vàng bên trái. */
const ACTIVE_ITEM = 'bg-white/15 font-medium text-white shadow-[inset_3px_0_0_var(--color-accent)]'

export default function StudentLayout() {
  // Menu trượt (màn hình nhỏ) gắn với trang đang mở -> chuyển trang là tự đóng
  const location = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === location.pathname
  const setOpen = (value: boolean) => setOpenOn(value ? location.pathname : null)
  useEscape(() => open && setOpenOn(null))
  const navigate = useNavigate()
  const { user } = useAuth()
  // Tiêu đề cuộc trò chuyện đang mở: đọc từ danh sách ở thanh bên (cùng khóa cache)
  const conversations = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api<Conversation[]>('/api/conversations'),
  })
  const openId = /^\/chat\/(\d+)/.exec(location.pathname)?.[1]
  const openTitle = conversations.data?.find((c) => String(c.id) === openId)?.tieu_de
  const [showShortcuts, setShowShortcuts] = useState(false)
  // Phím tắt chung (Esc và "/" do trang chat xử lý); xem lib/shortcuts.ts
  useShortcuts({
    search: () => {
      setOpen(true) // màn hình nhỏ: mở menu trượt để thấy ô tìm
      // Hai khung hình: chờ menu hiện ra, vì menu đang ẩn thì ô tìm không nhận tiêu điểm
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.getElementById(SEARCH_INPUT_ID)?.focus()),
      )
    },
    newChat: () => navigate('/chat'),
    help: () => setShowShortcuts(true),
  })

  return (
    <div className="flex h-full print:block print:h-auto">
      <a
        href="#noi-dung"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-[10px] focus:bg-white focus:px-4 focus:py-2 focus:font-medium focus:text-navy focus:shadow-lg"
      >
        Bỏ qua menu, tới nội dung
      </a>
      {showShortcuts && <ShortcutsDialog onClose={() => setShowShortcuts(false)} />}
      {/* Màn hình nhỏ: sidebar thành menu trượt */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden print:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 transform transition-[transform,visibility] md:static md:translate-x-0 print:hidden ${
          open ? 'translate-x-0' : 'max-md:invisible -translate-x-full'
        }`}
      >
        <Sidebar onClose={() => setOpen(false)} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={pageTitle(location.pathname, openTitle)}
          userName={user?.ho_ten}
          userDetail={user?.ma_sv ? `${user.ma_sv} · Khóa ${user.ma_khoa ?? '–'}` : undefined}
          onOpenMenu={() => setOpen(true)}
        />
        <div className="print:hidden">
          <StatusBanner />
        </div>
        <main id="noi-dung" tabIndex={-1} className="min-h-0 flex-1 outline-none print:overflow-visible">
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}

function Sidebar({ onClose }: { onClose: () => void }) {
  const { user, logout } = useAuth()
  const requestBadge = countBadge(useRequestUpdates(user?.ma_sv).updated.size)
  const [changingPassword, setChangingPassword] = useState(false)
  const conversations = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api<Conversation[]>('/api/conversations'),
  })
  const [search, setSearch] = useState('')
  const groups = groupConversations(conversations.data ?? [], search)

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-navy to-[#063d26] text-slate-200">
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
        <img
          src={EMBLEM_SRC}
          alt="Trường Đại học Tài nguyên và Môi trường Hà Nội"
          className="h-10 w-10 shrink-0 rounded-full bg-[#fff] p-0.5 shadow-md ring-2 ring-white/30"
        />
        <div className="min-w-0 flex-1">
          <p className="whitespace-nowrap font-semibold leading-tight text-white">Trợ lý học vụ</p>
          <p className="truncate text-[11px] leading-tight text-emerald-100/80" title={SCHOOL_NAME}>
            {SCHOOL_SHORT}
          </p>
        </div>
        {/* Hai nút sát nhau (không cách gap-3) để tiêu đề không bị xuống dòng */}
        <div className="-mr-2 flex">
          <ThemeButton />
          <RemindersBell onNavigate={onClose} />
        </div>
        <button
          onClick={onClose}
          aria-label="Đóng menu"
          className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-white/10 md:hidden"
        >
          <X size={20} />
        </button>
      </div>

      <div className="px-3 pt-3">
        <Link
          to="/chat"
          className="flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#fff] font-semibold text-[#0b5e3a] shadow-md hover:bg-[#ecfdf3]"
        >
          <Plus size={18} /> Cuộc trò chuyện mới
        </Link>
      </div>

      <nav aria-label="Cuộc trò chuyện" className="mt-4 min-h-0 flex-1 overflow-y-auto px-3">
        {(conversations.data?.length ?? 0) > 0 && (
          <label className="mb-3 flex h-10 items-center gap-2 rounded-[10px] bg-white/10 px-3 text-sm focus-within:ring-2 focus-within:ring-white/30">
            <Search size={16} className="shrink-0 opacity-70" />
            <input
              id={SEARCH_INPUT_ID}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tiêu đề, nội dung tin nhắn"
              aria-label="Tìm cuộc trò chuyện"
              className="min-w-0 flex-1 bg-transparent text-white placeholder:text-slate-400 outline-none"
            />
          </label>
        )}
        {conversations.isPending && <p className="px-2 text-sm text-slate-400">Đang tải…</p>}
        {conversations.data?.length === 0 && (
          <p className="px-2 text-sm text-slate-400">Chưa có cuộc trò chuyện nào.</p>
        )}
        {search && groups.length === 0 && (
          <p className="mb-3 px-2 text-sm text-slate-400">Không có tiêu đề nào khớp.</p>
        )}
        {groups.map((g) => (
          <div key={g.label} className="mb-3">
            <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
              {g.label}
            </p>
            <ul className="space-y-1">
              {g.items.map((c) => (
                <ConversationItem key={c.id} conversation={c} />
              ))}
            </ul>
          </div>
        ))}
        {search && (
          <MessageSearchResults
            query={search}
            shownIds={new Set(groups.flatMap((g) => g.items.map((c) => c.id)))}
            onPick={onClose}
          />
        )}
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3">
        <NavLink
          to="/hoc-tap"
          className={({ isActive }) =>
            `flex h-11 items-center gap-3 rounded-[10px] px-3 hover:bg-white/10 ${
              isActive ? ACTIVE_ITEM : ''
            }`
          }
        >
          <GraduationCap size={18} /> Học tập của em
        </NavLink>
        <NavLink
          to="/thu-tuc"
          className={({ isActive }) =>
            `flex h-11 items-center gap-3 rounded-[10px] px-3 hover:bg-white/10 ${
              isActive ? ACTIVE_ITEM : ''
            }`
          }
        >
          <ClipboardList size={18} /> <span className="flex-1">Thủ tục của em</span>
          {requestBadge && (
            <span
              className="min-w-6 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-xs font-semibold text-white"
              aria-label={`${requestBadge} đơn vừa được xử lý`}
              title="Đơn vừa được cán bộ xử lý"
            >
              {requestBadge}
            </span>
          )}
        </NavLink>
        <div className="flex items-center gap-3 rounded-[10px] px-3 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white">
            {user?.ho_ten.split(' ').pop()?.[0] ?? '?'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user?.ho_ten}</p>
            <p className="truncate text-xs text-slate-400">
              {user?.ma_sv} · Khóa {user?.ma_khoa}
            </p>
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
      </div>
    </div>
  )
}

function ConversationItem({ conversation }: { conversation: Conversation }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(conversation.tieu_de)
  const active = id === String(conversation.id)

  const rename = useMutation({
    mutationFn: (tieu_de: string) =>
      api<Conversation>(`/api/conversations/${conversation.id}`, {
        method: 'PATCH',
        json: { tieu_de },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  })
  const remove = useMutation({
    mutationFn: () => api<void>(`/api/conversations/${conversation.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
      if (active) navigate('/chat')
    },
  })

  const download = () => downloadConversation(conversation.id, conversation.tieu_de)

  if (editing) {
    return (
      <li className="flex items-center gap-1 rounded-[10px] bg-white/10 px-2">
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && title.trim()) {
              rename.mutate(title.trim())
              setEditing(false)
            }
            if (e.key === 'Escape') setEditing(false)
          }}
          className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none"
          aria-label="Tiêu đề mới"
        />
        <button
          onClick={() => {
            if (title.trim()) rename.mutate(title.trim())
            setEditing(false)
          }}
          aria-label="Lưu tiêu đề"
          className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10"
        >
          <Check size={16} />
        </button>
      </li>
    )
  }

  return (
    <li
      className={`group flex items-center rounded-[10px] ${active ? ACTIVE_ITEM : 'hover:bg-white/10'}`}
    >
      <Link
        to={`/chat/${conversation.id}`}
        className="flex h-11 min-w-0 flex-1 items-center gap-2 px-3 text-sm"
        title={conversation.tieu_de}
      >
        <MessageSquare size={16} className="shrink-0 opacity-70" />
        <span className="truncate">{conversation.tieu_de}</span>
      </Link>
      <div className="flex shrink-0 md:hidden md:group-hover:flex">
        <button
          onClick={() => {
            setTitle(conversation.tieu_de)
            setEditing(true)
          }}
          aria-label="Đổi tên"
          title="Đổi tên"
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"
        >
          <Pencil size={14} />
        </button>
        <button
          onClick={download}
          aria-label="Tải về máy"
          title="Tải về máy (.txt)"
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"
        >
          <Download size={14} />
        </button>
        <button
          onClick={() => {
            if (window.confirm('Xóa cuộc trò chuyện này?')) remove.mutate()
          }}
          aria-label="Xóa"
          title="Xóa"
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  )
}
