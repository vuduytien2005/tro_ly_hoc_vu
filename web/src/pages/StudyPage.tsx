import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  CircleAlert,
  GraduationCap,
  LoaderCircle,
  MessageCircle,
  Printer,
  Target,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router'
import { GpaChart } from '../components/study/GpaChart'
import { ApiError } from '../lib/api'
import { EMBLEM_SRC, initials } from '../lib/branding'
import { GPA_CLASSES, classify, defaultNextCredits, gpaGoal } from '../lib/gpaGoal'
import { downloadExamCalendar, examForm } from '../lib/examCalendar'
import { formatDate, formatDateTime, formatDecimal } from '../lib/format'
import {
  CERTIFICATE_LABELS,
  OVERVIEW_QUERY,
  overviewQuery,
  semesterOptions,
  STUDENT_STATUS,
  TUITION_STATUS,
  buildAlerts,
  creditPercent,
  formatVnd,
  formatVndRange,
  groupBySemester,
  semesterLabel,
  type Alert,
  type ExamSchedule,
  type Overview,
  type Schedule,
  type TranscriptRow,
  weekGrid,
} from '../lib/overview'
import type { ChatPrefillState } from '../lib/reminders'
import {
  countdownLabel,
  daysUntil,
  gradeDistribution,
  semesterGpas,
  todayLabel,
} from '../lib/studyStats'

function useAsk(): (question: string) => void {
  const navigate = useNavigate()
  return (question) =>
    navigate('/chat', {
      state: { prefill: question } satisfies ChatPrefillState,
    })
}

/**
 * Đang in (Ctrl+P hoặc nút "In / Lưu PDF") -> mở hết bảng điểm. flushSync: trình duyệt chụp trang
 * ngay sau sự kiện beforeprint, nên phải vẽ lại đồng bộ.
 */
function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  return printing
}

function AskButton({ question, label = 'Hỏi trợ lý' }: { question: string; label?: string }) {
  const ask = useAsk()
  return (
    <button
      onClick={() => ask(question)}
      className="inline-flex h-8 shrink-0 print:hidden items-center gap-1.5 rounded-full border border-line bg-white px-3 text-xs font-medium text-primary hover:border-primary"
    >
      <MessageCircle size={14} /> {label}
    </button>
  )
}

function Card({
  icon,
  title,
  action,
  children,
}: {
  icon: ReactNode
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5 print:shadow-none">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ok-bg text-primary">
          {icon}
        </span>
        <h2 className="flex-1 font-semibold text-navy">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Unavailable({ paused, missing }: { paused: boolean; missing: boolean }) {
  return (
    <p className="text-sm text-slate-500">
      {paused
        ? 'Chức năng này đang tạm dừng.'
        : missing
          ? 'Chưa có dữ liệu cho học kỳ này.'
          : 'Chưa tải được phần này, em thử tải lại trang sau ít phút.'}
    </p>
  )
}

const ALERT_STYLE: Record<Alert['muc_do'], { box: string; icon: ReactNode }> = {
  khan: {
    box: 'border-err/30 bg-err-bg text-err',
    icon: <AlertTriangle size={20} />,
  },
  chu_y: {
    box: 'border-warn/30 bg-warn-bg text-warn',
    icon: <CircleAlert size={20} />,
  },
  tot: {
    box: 'border-ok/30 bg-ok-bg text-ok',
    icon: <CheckCircle2 size={20} />,
  },
}

function AlertBox({ alert }: { alert: Alert }) {
  const style = ALERT_STYLE[alert.muc_do]
  return (
    <div className={`flex flex-wrap items-start gap-3 rounded-2xl border p-4 ${style.box}`}>
      <span className="mt-0.5">{style.icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{alert.tieu_de}</p>
        <p className="text-sm opacity-90">{alert.chi_tiet}</p>
      </div>
      <AskButton question={alert.cau_hoi} />
    </div>
  )
}

function Stat({
  icon,
  label,
  value,
  badge,
  sub,
}: {
  icon: ReactNode
  label: string
  value: string
  badge?: ReactNode
  sub?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-sm print:shadow-none">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ok-bg text-primary">
          {icon}
        </span>
        <p className="flex-1 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {badge}
      </div>
      <p className="mt-2 text-2xl font-semibold text-navy tabular-nums">{value}</p>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

function gradeClass(diemChu: string | null): string {
  if (diemChu === 'F') return 'bg-err-bg text-err'
  if (diemChu?.startsWith('A')) return 'bg-ok-bg text-ok'
  return 'bg-slate-100 text-slate-700'
}

/** "Học tập của em": đọc trực tiếp qua backend (không qua LLM) — xem /api/my/overview. */
export default function StudyPage() {
  // '' = học kỳ hiện tại (truy vấn dùng chung với gợi ý ở chat)
  const [semester, setSemester] = useState('')
  const base = useQuery(OVERVIEW_QUERY)
  const picked = useQuery({
    ...overviewQuery(semester),
    enabled: semester !== '',
    placeholderData: (prev) => prev,
  })
  const query = semester ? picked : base
  const current =
    base.data?.thoi_khoa_bieu?.hoc_ky ?? base.data?.lich_thi?.hoc_ky ?? base.data?.hoc_phi?.hoc_ky
  const options = semesterOptions(current, base.data?.bang_diem?.ket_qua ?? []).filter(
    (c) => c !== current,
  )

  return (
    <div className="h-full overflow-y-auto print:h-auto print:overflow-visible">
      <div className="mx-auto max-w-5xl space-y-4 px-3 py-6 sm:px-6 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center gap-3">
          <GraduationCap className="text-primary" />
          <h1 className="flex-1 whitespace-nowrap text-xl font-semibold text-navy">
            Học tập của em
          </h1>
          {base.data && (
            <label className="flex items-center gap-2 text-sm text-slate-600 print:hidden">
              <span className="hidden sm:inline">Học kỳ</span>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="h-9 rounded-[10px] border border-line bg-white px-2 text-sm"
                title="Áp dụng cho thời khóa biểu, lịch thi, học phí"
              >
                <option value="">Hiện tại{current ? ` (${semesterLabel(current)})` : ''}</option>
                {options.map((c) => (
                  <option key={c} value={c}>
                    {semesterLabel(c)}
                  </option>
                ))}
              </select>
              {semester && picked.isFetching && (
                <LoaderCircle size={14} className="animate-spin text-slate-400" />
              )}
            </label>
          )}
          {base.data && (
            <button
              type="button"
              onClick={() => window.print()}
              title='In hoặc chọn máy in "Lưu thành PDF"'
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-white px-3 text-sm text-slate-700 hover:bg-page print:hidden"
            >
              <Printer size={16} /> <span className="hidden sm:inline">In / Lưu PDF</span>
            </button>
          )}
        </div>
        {query.dataUpdatedAt > 0 && (
          <p className="hidden text-xs text-slate-500 print:block">
            Số liệu từ Trợ lý học vụ lúc{' '}
            {formatDateTime(new Date(query.dataUpdatedAt).toISOString())} — bản tham khảo, không
            thay giấy xác nhận chính thức của nhà trường.
          </p>
        )}
        {query.isPending && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <LoaderCircle size={16} className="animate-spin" /> Đang tải…
          </p>
        )}
        {query.isError && (
          <p className="text-sm text-err">
            {query.error instanceof ApiError
              ? query.error.message
              : 'Không tải được dữ liệu, vui lòng thử lại.'}
          </p>
        )}
        {query.data && <OverviewBody data={query.data} onPickSemester={setSemester} />}
      </div>
    </div>
  )
}

function OverviewBody({
  data,
  onPickSemester,
}: {
  data: Overview
  onPickSemester: (code: string) => void
}) {
  const upcoming = data.thoi_khoa_bieu_ky_toi
  const upcomingFee = data.hoc_phi_ky_toi?.tam_tinh
  const paused = (tool: string) => data.tam_dung.includes(tool)
  const missing = (tool: string) => (data.khong_co_du_lieu ?? []).includes(tool)
  const alerts = buildAlerts(data)
  const p = data.ho_so
  const t = data.bang_diem
  const g = data.tot_nghiep
  const fee = data.hoc_phi
  const estimate = fee?.tam_tinh

  return (
    <>
      {p && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-navy to-primary p-5 text-white shadow-md print:shadow-none">
          <img
            src={EMBLEM_SRC}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 h-44 w-44 opacity-10 print:hidden"
          />
          <div className="relative flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/15 text-2xl font-semibold ring-2 ring-white/30">
              {initials(p.ho_ten)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">{p.ho_ten}</p>
              <p className="text-sm text-emerald-50/85">
                Lớp {p.lop} · {p.nganh} · Khóa {p.khoa}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                <span className="inline-flex rounded-full bg-white/15 px-2.5 py-0.5">
                  {STUDENT_STATUS[p.trang_thai] ?? p.trang_thai}
                </span>
                {t && t.tin_chi_tich_luy > 0 && (
                  <span className="inline-flex rounded-full bg-accent/90 px-2.5 py-0.5 font-medium text-[#3b2600]">
                    Học lực: {classify(t.gpa_tich_luy)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <AlertBox key={a.tieu_de} alert={a} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat
          icon={<TrendingUp size={16} />}
          label="GPA tích lũy"
          value={t ? formatDecimal(t.gpa_tich_luy, 2) : '—'}
          badge={
            t && t.tin_chi_tich_luy > 0 ? (
              <span className="rounded-full bg-ok-bg px-2 py-0.5 text-xs font-medium text-ok">
                {classify(t.gpa_tich_luy)}
              </span>
            ) : undefined
          }
          sub={g ? `Tối thiểu để tốt nghiệp: ${formatDecimal(g.gpa_toi_thieu, 2)}` : 'Thang điểm 4'}
        />
        <Stat
          icon={<GraduationCap size={16} />}
          label="Tín chỉ tích lũy"
          value={
            g
              ? `${g.tin_chi_tich_luy}/${g.tong_tin_chi_yeu_cau}`
              : t
                ? `${t.tin_chi_tich_luy}`
                : '—'
          }
          badge={
            g ? (
              <span className="text-xs font-medium text-primary tabular-nums">
                {creditPercent(g.tin_chi_tich_luy, g.tong_tin_chi_yeu_cau)}%
              </span>
            ) : undefined
          }
          sub={
            g && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-[#22c55e]"
                  style={{
                    width: `${creditPercent(g.tin_chi_tich_luy, g.tong_tin_chi_yeu_cau)}%`,
                  }}
                />
              </div>
            )
          }
        />
        <Stat
          icon={<Wallet size={16} />}
          label="Học phí"
          value={
            estimate
              ? formatVndRange(estimate.so_tien_tu, estimate.so_tien_den)
              : fee
                ? fee.con_no > 0
                  ? formatVnd(fee.con_no)
                  : 'Đã nộp đủ'
                : '—'
          }
          sub={
            fee &&
            (estimate
              ? `Tạm tính · ${estimate.tin_chi} tín chỉ`
              : fee.con_no > 0
              ? `Còn nợ · ${TUITION_STATUS[fee.trang_thai] ?? fee.trang_thai}`
              : `${formatVnd(fee.phai_nop ?? 0)} · ${semesterLabel(fee.hoc_ky)}`)
          }
        />
      </div>

      <div className="space-y-4">
        <Card
          icon={<CalendarDays size={18} />}
          title={`Thời khóa biểu${data.thoi_khoa_bieu ? ` · ${semesterLabel(data.thoi_khoa_bieu.hoc_ky)}` : ''}`}
        >
          {upcoming && upcoming.lop.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary/5 px-3 py-2 text-sm text-slate-700 print:hidden">
              <CalendarDays size={16} className="shrink-0 text-primary" />
              <span className="flex-1">
                Em đã đăng ký <strong>{upcoming.lop.length} lớp</strong> ({upcoming.tong_tin_chi}{' '}
                tín chỉ) cho <strong>{semesterLabel(upcoming.hoc_ky)}</strong>:{' '}
                {upcoming.lop.map((c) => c.ma_lop).join(', ')}.
                {upcomingFee && (
                  <>
                    {' '}
                    Học phí tạm tính:{' '}
                    <strong>
                      {formatVndRange(upcomingFee.so_tien_tu, upcomingFee.so_tien_den)}
                    </strong>{' '}
                    (tham khảo, chưa cần nộp).
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => onPickSemester(upcoming.hoc_ky)}
                className="rounded-[10px] border border-primary/30 bg-white px-3 py-1 text-sm font-medium text-primary hover:bg-primary/5"
              >
                Xem thời khóa biểu học kỳ này
              </button>
            </div>
          )}
          {!data.thoi_khoa_bieu ? (
            <Unavailable
              paused={paused('get_current_schedule')}
              missing={missing('get_current_schedule')}
            />
          ) : data.thoi_khoa_bieu.lop.length === 0 ? (
            <p className="text-sm text-slate-500">Em chưa đăng ký lớp nào trong học kỳ này.</p>
          ) : (
            <>
              <WeekTimetable classes={data.thoi_khoa_bieu.lop} />
              <ul className="divide-y divide-line sm:hidden">
                {data.thoi_khoa_bieu.lop.map((c) => (
                  <li key={c.ma_lop} className="py-2">
                    <p className="font-medium text-navy">{c.ten_hp}</p>
                    <p className="text-xs text-slate-500">
                      {c.thu}, tiết {c.tiet} · Phòng {c.phong} · {c.giang_vien} · {c.ma_lop}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card
          icon={<CalendarClock size={18} />}
          title="Lịch thi"
          action={
            data.lich_thi && data.lich_thi.lich_thi.length > 0 ? (
              <button
                type="button"
                onClick={() => downloadExamCalendar(data.lich_thi!.lich_thi, data.lich_thi!.hoc_ky)}
                title="Tải tệp .ics để thêm vào Google Calendar, Outlook hoặc lịch điện thoại (nhắc trước 1 ngày)"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[10px] border border-line px-2.5 text-xs text-slate-700 hover:bg-page print:hidden"
              >
                <CalendarPlus size={14} /> Thêm vào lịch
              </button>
            ) : undefined
          }
        >
          {!data.lich_thi ? (
            <Unavailable
              paused={paused('get_exam_schedule')}
              missing={missing('get_exam_schedule')}
            />
          ) : data.lich_thi.lich_thi.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có lịch thi trong học kỳ này.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.lich_thi.lich_thi.map((e) => (
                <ExamItem key={e.ma_lop} exam={e} />
              ))}
            </ul>
          )}
        </Card>
      </div>

      {t && semesterGpas(t.ket_qua).length > 0 && (
        <Card icon={<TrendingUp size={18} />} title="Điểm trung bình theo học kỳ">
          <GpaChart data={semesterGpas(t.ket_qua)} minimum={g?.gpa_toi_thieu} />
          <GradeChips rows={t.ket_qua} />
          <p className="mt-2 text-xs text-slate-400">
            Thang 4, có trọng số tín chỉ, tính mọi học phần có điểm trong kỳ (kể cả điểm F và lần
            học lại) — có thể khác điểm tích lũy chính thức.
          </p>
        </Card>
      )}

      {t && t.tin_chi_tich_luy > 0 && (
        <GpaGoalCard
          gpa={t.gpa_tich_luy}
          credits={t.tin_chi_tich_luy}
          registered={data.thoi_khoa_bieu?.tong_tin_chi}
        />
      )}

      <Card
        icon={<GraduationCap size={18} />}
        title="Tiến độ tốt nghiệp"
        action={<AskButton question="Em còn thiếu gì để tốt nghiệp?" />}
      >
        {!g ? (
          <Unavailable
            paused={paused('get_graduation_progress')}
            missing={missing('get_graduation_progress')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium text-slate-600">Chứng chỉ</p>
              <ul className="space-y-1.5">
                {Object.entries(g.chung_chi).map(([k, ok]) => (
                  <li key={k} className="flex items-center gap-2 text-sm">
                    {ok ? (
                      <CheckCircle2 size={16} className="text-ok" />
                    ) : (
                      <XCircle size={16} className="text-err" />
                    )}
                    {CERTIFICATE_LABELS[k] ?? k}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-600">
                Học phần còn thiếu ({g.hoc_phan_con_thieu.length})
              </p>
              {g.hoc_phan_con_thieu.length === 0 ? (
                <p className="text-sm text-ok">Đã hoàn thành đủ học phần.</p>
              ) : (
                <ul className="max-h-48 space-y-1 overflow-y-auto pr-1 text-sm">
                  {g.hoc_phan_con_thieu.map((m) => (
                    <li key={m.ma_hp} className="flex gap-2">
                      <span className="w-14 shrink-0 text-slate-500">{m.ma_hp}</span>
                      <span className="flex-1">{m.ten_hp}</span>
                      <span className="text-xs text-slate-500">
                        {m.tin_chi} TC{m.bat_buoc ? '' : ' · tự chọn'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>

      <Card
        icon={<BookOpen size={18} />}
        title="Bảng điểm"
        action={<AskButton question="Điểm của em thế nào, môn nào cần cải thiện?" />}
      >
        {!t ? (
          <Unavailable paused={paused('get_transcript')} missing={missing('get_transcript')} />
        ) : t.ket_qua.length === 0 ? (
          <p className="text-sm text-slate-500">Em chưa có kết quả học tập nào.</p>
        ) : (
          <Transcript data={t.ket_qua} />
        )}
      </Card>

      {fee && estimate && (
        <Card icon={<Wallet size={18} />} title={`Học phí tạm tính · ${semesterLabel(fee.hoc_ky)}`}>
          <p className="text-lg font-semibold text-navy">
            {formatVndRange(estimate.so_tien_tu, estimate.so_tien_den)}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {estimate.tin_chi} tín chỉ đã đăng ký ×{' '}
            {formatVndRange(estimate.don_gia_tu, estimate.don_gia_den)}/tín chỉ, theo {estimate.can_cu}
            .
          </p>
          <p className="mt-2 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn">
            Đây là số tham khảo, em chưa cần nộp. Nhà trường sẽ thông báo số tiền chính thức và hạn
            nộp.
          </p>
        </Card>
      )}

      {fee && fee.con_no > 0 && (
        <Card
          icon={<Wallet size={18} />}
          title={`Học phí · ${semesterLabel(fee.hoc_ky)}`}
          action={<AskButton question="Em nộp học phí bằng cách nào?" />}
        >
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Phải nộp</dt>
              <dd className="font-medium">{formatVnd(fee.phai_nop ?? 0)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Đã nộp</dt>
              <dd className="font-medium">{formatVnd(fee.da_nop ?? 0)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Còn nợ</dt>
              <dd className="font-medium text-err">{formatVnd(fee.con_no)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Hạn nộp</dt>
              <dd className="font-medium">{fee.han_nop ? formatDate(fee.han_nop) : '—'}</dd>
            </div>
          </dl>
        </Card>
      )}

      {data.nguon_loi.length > 0 && (
        <p className="text-xs text-slate-400">
          Một số phần chưa tải được do hệ thống quản lý sinh viên không phản hồi.
        </p>
      )}
    </>
  )
}

const COUNTDOWN_STYLE = {
  soon: 'bg-warn-bg text-warn',
  later: 'bg-ok-bg text-ok',
  past: 'bg-slate-100 text-slate-500',
} as const

function ExamItem({ exam: e }: { exam: ExamSchedule['lich_thi'][number] }) {
  const countdown = countdownLabel(daysUntil(e.ngay_thi))
  return (
    <li
      className={`flex items-center gap-3 py-2.5 ${countdown.tone === 'past' ? 'opacity-60' : ''}`}
    >
      <div className="w-14 shrink-0 overflow-hidden rounded-lg border border-line text-center">
        <p className="bg-primary py-0.5 text-[11px] font-medium text-[#fff]">{e.gio}</p>
        <p className="py-1 text-sm font-semibold text-navy">{formatDate(e.ngay_thi).slice(0, 5)}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-navy">{e.ten_hp}</p>
        <p className="text-xs text-slate-500">
          Phòng {e.phong} · {examForm(e.hinh_thuc)}
        </p>
      </div>
      <span
        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${COUNTDOWN_STYLE[countdown.tone]}`}
      >
        {countdown.text}
      </span>
    </li>
  )
}

/** Số học phần theo điểm chữ, dưới biểu đồ điểm (chữ + số, không chỉ dựa vào màu). */
function GradeChips({ rows }: { rows: TranscriptRow[] }) {
  const dist = gradeDistribution(rows)
  if (dist.length === 0) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-slate-500">Số học phần theo điểm chữ:</span>
      {dist.map((d) => (
        <span
          key={d.grade}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${gradeClass(d.grade)}`}
        >
          {d.grade} <span className="font-normal opacity-80">×{d.count}</span>
        </span>
      ))}
    </div>
  )
}

function Transcript({ data }: { data: TranscriptRow[] }) {
  const groups = groupBySemester(data)
  const gpaOf = new Map(semesterGpas(data).map((s) => [s.hoc_ky, s.gpa]))
  const [open, setOpen] = useState<string | null>(groups[0]?.hoc_ky ?? null)
  const printing = usePrinting()
  return (
    <div className="divide-y divide-line">
      {groups.map((grp) => (
        <div key={grp.hoc_ky}>
          <button
            onClick={() => setOpen(open === grp.hoc_ky ? null : grp.hoc_ky)}
            aria-expanded={printing || open === grp.hoc_ky}
            className="flex w-full items-center gap-2 rounded-lg py-2.5 text-left text-sm hover:bg-page"
          >
            <span className="flex-1 font-medium text-navy">{semesterLabel(grp.hoc_ky)}</span>
            {gpaOf.has(grp.hoc_ky) && (
              <span className="rounded-full bg-ok-bg px-2 py-0.5 text-xs font-medium text-ok tabular-nums">
                TB {formatDecimal(gpaOf.get(grp.hoc_ky)!, 2)}
              </span>
            )}
            <span className="text-xs text-slate-500">
              {grp.rows.length} học phần · {grp.tin_chi} TC {open === grp.hoc_ky ? '▲' : '▼'}
            </span>
          </button>
          {(printing || open === grp.hoc_ky) && (
            <table className="mb-2 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 font-medium">Mã HP</th>
                  <th className="py-1 font-medium">Học phần</th>
                  <th className="py-1 text-center font-medium">TC</th>
                  <th className="py-1 text-right font-medium">Điểm</th>
                  <th className="py-1 text-right font-medium">Chữ</th>
                </tr>
              </thead>
              <tbody>
                {grp.rows.map((r) => (
                  <tr key={`${r.ma_hp}-${r.lan_hoc}`} className="border-t border-line/60">
                    <td className="w-16 py-1.5 text-slate-500">{r.ma_hp}</td>
                    <td className="py-1.5">
                      {r.ten_hp}
                      {r.lan_hoc > 1 && (
                        <span className="ml-1 text-xs text-slate-400">(học lại)</span>
                      )}
                    </td>
                    <td className="w-10 text-center text-slate-500">{r.tin_chi}</td>
                    <td className="w-12 text-right">
                      {r.diem_tong_ket == null ? '—' : formatDecimal(r.diem_tong_ket, 1)}
                    </td>
                    <td className="w-14 text-right">
                      <span
                        className={`inline-flex min-w-8 justify-center rounded-full px-2 py-0.5 text-xs font-semibold ${gradeClass(r.diem_chu)}`}
                      >
                        {r.diem_chu ?? '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
    </div>
  )
}

const CLASS_COLORS = [
  'bg-blue-50 border-blue-300 text-blue-900',
  'bg-emerald-50 border-emerald-300 text-emerald-900',
  'bg-amber-50 border-amber-300 text-amber-900',
  'bg-violet-50 border-violet-300 text-violet-900',
  'bg-rose-50 border-rose-300 text-rose-900',
  'bg-cyan-50 border-cyan-300 text-cyan-900',
]

/** Lưới tuần (màn hình từ sm trở lên); điện thoại dùng danh sách bên dưới. */
function WeekTimetable({ classes }: { classes: Schedule['lop'] }) {
  const grid = weekGrid(classes)
  const today = todayLabel()
  const colorOf = new Map(classes.map((c, i) => [c.ma_lop, CLASS_COLORS[i % CLASS_COLORS.length]]))
  return (
    <div
      className="hidden gap-px overflow-hidden rounded-xl border border-line bg-line text-xs sm:grid"
      style={{
        gridTemplateColumns: `2.75rem repeat(${grid.days.length}, minmax(0, 1fr))`,
        gridTemplateRows: `auto repeat(${grid.periods}, 1.75rem)`,
      }}
    >
      <div className="bg-page" />
      {grid.days.map((d) => (
        <div
          key={d}
          className={`py-1.5 text-center font-medium ${
            d === today ? 'bg-primary text-[#fff]' : 'bg-page text-slate-600'
          }`}
        >
          {d}
          {d === today && <span className="ml-1 font-normal opacity-90">· hôm nay</span>}
        </div>
      ))}
      {Array.from({ length: grid.periods }, (_, i) => (
        <div
          key={`p${i}`}
          className="flex items-center justify-center bg-page text-slate-400"
          style={{ gridColumn: 1, gridRow: i + 2 }}
        >
          {i + 1}
        </div>
      ))}
      {Array.from({ length: grid.periods * grid.days.length }, (_, i) => (
        <div
          key={`e${i}`}
          className={grid.days[i % grid.days.length] === today ? 'bg-ok-bg' : 'bg-white'}
          style={{
            gridColumn: (i % grid.days.length) + 2,
            gridRow: Math.floor(i / grid.days.length) + 2,
          }}
        />
      ))}
      {grid.cells.map((c) => (
        <div
          key={c.ma_lop}
          className={`class-cell z-10 m-0.5 overflow-hidden rounded-md border-l-4 px-1.5 py-1 ${colorOf.get(c.ma_lop)}`}
          style={{ gridColumn: c.col + 2, gridRow: `${c.from + 1} / ${c.to + 2}` }}
          title={`${c.ten_hp} · tiết ${c.from}-${c.to} · phòng ${c.phong}`}
        >
          <p className="font-semibold leading-tight">{c.ten_hp}</p>
          <p className="opacity-80">
            {c.ma_lop} · {c.phong}
          </p>
        </div>
      ))}
    </div>
  )
}

/** Điểm trung bình cần đạt kỳ tới để lên / giữ một mức xếp loại (ước tính, chạy trên trình duyệt). */
function GpaGoalCard({
  gpa,
  credits,
  registered,
}: {
  gpa: number
  credits: number
  /** Tín chỉ đã đăng ký kỳ này (thời khóa biểu) */
  registered?: number
}) {
  const nextCredits = defaultNextCredits(registered)
  const current = classify(gpa)
  // Mặc định: mức cao hơn liền kề mức hiện tại (đang Xuất sắc thì giữ Xuất sắc)
  const higher = [...GPA_CLASSES].reverse().find((c) => c.min > gpa) ?? GPA_CLASSES[0]
  const [target, setTarget] = useState<number>(higher.min)
  const [next, setNext] = useState(String(nextCredits))
  const goal = gpaGoal(gpa, credits, target, Number(next))
  const label = GPA_CLASSES.find((c) => c.min === target)?.label ?? ''

  return (
    <Card
      icon={<Target size={18} />}
      title="Mục tiêu điểm học kỳ tới"
      action={
        <AskButton
          question="Xếp loại học lực theo điểm trung bình như thế nào?"
          label="Hỏi quy chế"
        />
      }
    >
      <p className="mb-3 text-sm text-slate-600">
        Hiện tại: điểm trung bình tích lũy <b className="tabular-nums">{formatDecimal(gpa, 2)}</b> (
        {current}) trên {credits} tín chỉ.
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        <span className="text-sm text-slate-500">Muốn đạt:</span>
        {GPA_CLASSES.map((c) => (
          <button
            key={c.label}
            type="button"
            aria-pressed={target === c.min}
            onClick={() => setTarget(c.min)}
            className={`rounded-full border px-3 py-1 text-sm ${
              target === c.min
                ? 'border-primary bg-primary text-white'
                : 'border-line text-slate-600 hover:border-primary'
            }`}
          >
            {c.label} ({formatDecimal(c.min, 2)})
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-slate-500">
          Kỳ tới học
          <input
            type="number"
            min={1}
            max={40}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className="h-9 w-16 rounded-[10px] border border-line px-2 text-right tabular-nums text-slate-800 outline-none focus:border-primary"
          />
          tín chỉ
        </label>
      </div>
      {registered != null && registered !== nextCredits && (
        <p className="-mt-1 mb-3 text-right text-xs text-slate-400 print:hidden">
          Kỳ này em đăng ký {registered} tín chỉ — ít hơn mức học thông thường nên mặc định tính{' '}
          {nextCredits}; sửa lại nếu cần.
        </p>
      )}
      <div aria-live="polite" className="rounded-xl bg-page px-4 py-3 text-sm">
        {!goal ? (
          <span className="text-slate-500">Nhập số tín chỉ kỳ tới (lớn hơn 0).</span>
        ) : goal.kind === 'can_dat' ? (
          <>
            Để lên <b>{label}</b>, học kỳ tới em cần điểm trung bình ít nhất{' '}
            <b className="text-lg tabular-nums text-navy">{formatDecimal(goal.needed, 2)}</b>.
          </>
        ) : goal.kind === 'giu' ? (
          goal.needed === 0 ? (
            <>
              Em đang ở mức <b>{label}</b> trở lên và học kỳ tới không thể làm tụt xuống dưới mức
              này.
            </>
          ) : (
            <>
              Em đã đạt <b>{label}</b>. Để giữ, học kỳ tới cần điểm trung bình ít nhất{' '}
              <b className="text-lg tabular-nums text-navy">{formatDecimal(goal.needed, 2)}</b>.
            </>
          )
        ) : goal.semesters == null ? (
          <>Không thể đạt điểm tích lũy 4,00 khi đã có điểm dưới 4,00.</>
        ) : (
          <>
            Một học kỳ chưa đủ để lên <b>{label}</b> (cần trên 4,00). Nếu mỗi kỳ học {next} tín chỉ
            và đều đạt 4,00, em cần khoảng <b>{goal.semesters} học kỳ</b>.
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Ước tính theo cách tính trung bình có trọng số tín chỉ; chưa tính học lại / cải thiện điểm
        (điểm cũ được thay thế). Xếp loại tốt nghiệp còn có thể bị giảm một mức nếu học lại quá 5%
        số tín chỉ.
      </p>
    </Card>
  )
}
