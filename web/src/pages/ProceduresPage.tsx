import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  ClipboardList,
  FileBadge,
  FilePen,
  HelpCircle,
  Inbox,
  LoaderCircle,
  PauseCircle,
  ShieldCheck,
  User,
  X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ApiError, api } from '../lib/api'
import { formatDate, formatDateTime } from '../lib/format'
import { useDialog } from '../lib/useDialog'
import { useAuth } from '../lib/auth'
import { useRequestUpdates } from '../lib/requestUpdates'
import { DEPARTMENTS } from '../lib/adminTypes'
import {
  QUICK_ACTIONS,
  openCount,
  requestKind,
  statusCounts,
  stepStates,
  type RequestKind,
} from '../lib/procedures'
import type { ChatPrefillState } from '../lib/reminders'
import type { RequestDetail, RequestListResponse } from '../lib/types'

const FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'moi_tao', label: 'Mới tạo' },
  { value: 'dang_xu_ly', label: 'Đang xử lý' },
  { value: 'da_duyet', label: 'Đã duyệt' },
  { value: 'tu_choi', label: 'Từ chối' },
  { value: 'hoan_tat', label: 'Hoàn tất' },
]

const BADGE: Record<string, string> = {
  moi_tao: 'bg-slate-100 text-slate-700',
  dang_xu_ly: 'bg-warn-bg text-warn',
  da_duyet: 'bg-ok-bg text-ok',
  hoan_tat: 'bg-ok-bg text-ok',
  tu_choi: 'bg-err-bg text-err',
}

function StatusBadge({ code, label }: { code: string; label: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[code] ?? BADGE.moi_tao}`}
    >
      {label.charAt(0).toLocaleUpperCase('vi') + label.slice(1)}
    </span>
  )
}

function CreatorTag({ creator }: { creator: string }) {
  const ai = creator === 'Trợ lý AI'
  return (
    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
      {ai ? <Bot size={14} /> : <User size={14} />} {creator}
    </span>
  )
}

const KIND_ICON: Record<RequestKind, { icon: ReactNode; tone: string }> = {
  xac_nhan: { icon: <FileBadge size={20} />, tone: 'bg-ok-bg text-primary' },
  bao_luu: { icon: <PauseCircle size={20} />, tone: 'bg-warn-bg text-warn' },
  phuc_khao: { icon: <FilePen size={20} />, tone: 'bg-slate-100 text-slate-700' },
  hoi_dap: { icon: <HelpCircle size={20} />, tone: 'bg-ok-bg text-ok' },
  khac: { icon: <ClipboardList size={20} />, tone: 'bg-slate-100 text-slate-600' },
}

function KindIcon({ kind, size = 'md' }: { kind: RequestKind; size?: 'md' | 'lg' }) {
  const k = KIND_ICON[kind]
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl ${k.tone} ${
        size === 'lg' ? 'h-12 w-12' : 'h-10 w-10'
      }`}
      aria-hidden="true"
    >
      {k.icon}
    </span>
  )
}

/** Các bước xử lý của đơn: chấm tròn + đường nối; chữ dưới mỗi bước (không chỉ dựa vào màu). */
function Stepper({ status, compact = false }: { status: string; compact?: boolean }) {
  const steps = stepStates(status)
  return (
    <ol className="flex w-full items-start" aria-label="Tiến trình xử lý đơn">
      {steps.map(({ step, state }, i) => (
        <li key={step.code} className="relative flex flex-1 flex-col items-center text-center">
          {i > 0 && (
            <span
              className={`absolute right-1/2 top-[9px] h-0.5 w-full -translate-x-2.5 ${
                state === 'todo' ? 'bg-line' : state === 'rejected' ? 'bg-err/40' : 'bg-primary'
              }`}
              aria-hidden="true"
            />
          )}
          <span
            className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
              state === 'done'
                ? 'bg-primary text-[#fff]'
                : state === 'current'
                  ? 'bg-white text-primary ring-2 ring-primary'
                  : state === 'rejected'
                    ? 'bg-err text-[#fff]'
                    : 'bg-white text-slate-400 ring-2 ring-line'
            }`}
          >
            {state === 'done' ? (
              <Check size={12} strokeWidth={3} />
            ) : state === 'rejected' ? (
              <X size={12} strokeWidth={3} />
            ) : (
              i + 1
            )}
          </span>
          <span
            className={`mt-1 leading-tight ${compact ? 'text-[11px]' : 'text-xs'} ${
              state === 'current'
                ? 'font-semibold text-primary'
                : state === 'rejected'
                  ? 'font-semibold text-err'
                  : state === 'done'
                    ? 'text-slate-700'
                    : 'text-slate-400'
            }`}
          >
            {step.label}
            <span className="sr-only">
              {state === 'done'
                ? ' (xong)'
                : state === 'current'
                  ? ' (đang ở bước này)'
                  : state === 'rejected'
                    ? ''
                    : ' (chưa tới)'}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Không tải được dữ liệu, vui lòng thử lại.'
}

/** "Thủ tục của em": đọc trực tiếp qua backend (không qua LLM) — xem /api/my/requests. */
export default function ProceduresPage() {
  const [filter, setFilter] = useState('')
  const { user } = useAuth()
  const navigate = useNavigate()
  const { updated, markRead } = useRequestUpdates(user?.ma_sv)
  // Đơn đang mở nằm trên đường dẫn (?don=DT-…): mã đơn trong câu trả lời ở trang chat mở thẳng
  // ngăn chi tiết; nút Quay lại của trình duyệt đóng ngăn
  const [params, setParams] = useSearchParams()
  const selected = params.get('don')
  const open = (maDon: string) => setParams({ don: maDon })
  // Mở đơn (bấm trong danh sách hoặc từ liên kết ở trang chat) = đã xem cập nhật của đơn đó
  useEffect(() => {
    if (selected) markRead(selected)
  }, [selected, markRead])
  const close = () => setParams({}, { replace: true })
  const ask = (prompt: string) =>
    navigate('/chat', { state: { prefill: prompt } satisfies ChatPrefillState })

  const fetchList = (status: string) =>
    api<RequestListResponse>(
      `/api/my/requests${status ? `?trang_thai=${encodeURIComponent(status)}` : ''}`,
    )
  // Danh sách không lọc: để đếm theo trạng thái (cùng khóa cache với bộ lọc "Tất cả")
  const all = useQuery({ queryKey: ['my-requests', ''], queryFn: () => fetchList('') })
  const list = useQuery({
    queryKey: ['my-requests', filter],
    queryFn: () => fetchList(filter),
    enabled: filter !== '',
  })
  const shown = filter ? list : all
  const counts = statusCounts(all.data?.don ?? [])
  const waiting = openCount(counts)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-5 px-3 py-6 sm:px-6">
        {/* Đầu trang */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy to-primary p-5 text-white shadow-md">
          <ClipboardList
            size={150}
            className="pointer-events-none absolute -right-6 -top-6 opacity-10"
            aria-hidden="true"
          />
          <div className="relative">
            <h1 className="text-xl font-semibold">Thủ tục của em</h1>
            <p className="mt-1 max-w-xl text-sm text-emerald-50/85">
              Theo dõi các đơn em đã gửi nhà trường. Muốn làm thủ tục mới, chọn bên dưới — trợ lý sẽ
              hỏi thêm thông tin và chỉ gửi đơn khi em bấm <b>Xác nhận</b>.
            </p>
            {all.data && (
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-white/15 px-3 py-1">
                  <b className="tabular-nums">{counts.tat_ca}</b> đơn đã gửi
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1">
                  <b className="tabular-nums">{waiting}</b> đang chờ xử lý
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1">
                  <b className="tabular-nums">{counts.tat_ca - waiting}</b> đã có kết quả
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Làm thủ tục mới */}
        <section aria-labelledby="new-procedure">
          <h2 id="new-procedure" className="mb-2 font-semibold text-navy">
            Làm thủ tục mới
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_ACTIONS.map((a) => (
              <button
                key={a.kind}
                type="button"
                onClick={() => ask(a.prompt)}
                className="group flex items-start gap-3 rounded-2xl border border-line bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md lg:flex-col"
              >
                <KindIcon kind={a.kind} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-navy group-hover:text-primary">
                    {a.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{a.description}</span>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary">
                    Nhờ trợ lý làm{' '}
                    <ArrowRight size={12} className="transition group-hover:translate-x-0.5" />
                  </span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck size={14} className="shrink-0 text-primary" />
            Mở khung chat với câu soạn sẵn; đơn chỉ được gửi sau khi em xem lại và bấm Xác nhận.
          </p>
        </section>

        {/* Danh sách đơn */}
        <section aria-labelledby="my-requests">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h2 id="my-requests" className="flex-1 font-semibold text-navy">
              Đơn của em
            </h2>
          </div>

          {updated.size > 0 && (
            <p className="mb-3 flex flex-wrap items-center gap-2 rounded-[10px] bg-ok-bg px-3 py-2 text-sm text-slate-700">
              <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span className="flex-1">
                Có {updated.size} đơn vừa được cán bộ xử lý kể từ lần em xem trước.
              </span>
              <button
                type="button"
                onClick={() => markRead()}
                className="text-sm font-medium text-primary hover:underline"
              >
                Đánh dấu đã xem hết
              </button>
            </p>
          )}

          <div className="mb-3 flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const n = counts[f.value || 'tat_ca'] ?? 0
              const active = filter === f.value
              return (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  aria-pressed={active}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm ${
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-line bg-white hover:border-primary'
                  }`}
                >
                  {f.label}
                  {all.data && (
                    <span
                      className={`min-w-5 rounded-full px-1.5 text-xs tabular-nums ${
                        active ? 'bg-white/20' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {n}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
            {shown.isPending && (
              <p className="flex items-center gap-2 p-6 text-sm text-slate-500">
                <LoaderCircle size={16} className="animate-spin" /> Đang tải…
              </p>
            )}
            {shown.isError && <p className="p-6 text-sm text-err">{errorText(shown.error)}</p>}
            {shown.data && shown.data.don.length === 0 && (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ok-bg text-primary">
                  <Inbox size={28} />
                </span>
                <p className="font-medium text-navy">
                  {filter ? 'Không có đơn nào ở trạng thái này' : 'Em chưa gửi đơn nào'}
                </p>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  {filter
                    ? 'Chọn "Tất cả" để xem mọi đơn của em.'
                    : 'Chọn một thủ tục ở trên, hoặc nhờ trợ lý trong khung chat: giấy xác nhận, đơn bảo lưu, đơn phúc khảo…'}
                </p>
              </div>
            )}
            {shown.data && shown.data.don.length > 0 && (
              <ul className="divide-y divide-line">
                {shown.data.don.map((d) => (
                  <li key={d.ma_don}>
                    <button
                      onClick={() => open(d.ma_don)}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-page"
                    >
                      <KindIcon kind={requestKind(d.loai_don)} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium text-navy">
                          {d.loai_don}
                          {updated.has(d.ma_don) && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                              Mới cập nhật
                            </span>
                          )}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                          <span>{d.ma_don}</span>
                          <span>Gửi {formatDate(d.ngay_tao)}</span>
                          <CreatorTag creator={d.tao_boi} />
                        </p>
                        <div className="mt-2 hidden max-w-sm sm:block">
                          <Stepper status={d.ma_trang_thai} compact />
                        </div>
                      </div>
                      <StatusBadge code={d.ma_trang_thai} label={d.trang_thai} />
                      <ChevronRight size={18} className="shrink-0 text-slate-400" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {/* Không hiện `thong_bao` của công cụ list_my_requests: câu đó viết cho trợ lý đọc
              ("Sinh viên có ... đơn") và trùng với khung trống ở trên khi chưa có đơn */}
        </section>
      </div>

      {selected && (
        <RequestDetailPanel
          maDon={selected}
          openClass={all.data?.don.find((d) => d.ma_don === selected)?.lop_da_mo}
          onRegister={ask}
          onClose={close}
        />
      )}
    </div>
  )
}

/** Khóa trong noi_dung là tiếng Việt không dấu (snake_case) -> hiển thị dễ đọc. */
const FIELD_LABELS: Record<string, string> = {
  muc_dich: 'Mục đích',
  so_ban: 'Số bản',
  ly_do: 'Lý do',
  hoc_ky_bat_dau: 'Học kỳ bắt đầu',
  so_hoc_ky: 'Số học kỳ',
  ma_hp: 'Mã học phần',
  ma_hoc_phan: 'Mã học phần',
  ma_hoc_ky: 'Học kỳ',
  hoc_ky: 'Học kỳ',
  diem_hien_tai: 'Điểm hiện tại',
  tu_hoc_ky: 'Từ học kỳ',
  lien_he: 'Liên hệ',
  cau_hoi: 'Câu hỏi',
  phong_ban: 'Gửi tới',
  noi_nhan: 'Nơi nhận',
  den_hoc_ky: 'Đến học kỳ',
  lop_da_mo: 'Lớp đã có chỗ',
}

function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

function RequestDetailPanel({
  maDon,
  openClass,
  onRegister,
  onClose,
}: {
  maDon: string
  /** Lớp đã có chỗ theo đề nghị này mà em chưa đăng ký. */
  openClass?: string
  onRegister: (prompt: string) => void
  onClose: () => void
}) {
  const detail = useQuery({
    queryKey: ['my-request', maDon],
    queryFn: () => api<RequestDetail>(`/api/my/requests/${encodeURIComponent(maDon)}`),
  })
  const d = detail.data
  const box = useDialog<HTMLElement>(onClose)

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết ${maDon}`}
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center gap-3">
          {d && <KindIcon kind={requestKind(d.ma_loai_don ?? d.loai_don)} size="lg" />}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold text-navy">{d?.loai_don ?? maDon}</h2>
            {d && <p className="text-xs text-slate-500">{maDon}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-page"
          >
            <X size={20} />
          </button>
        </div>

        {detail.isPending && <p className="text-sm text-slate-500">Đang tải…</p>}
        {detail.isError && <p className="text-sm text-err">{errorText(detail.error)}</p>}
        {d && (
          <div className="space-y-5 text-sm">
            <div className="rounded-xl border border-line p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                  Tiến trình
                </span>
                <StatusBadge code={d.ma_trang_thai} label={d.trang_thai} />
              </div>
              <Stepper status={d.ma_trang_thai} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="text-slate-500">Ngày tạo</dt>
              <dd>{formatDate(d.ngay_tao)}</dd>
              <dt className="text-slate-500">Cập nhật</dt>
              <dd>{formatDateTime(d.cap_nhat_luc)}</dd>
              <dt className="text-slate-500">Người tạo</dt>
              <dd>
                <CreatorTag creator={d.tao_boi} />
              </dd>
            </dl>

            <section>
              <h3 className="mb-2 font-medium text-navy">Nội dung</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl bg-page p-3">
                {Object.entries(d.noi_dung).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-slate-500">{fieldLabel(k)}</dt>
                    <dd className="break-words">
                      {k === 'phong_ban'
                        ? (DEPARTMENTS[String(v)] ?? String(v))
                        : typeof v === 'object'
                          ? JSON.stringify(v)
                          : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            {d.ghi_chu_xu_ly && (
              <section>
                <h3 className="mb-2 font-medium text-navy">
                  {d.ma_loai_don === 'hoi_dap' ? 'Trả lời của cán bộ' : 'Ghi chú của phòng ban'}
                </h3>
                <p
                  className={`whitespace-pre-wrap rounded-xl border-l-4 p-3 ${
                    d.ma_trang_thai === 'tu_choi'
                      ? 'border-err bg-err-bg'
                      : 'border-primary bg-ok-bg'
                  }`}
                >
                  {d.ghi_chu_xu_ly}
                </p>
              </section>
            )}
            {openClass && (
              <div>
                <button
                  type="button"
                  onClick={() => onRegister(`Đăng ký giúp em lớp ${openClass}.`)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-primary px-4 text-sm font-medium text-white hover:opacity-90"
                >
                  <Bot size={16} /> Nhờ trợ lý đăng ký lớp {openClass}
                </button>
                <p className="mt-1 text-xs text-slate-500">
                  Mở khung chat với câu soạn sẵn; chỉ đăng ký sau khi em bấm Xác nhận.
                </p>
              </div>
            )}
            {d.thong_bao && <p className="text-xs text-slate-400">{d.thong_bao}</p>}
          </div>
        )}
      </aside>
    </div>
  )
}
