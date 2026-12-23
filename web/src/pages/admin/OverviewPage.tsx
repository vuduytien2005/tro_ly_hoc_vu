import { useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  ChevronRight,
  Clock,
  CircleAlert,
  CircleCheck,
  CircleMinus,
  Cpu,
  FileCheck,
  FileCheck2,
  GraduationCap,
  Lightbulb,
  MessageSquare,
  ThumbsUp,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Card } from '../../components/admin/ui'
import { OVERDUE_DAYS, formatPercent } from '../../lib/admin'
import {
  OPEN_REQUEST_STATUSES,
  greeting,
  lastDaysRange,
  longDate,
  overdueSummary,
  pendingGapCount,
  serverRows,
  systemProblems,
  taskTone,
  type ServerState,
  type TaskTone,
} from '../../lib/adminOverview'
import { ADMIN_PAGES } from '../../lib/adminPages'
import { useAuth } from '../../lib/auth'
import { EMBLEM_SRC, SCHOOL_NAME } from '../../lib/branding'
import type { Stats, StaffRequestPage } from '../../lib/adminTypes'
import { api } from '../../lib/api'
import type { AttentionList } from '../../lib/attention'
import { fetchHealth } from '../../lib/health'
import type { GapList } from '../../lib/knowledge'
import { modelUsage } from '../../lib/safety'
import type { MissingList } from '../../lib/sections'

const DAYS = 7
/** Trang hay dùng khi demo / vận hành hằng ngày. */
const QUICK_LINKS = [
  '/admin/tai-lieu',
  '/admin/thu-truy-xuat',
  '/admin/nhat-ky',
  '/admin/thong-ke',
  '/admin/tri-thuc',
]

const TONE_STYLE: Record<TaskTone, { stripe: string; chip: string; note?: string }> = {
  calm: { stripe: 'bg-ok/60', chip: 'bg-ok-bg text-ok', note: 'Không có việc' },
  todo: { stripe: 'bg-warn', chip: 'bg-warn-bg text-warn', note: 'Cần xử lý' },
  urgent: { stripe: 'bg-err', chip: 'bg-err-bg text-err', note: 'Gấp' },
  unknown: { stripe: 'bg-line', chip: 'bg-slate-100 text-slate-500' },
}

/** Trang đầu của quản trị viên: việc cần xử lý + tình trạng hệ thống + số liệu 7 ngày. */
export default function OverviewPage() {
  const range = lastDaysRange(DAYS)
  // Cùng khóa với huy hiệu menu / khung "Cần chú ý" / trang Tri thức -> dùng chung dữ liệu đã tải
  const requests = useQuery({
    queryKey: ['admin', 'requests', 'moi-tao'],
    queryFn: () => api<{ tong: number }>('/api/admin/requests?trang_thai=moi_tao&page_size=1'),
    refetchInterval: 30_000,
    retry: false,
  })
  // Một trang 100 đơn (mới nhất trước) cho mỗi trạng thái còn mở -> đếm đơn chờ quá hạn
  const open = useQuery({
    queryKey: ['admin', 'requests', 'open'],
    queryFn: () =>
      Promise.all(
        OPEN_REQUEST_STATUSES.map((st) =>
          api<StaffRequestPage>(`/api/admin/requests?trang_thai=${st}&page_size=100`),
        ),
      ),
    refetchInterval: 60_000,
    retry: false,
  })
  const overdue = open.data ? overdueSummary(open.data) : null
  const attention = useQuery({
    queryKey: ['admin', 'students', 'attention'],
    queryFn: () => api<AttentionList>('/api/admin/students/attention'),
    retry: false,
  })
  // Cùng khóa với tab "Môn thiếu lớp" ở trang Lớp học phần
  const missingSections = useQuery({
    queryKey: ['admin', 'sections', 'missing'],
    queryFn: () => api<MissingList>('/api/admin/sections/missing'),
    retry: false,
  })
  const gaps = useQuery({
    queryKey: ['admin', 'knowledge', 'gaps', DAYS],
    queryFn: () => api<GapList>(`/api/admin/knowledge/gaps?ngay=${DAYS}`),
    retry: false,
  })
  const stats = useQuery({
    queryKey: ['admin', 'stats', range],
    queryFn: () => api<Stats>(`/api/admin/stats?tu=${range.tu}&den=${range.den}`),
    retry: false,
  })
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
    retry: false,
  })

  const { user } = useAuth()
  const s = stats.data
  const llmOk = !!health.data && health.data.llm_da_cau_hinh && health.data.llm_co_khoa !== false
  const problems = health.data ? systemProblems(serverRows(health.data.mcp_server), llmOk) : null
  const gapCount = gaps.data ? pendingGapCount(gaps.data.muc) : undefined
  const taskValues = [
    requests.data?.tong,
    overdue?.count,
    attention.data?.tong,
    missingSections.data?.tong,
    gapCount,
  ]
  const totalTasks = taskValues.every((v) => v !== undefined)
    ? taskValues.reduce<number>((a, b) => a + (b ?? 0), 0)
    : null
  const usage = s
    ? modelUsage(s.an_toan.cau_tra_loi_theo_mo_hinh ?? {}, s.an_toan.mo_hinh_du_phong)
    : null

  return (
    <div>
      {/* Dải chào */}
      <div className="relative mb-6 overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy to-primary p-5 text-white shadow-md">
        <img
          src={EMBLEM_SRC}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 opacity-10"
        />
        <div className="relative">
          <p className="text-sm text-emerald-50/80">{longDate()}</p>
          <h1 className="mt-0.5 text-2xl font-semibold">
            {greeting()}
            {user?.ho_ten ? `, ${user.ho_ten}` : ''}
          </h1>
          <p className="mt-1 text-sm text-emerald-50/85">
            {SCHOOL_NAME} · Trang quản trị Trợ lý học vụ
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-white/15 px-3 py-1">
              {totalTasks === null ? (
                'Đang đếm việc cần xử lý…'
              ) : totalTasks === 0 ? (
                'Không còn việc nào cần xử lý'
              ) : (
                <>
                  <b className="tabular-nums">{totalTasks}</b> việc cần xử lý
                </>
              )}
            </span>
            {problems !== null && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                  problems === 0 ? 'bg-white/15' : 'bg-err text-[#fff]'
                }`}
              >
                {problems === 0 ? <CircleCheck size={14} /> : <CircleAlert size={14} />}
                {problems === 0
                  ? 'Hệ thống hoạt động bình thường'
                  : `${problems} thành phần đang gián đoạn`}
              </span>
            )}
            {health.data === null && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-err px-3 py-1 text-[#fff]">
                <CircleAlert size={14} /> Không gọi được máy chủ trợ lý
              </span>
            )}
          </div>
        </div>
      </div>

      <h2 className="mb-2 text-sm font-medium text-slate-500">Việc cần xử lý</h2>
      <div className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <TaskTile
          to="/admin/don-tu"
          icon={<FileCheck size={20} />}
          label="Đơn mới chưa xử lý"
          value={requests.data?.tong}
          tone={taskTone(requests.data?.tong)}
          failed={requests.isError}
          hint="Đơn sinh viên vừa gửi, chưa có cán bộ nhận"
        />
        <TaskTile
          to="/admin/don-tu"
          icon={<Clock size={20} />}
          label={`Đơn chờ quá ${OVERDUE_DAYS} ngày`}
          value={overdue?.count}
          tone={taskTone(overdue?.count, true)}
          atLeast={overdue?.partial}
          failed={open.isError}
          hint="Mới tạo, đang xử lý hoặc đã duyệt nhưng chưa hoàn tất"
        />
        <TaskTile
          to="/admin/sinh-vien"
          icon={<GraduationCap size={20} />}
          label="Sinh viên cần chú ý"
          value={attention.data?.tong}
          tone={taskTone(attention.data?.tong)}
          failed={attention.isError}
          hint="Cảnh báo học vụ, nợ học phí, thiếu điều kiện tốt nghiệp"
        />
        <TaskTile
          to="/admin/lop-hoc-phan?tab=thieu"
          icon={<CalendarDays size={20} />}
          label="Môn thiếu lớp"
          value={missingSections.data?.tong}
          tone={taskTone(missingSections.data?.tong)}
          failed={missingSections.isError}
          hint={
            missingSections.data && !missingSections.data.hoc_ky
              ? 'Không có học kỳ nào đang mở đăng ký'
              : 'Sinh viên cần học kỳ này nhưng chưa mở lớp'
          }
        />
        <TaskTile
          to="/admin/tri-thuc"
          icon={<Lightbulb size={20} />}
          label="Lỗ hổng tri thức"
          value={gapCount}
          tone={taskTone(gapCount)}
          failed={gaps.isError}
          hint={`${DAYS} ngày qua: câu trả lời thiếu căn cứ, bị chê… chưa vào kho`}
        />
      </div>

      <h2 className="mb-2 text-sm font-medium text-slate-500">Lối tắt</h2>
      <div className="mb-6 flex flex-wrap gap-2">
        {QUICK_LINKS.map((to) => {
          const page = ADMIN_PAGES.find((p) => p.to === to)!
          const Icon = page.icon
          return (
            <Link
              key={to}
              to={to}
              title={page.description}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:border-primary hover:text-primary"
            >
              <Icon size={16} className="text-primary" /> {page.label}
            </Link>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_3fr]">
        <Card className="p-4">
          <h2 className="mb-3 font-semibold text-navy">Tình trạng hệ thống</h2>
          {health.isPending && <p className="text-sm text-slate-500">Đang kiểm tra…</p>}
          {health.data === null && (
            <ul>
              <StatusLine state="loi" label="Máy chủ trợ lý" detail="Không gọi được /health" />
            </ul>
          )}
          {health.data && (
            <ul className="space-y-2">
              <StatusLine
                state={
                  health.data.llm_da_cau_hinh && health.data.llm_co_khoa !== false ? 'ok' : 'loi'
                }
                label="Mô hình ngôn ngữ"
                detail={
                  health.data.llm_da_cau_hinh
                    ? health.data.llm_co_khoa === false
                      ? 'Thiếu khóa API'
                      : 'Đã cấu hình'
                    : 'Chưa cấu hình LLM_MODEL'
                }
              />
              {serverRows(health.data.mcp_server).map((r) => (
                <StatusLine
                  key={r.name}
                  state={r.state}
                  label={r.label}
                  detail={r.detail ? `${r.name} · ${r.detail}` : r.name}
                />
              ))}
            </ul>
          )}
          <Link
            to="/admin/mcp"
            className="mt-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            Quản lý MCP &amp; quyền <ChevronRight size={14} />
          </Link>
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="flex-1 font-semibold text-navy">{DAYS} ngày gần nhất</h2>
            <Link
              to="/admin/thong-ke"
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Thống kê chi tiết <ChevronRight size={14} />
            </Link>
          </div>
          {stats.isPending && <p className="text-sm text-slate-500">Đang tải…</p>}
          {stats.isError && <p className="text-sm text-err">Chưa tải được số liệu thống kê.</p>}
          {s && usage && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Figure
                icon={<MessageSquare size={18} />}
                label="Câu hỏi"
                value={String(s.so_cau_hoi)}
                hint={`${s.so_hoi_thoai} cuộc trò chuyện`}
              />
              <Figure
                icon={<ThumbsUp size={18} />}
                label="Đánh giá hữu ích"
                value={formatPercent(s.ti_le_huu_ich)}
                hint={`${s.so_huu_ich}/${s.so_danh_gia} lượt đánh giá`}
              />
              <Figure
                icon={<FileCheck2 size={18} />}
                label="Ý có căn cứ (kiểm chứng)"
                value={formatPercent(s.an_toan.ti_le_co_can_cu)}
                hint={`${s.an_toan.so_co_can_cu}/${s.an_toan.so_menh_de} ý được chấm`}
              />
              <Figure
                icon={<Cpu size={18} />}
                label="Dùng mô hình dự phòng"
                value={formatPercent(usage.fallbackRate)}
                hint={
                  usage.total
                    ? `${usage.total} câu trả lời có ghi mô hình`
                    : 'Chưa có câu trả lời ghi mô hình'
                }
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

function TaskTile({
  to,
  icon,
  label,
  value,
  tone,
  atLeast = false,
  failed,
  hint,
}: {
  to: string
  icon: ReactNode
  label: string
  value: number | undefined
  tone: TaskTone
  /** Chưa đếm hết (quá nhiều đơn) -> hiện "≥ N" */
  atLeast?: boolean
  failed: boolean
  hint: string
}) {
  const shown = failed ? '—' : value === undefined ? '…' : `${atLeast ? '≥ ' : ''}${value}`
  const style = TONE_STYLE[failed ? 'unknown' : tone]
  return (
    <Link
      to={to}
      className="group relative flex items-start gap-3 overflow-hidden rounded-2xl border border-line bg-white p-4 pl-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
    >
      <span className={`absolute inset-y-0 left-0 w-1.5 ${style.stripe}`} aria-hidden="true" />
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.chip}`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-slate-500">{label}</span>
        <span className="flex items-center gap-2">
          <span className="text-2xl font-semibold tabular-nums text-navy">{shown}</span>
          {!failed && style.note && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${style.chip}`}>
              {style.note}
            </span>
          )}
        </span>
        <span className="block text-xs text-slate-400">
          {failed ? 'Chưa tải được, thử tải lại trang' : hint}
        </span>
      </span>
      <ChevronRight size={18} className="mt-1 text-slate-300 group-hover:text-primary" />
    </Link>
  )
}

function Figure({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode
  label: string
  value: string
  hint: string
}) {
  return (
    <div className="rounded-xl border border-line bg-page/50 p-3">
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ok-bg text-primary">
          {icon}
        </span>
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-navy">{value}</p>
      <p className="text-xs text-slate-400">{hint}</p>
    </div>
  )
}

const STATE_STYLE: Record<ServerState, { icon: ReactNode; text: string; className: string }> = {
  ok: {
    icon: <CircleCheck size={16} />,
    text: 'Hoạt động',
    className: 'text-ok',
  },
  tat: {
    icon: <CircleMinus size={16} />,
    text: 'Đang tắt',
    className: 'text-slate-400',
  },
  loi: {
    icon: <CircleAlert size={16} />,
    text: 'Gián đoạn',
    className: 'text-err',
  },
}

/** Một dòng trạng thái: biểu tượng + nhãn chữ (không dùng màu đơn thuần). */
function StatusLine({
  state,
  label,
  detail,
}: {
  state: ServerState
  label: string
  detail: string
}) {
  const style = STATE_STYLE[state]
  return (
    <li className="flex items-start gap-2 text-sm">
      <span className={`mt-0.5 ${style.className}`} aria-hidden>
        {style.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-slate-800">{label}</span>
        <span className="block truncate text-xs text-slate-400" title={detail}>
          {detail}
        </span>
      </span>
      <span className={`shrink-0 text-xs font-medium ${style.className}`}>{style.text}</span>
    </li>
  )
}
