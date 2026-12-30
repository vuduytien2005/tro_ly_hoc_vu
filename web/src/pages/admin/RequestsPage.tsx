// Duyệt đơn — quản trị viên đóng vai cán bộ phòng CTSV / đào tạo (thiết kế 2026-11-23-duyet-don).
// Ghi qua qlsv_api (nguồn sự thật, kiểm tra máy trạng thái); sinh viên thấy kết quả và ghi chú ở
// "Thủ tục của em" hoặc hỏi trợ lý.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookPlus, Bot, Check, Clock, Info, LoaderCircle, User, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import {
  Badge,
  Card,
  Drawer,
  Field,
  FilterChip,
  Initial,
  PageHeader,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../../components/admin/ui'
import { ClassRequestPanel } from '../../components/admin/ClassRequestPanel'
import { useClassRequest } from '../../lib/useClassRequest'
import {
  SectionDrawer,
  type SavedSection,
  type SectionEditing,
} from '../../components/admin/SectionDrawer'
import {
  OVERDUE_DAYS,
  insertTemplate,
  nextStatuses,
  replyTemplates,
  requestSteps,
  reviewNoteProblem,
  toQuery,
  waitingAge,
} from '../../lib/admin'
import {
  DEPARTMENTS,
  REQUEST_KIND,
  REQUEST_STATUS,
  type StaffRequest,
  type StaffRequestPage,
} from '../../lib/adminTypes'
import { OPEN_REQUEST_STATUSES } from '../../lib/adminOverview'
import { ApiError, api } from '../../lib/api'
import {
  noSeatWarning,
  seatsAddedReply,
  sectionOpenedReply,
  sectionToExtend,
} from '../../lib/classRequests'
import type { Section } from '../../lib/sections'
import { useCounts } from '../../lib/useCounts'
import { formatDateTime } from '../../lib/format'
import { requestToDraft } from '../../lib/knowledge'

const PAGE_SIZE = 20
const KEY = ['admin', 'requests']

const CONTENT_LABELS: Record<string, string> = {
  muc_dich: 'Mục đích',
  so_ban: 'Số bản',
  noi_nhan: 'Nơi nhận',
  ly_do: 'Lý do',
  tu_hoc_ky: 'Từ học kỳ',
  so_hoc_ky: 'Số học kỳ',
  ma_hp: 'Mã học phần',
  ten_hp: 'Tên học phần',
  ma_hoc_ky: 'Học kỳ',
  diem_thi: 'Điểm thi',
  lien_he: 'Liên hệ khi bảo lưu',
  so_dien_thoai: 'Số điện thoại',
  email_ca_nhan: 'Email cá nhân',
  cau_hoi: 'Câu hỏi',
  phong_ban: 'Phòng ban',
}

const ACTION_LABELS: Record<string, string> = {
  dang_xu_ly: 'Nhận xử lý',
  da_duyet: 'Duyệt',
  tu_choi: 'Từ chối',
  hoan_tat: 'Hoàn tất (đã trả kết quả)',
}

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback

function StatusBadge({ code }: { code: string }) {
  const s = REQUEST_STATUS[code]
  return <Badge className={s?.className ?? 'bg-slate-100'}>{s?.label ?? code}</Badge>
}

export default function RequestsPage() {
  const [filters, setFilters] = useState({
    trang_thai: 'moi_tao',
    loai_don: '',
  })
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<StaffRequest | null>(null)
  const set = (key: keyof typeof filters) => (value: string) => {
    setFilters((f) => ({ ...f, [key]: value }))
    setPage(1)
  }

  const requests = useQuery({
    queryKey: [...KEY, filters, page],
    queryFn: () =>
      api<StaffRequestPage>(
        `/api/admin/requests${toQuery({ ...filters, page, page_size: PAGE_SIZE })}`,
      ),
    placeholderData: (prev) => prev,
  })
  const statusCounts = useCounts(
    KEY,
    '/api/admin/requests',
    'trang_thai',
    ['', ...Object.keys(REQUEST_STATUS)],
    { loai_don: filters.loai_don },
  )
  // Cùng khóa với trang Tổng quan: 100 đơn mới nhất mỗi trạng thái còn mở
  const openRequests = useQuery({
    queryKey: [...KEY, 'open'],
    queryFn: () =>
      Promise.all(
        OPEN_REQUEST_STATUSES.map((st) =>
          api<StaffRequestPage>(`/api/admin/requests?trang_thai=${st}&page_size=100`),
        ),
      ),
    refetchInterval: 60_000,
    retry: false,
  })
  const overdue = (openRequests.data ?? [])
    .flatMap((p) => p.don)
    .filter((d) => waitingAge(d.created_at, d.trang_thai)?.overdue)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
  const partial = openRequests.data?.some((p) => p.tong > p.don.length) ?? false
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const overdueRows = overdue.filter((d) => !filters.loai_don || d.loai_don === filters.loai_don)
  const rows = onlyOverdue ? overdueRows : requests.data?.don

  const totalPages = requests.data ? Math.max(1, Math.ceil(requests.data.tong / PAGE_SIZE)) : 1

  return (
    <>
      <PageHeader title="Đơn từ" />

      <p className="mb-4 flex items-start gap-2 rounded-xl bg-primary/5 px-3 py-2 text-sm text-slate-600">
        <Info size={16} className="mt-0.5 shrink-0 text-primary" />
        Mô phỏng phần việc của phòng Công tác sinh viên: xử lý đơn sinh viên (hoặc trợ lý AI) đã
        nộp. Kết quả và ghi chú hiện ngay ở trang "Thủ tục của em" của sinh viên.
      </p>

      {overdue.length > 0 && !onlyOverdue && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-warn-bg px-4 py-3 text-sm text-warn">
          <Clock size={18} className="shrink-0" />
          <p className="flex-1">
            <b>
              {partial ? 'Ít nhất ' : ''}
              {overdue.length} đơn
            </b>{' '}
            đã chờ quá {OVERDUE_DAYS} ngày, lâu nhất{' '}
            {waitingAge(overdue[0].created_at, overdue[0].trang_thai)?.days} ngày.
          </p>
          <button className={secondaryButton} onClick={() => setOnlyOverdue(true)}>
            Xem đơn chờ lâu
          </button>
        </div>
      )}

      <Card className="mb-4 space-y-3 p-4">
        <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
          {['', ...Object.keys(REQUEST_STATUS)].map((v) => (
            <FilterChip
              key={v}
              label={v ? REQUEST_STATUS[v].label : 'Tất cả'}
              count={statusCounts[v] ?? '…'}
              active={!onlyOverdue && filters.trang_thai === v}
              onClick={() => {
                setOnlyOverdue(false)
                set('trang_thai')(v)
              }}
            />
          ))}
          <FilterChip
            label={`Chờ quá ${OVERDUE_DAYS} ngày`}
            count={openRequests.data ? `${partial ? '≥ ' : ''}${overdueRows.length}` : '…'}
            active={onlyOverdue}
            onClick={() => setOnlyOverdue((v) => !v)}
          />
        </div>
        <div role="group" aria-label="Lọc theo loại đơn" className="flex flex-wrap gap-2">
          {['', ...Object.keys(REQUEST_KIND)].map((v) => (
            <FilterChip
              key={v}
              label={v ? REQUEST_KIND[v] : 'Mọi loại đơn'}
              active={filters.loai_don === v}
              onClick={() => set('loai_don')(v)}
            />
          ))}
        </div>
      </Card>

      {requests.isError && (
        <p role="alert" className="mb-3 rounded-[10px] bg-err-bg px-3 py-2 text-sm text-err">
          {errorText(requests.error, 'Không tải được danh sách đơn.')}
        </p>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm">
          <thead className="border-b border-line bg-page text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Mã đơn</th>
              <th className="px-4 py-3 font-medium">Sinh viên</th>
              <th className="px-4 py-3 font-medium">Loại</th>
              <th className="px-4 py-3 font-medium">Nộp lúc</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 text-right font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows?.map((d) => (
              <tr
                key={d.ma_don}
                className={
                  waitingAge(d.created_at, d.trang_thai)?.overdue
                    ? 'shadow-[inset_4px_0_0_var(--color-warn)]'
                    : ''
                }
              >
                <td className="px-4 py-3 font-mono text-navy">{d.ma_don}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Initial name={d.ho_ten} />
                    <div>
                      <p className="font-medium">{d.ho_ten}</p>
                      <p className="font-mono text-xs text-slate-500">{d.ma_sv}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <p>{REQUEST_KIND[d.loai_don] ?? d.loai_don}</p>
                  <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                    {d.tao_boi === 'tro_ly_ai' ? <Bot size={13} /> : <User size={13} />}
                    {d.tao_boi === 'tro_ly_ai' ? 'Trợ lý AI' : 'Sinh viên'}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <p>{formatDateTime(d.created_at)}</p>
                  <WaitingTag createdAt={d.created_at} status={d.trang_thai} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge code={d.trang_thai} />
                </td>
                <td className="px-4 py-3 text-right">
                  <button className={secondaryButton} onClick={() => setOpen(d)}>
                    {nextStatuses(d.trang_thai, d.loai_don).length ? 'Xử lý' : 'Xem'}
                  </button>
                </td>
              </tr>
            ))}
            {rows?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-slate-500">
                  Không có đơn nào khớp bộ lọc.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-slate-500">
          {onlyOverdue
            ? `${overdueRows.length} đơn, chờ lâu nhất ở trên`
            : requests.data
              ? `${requests.data.tong} đơn · trang ${page}/${totalPages}`
              : 'Đang tải…'}
        </span>
        <div className="flex gap-2">
          <button
            className={secondaryButton}
            disabled={onlyOverdue || page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Trước
          </button>
          <button
            className={secondaryButton}
            disabled={onlyOverdue || page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Sau
          </button>
        </div>
      </div>

      {open && <ReviewDrawer request={open} onClose={() => setOpen(null)} />}
    </>
  )
}

export function ReviewDrawer({ request, onClose }: { request: StaffRequest; onClose: () => void }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [current, setCurrent] = useState(request)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const isQuestion = current.loai_don === 'hoi_dap'
  const steps = nextStatuses(current.trang_thai, current.loai_don)
  const templates = replyTemplates(current.loai_don, steps)
  // Đơn xin mở lớp: mở lớp / thêm chỗ ngay tại đây
  const classInfo = useClassRequest(current)
  const [editing, setEditing] = useState<SectionEditing | null>(null)
  const [seatWarning, setSeatWarning] = useState<string | null>(null)
  // Lớp vừa mở / thêm chỗ cho đơn này: gửi kèm khi trả lời để sinh viên được nhắc đăng ký
  const [readyClass, setReadyClass] = useState<string | null>(null)

  const review = useMutation({
    mutationFn: ({
      trang_thai,
      loi_nhan,
      lop = readyClass,
    }: {
      trang_thai: string
      loi_nhan?: string
      lop?: string | null
    }) =>
      api<StaffRequest>(`/api/admin/requests/${encodeURIComponent(current.ma_don)}`, {
        method: 'PATCH',
        json: {
          trang_thai,
          ghi_chu_xu_ly: (loi_nhan ?? note).trim() || null,
          ...(lop && trang_thai === 'hoan_tat' ? { lop_da_mo: lop } : {}),
        },
      }),
    onSuccess: (updated) => {
      setCurrent((c) => ({ ...c, ...updated }))
      setNote('')
      queryClient.invalidateQueries({ queryKey: KEY })
    },
  })

  const act = (target: string, confirmed = false) => {
    const p = reviewNoteProblem(target, note, current.loai_don)
    setProblem(p)
    // Trả lời "đã mở lớp" mà lớp vẫn đầy thì sinh viên vẫn không đăng ký được -> hỏi lại một lần
    const w = !p && !confirmed && target === 'hoan_tat' ? noSeatWarning(classInfo.seats) : null
    setSeatWarning(w)
    if (!p && !w) review.mutate({ trang_thai: target })
  }

  // "Thêm 1 chỗ và trả lời": thêm chỗ THÀNH CÔNG rồi mới gửi lời nhắn, để không báo sai cho sinh viên
  const extendTarget = sectionToExtend(classInfo.seats, current.noi_dung.cau_hoi)
  const extend = useMutation({
    mutationFn: (s: Section) =>
      api<Section>(`/api/admin/sections/${encodeURIComponent(s.ma_lop)}`, {
        method: 'PATCH',
        json: { si_so_toi_da: s.da_dang_ky + 1 },
      }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sections'] })
      setSeatWarning(null)
      const text = insertTemplate(note, seatsAddedReply(saved))
      setNote(text) // gửi lỗi thì lời nhắn vẫn còn trong ô để bấm Trả lời lại
      setReadyClass(saved.ma_lop)
      review.mutate({ trang_thai: 'hoan_tat', loi_nhan: text, lop: saved.ma_lop })
    },
  })

  const sectionSaved = async (saved: SavedSection) => {
    setSeatWarning(null)
    if (saved.de_nghi_da_tra_loi?.includes(current.ma_don)) {
      // qlsv đã trả lời đơn này cùng lúc mở lớp: đọc lại để hiện đúng lời nhắn đã gửi
      setCurrent((c) => ({ ...c, trang_thai: 'hoan_tat' }))
      const done = await api<StaffRequestPage>(
        `/api/admin/requests${toQuery({ loai_don: 'hoi_dap', trang_thai: 'hoan_tat', page_size: 100 })}`,
      ).catch(() => null)
      const fresh = done?.don.find((d) => d.ma_don === current.ma_don)
      if (fresh) setCurrent((c) => ({ ...c, ...fresh }))
    } else if (saved.con_trong > 0 && steps.includes('hoan_tat')) {
      const reply = editing?.mode === 'edit' ? seatsAddedReply(saved) : sectionOpenedReply(saved)
      setNote((n) => insertTemplate(n, reply))
      setReadyClass(saved.ma_lop)
    }
  }

  if (editing && classInfo.semester)
    return (
      <SectionDrawer
        editing={editing}
        maHocKy={classInfo.semester.ma_hoc_ky}
        onClose={() => setEditing(null)}
        onSaved={sectionSaved}
      />
    )

  return (
    <Drawer title={`Đơn ${current.ma_don}`} onClose={onClose}>
      <Steps status={current.trang_thai} loai={current.loai_don} />
      <dl className="mb-4 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2 text-sm">
        <dt className="text-slate-500">Sinh viên</dt>
        <dd>
          {current.ho_ten}{' '}
          <span className="font-mono text-xs text-slate-500">({current.ma_sv})</span>
        </dd>
        <dt className="text-slate-500">Loại đơn</dt>
        <dd>{REQUEST_KIND[current.loai_don] ?? current.loai_don}</dd>
        <dt className="text-slate-500">Trạng thái</dt>
        <dd>
          <StatusBadge code={current.trang_thai} />
        </dd>
        <dt className="text-slate-500">Nộp lúc</dt>
        <dd>{formatDateTime(current.created_at)}</dd>
        {Object.entries(current.noi_dung).map(([k, v]) =>
          v == null || v === '' ? null : (
            <Row
              key={k}
              label={CONTENT_LABELS[k] ?? k}
              value={k === 'phong_ban' ? (DEPARTMENTS[String(v)] ?? String(v)) : contentText(v)}
            />
          ),
        )}
        {current.ghi_chu_xu_ly && (
          <Row
            label={isQuestion ? 'Trả lời của cán bộ' : 'Ghi chú xử lý'}
            value={current.ghi_chu_xu_ly}
          />
        )}
      </dl>

      <ClassRequestPanel info={classInfo} onEdit={setEditing} />

      {steps.length > 0 ? (
        <div className="space-y-3 border-t border-line pt-4">
          {templates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500">Câu mẫu:</span>
              {templates.map((t) => (
                <button
                  key={t.nhan}
                  type="button"
                  title={t.noi_dung}
                  onClick={() => setNote((n) => insertTemplate(n, t.noi_dung))}
                  className="rounded-full border border-line px-2.5 py-1 text-slate-600 hover:border-primary hover:text-primary"
                >
                  {t.nhan}
                </button>
              ))}
            </div>
          )}
          <Field
            label={
              isQuestion
                ? 'Nội dung trả lời (bắt buộc khi trả lời hoặc từ chối)'
                : 'Ghi chú gửi sinh viên (bắt buộc khi từ chối)'
            }
          >
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={2000}
              className={`${inputClass} h-auto w-full py-2`}
              placeholder={
                isQuestion
                  ? 'Vd: Học bổng KKHT xét theo điểm học kỳ liền trước, tối thiểu 15 tín chỉ.'
                  : 'Vd: Nhận giấy tại phòng CTSV từ thứ Hai.'
              }
            />
          </Field>
          {(problem || review.isError) && (
            <p role="alert" className="rounded-[10px] bg-err-bg px-3 py-2 text-sm text-err">
              {problem ?? errorText(review.error, 'Không cập nhật được đơn, thử lại sau.')}
            </p>
          )}
          {seatWarning && (
            <div role="alert" className="rounded-[10px] bg-warn-bg px-3 py-2 text-sm text-warn">
              <p>{seatWarning}</p>
              {extend.isError && (
                <p className="mt-1 text-err">
                  {errorText(extend.error, 'Không thêm được chỗ, chưa gửi trả lời.')}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {extendTarget && (
                  <button
                    type="button"
                    className={primaryButton}
                    disabled={extend.isPending || review.isPending}
                    onClick={() => extend.mutate(extendTarget)}
                  >
                    {extend.isPending && <LoaderCircle size={15} className="animate-spin" />}
                    Thêm 1 chỗ vào {extendTarget.ma_lop} và trả lời
                  </button>
                )}
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={extend.isPending || review.isPending}
                  onClick={() => act('hoan_tat', true)}
                >
                  Chỉ trả lời, không thêm chỗ
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {steps.map((s) => (
              <button
                key={s}
                disabled={review.isPending}
                onClick={() => act(s)}
                className={
                  s === 'tu_choi'
                    ? `${secondaryButton} border-err text-err`
                    : s === 'dang_xu_ly'
                      ? secondaryButton
                      : primaryButton
                }
              >
                {review.isPending && review.variables.trang_thai === s && (
                  <LoaderCircle size={15} className="animate-spin" />
                )}
                {isQuestion && s === 'hoan_tat' ? 'Trả lời' : (ACTION_LABELS[s] ?? s)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="border-t border-line pt-4 text-sm text-slate-500">
          Đơn đã kết thúc, không còn bước xử lý nào.
        </p>
      )}
      {isQuestion && current.trang_thai === 'hoan_tat' && current.ghi_chu_xu_ly && (
        <div className="mt-4 rounded-xl bg-primary/5 p-3 text-sm">
          <p className="mb-2 text-slate-600">
            Câu hỏi này có thể giúp sinh viên khác? Đưa vào kho để trợ lý trả lời được lần sau (sẽ
            mở form để bỏ thông tin cá nhân trước khi lưu).
          </p>
          <button
            className={secondaryButton}
            onClick={() =>
              navigate('/admin/tri-thuc', { state: { draft: requestToDraft(current) } })
            }
          >
            <BookPlus size={15} /> Đưa vào kho hỏi đáp
          </button>
        </div>
      )}
    </Drawer>
  )
}

const STEP_CLASS = {
  done: 'border-primary bg-primary text-white',
  current: 'border-primary bg-white text-primary',
  todo: 'border-line bg-white text-slate-500',
  rejected: 'border-err bg-err-bg text-err',
}

/** Dải tiến trình của đơn: bước đã qua (dấu tích), bước hiện tại, bước còn lại. */
function Steps({ status, loai }: { status: string; loai: string }) {
  return (
    <ol className="mb-5 flex items-start">
      {requestSteps(status, loai).map((s, i) => (
        <li
          key={s.status}
          aria-current={s.state === 'current' ? 'step' : undefined}
          className="relative flex flex-1 flex-col items-center gap-1 text-center text-xs"
        >
          {i > 0 && (
            <span
              aria-hidden="true"
              className={`absolute right-1/2 top-3.5 h-0.5 w-full ${s.state === 'todo' ? 'bg-line' : 'bg-primary'}`}
            />
          )}
          <span
            className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 font-semibold ${STEP_CLASS[s.state]}`}
          >
            {s.state === 'done' ? (
              <Check size={14} />
            ) : s.state === 'rejected' ? (
              <X size={14} />
            ) : (
              i + 1
            )}
          </span>
          <span className={s.state === 'todo' ? 'text-slate-500' : 'font-medium text-navy'}>
            {REQUEST_STATUS[s.status]?.label ?? s.status}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd className="whitespace-pre-wrap">{value}</dd>
    </>
  )
}

/** Giá trị trong noi_dung có thể lồng (vd lien_he: {so_dien_thoai, email_ca_nhan}). */
function contentText(v: unknown): string {
  if (v != null && typeof v === 'object') {
    return Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x != null && x !== '')
      .map(([k, x]) => `${CONTENT_LABELS[k] ?? k}: ${String(x)}`)
      .join(' · ')
  }
  return String(v)
}

/** "Chờ N ngày" dưới ngày gửi; quá hạn thì thêm biểu tượng đồng hồ + chữ đậm (không chỉ đổi màu). */
function WaitingTag({ createdAt, status }: { createdAt: string; status: string }) {
  const age = waitingAge(createdAt, status)
  if (!age) return null
  return (
    <p
      className={`inline-flex items-center gap-1 text-xs ${age.overdue ? 'font-medium text-warn' : 'text-slate-500'}`}
      title={age.overdue ? `Đã chờ quá ${OVERDUE_DAYS} ngày` : undefined}
    >
      {age.overdue && <Clock size={12} aria-hidden />}
      {age.label}
    </p>
  )
}
