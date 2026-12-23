// Trang "Học tập của em": kiểu dữ liệu của /api/my/overview và các hàm thuần để hiển thị.
// Mỗi mục có thể null khi công cụ tương ứng đang tắt hoặc lỗi (xem tam_dung, nguon_loi).
import { api } from './api'
import { formatDecimal } from './format'

export interface Profile {
  ho_ten: string
  lop: string
  nganh: string
  khoa: string
  trang_thai: string
}

export interface TranscriptRow {
  ma_hp: string
  ten_hp: string
  tin_chi: number
  hoc_ky: string
  diem_tong_ket: number | null
  diem_chu: string | null
  lan_hoc: number
}

export interface Transcript {
  ket_qua: TranscriptRow[]
  gpa_tich_luy: number
  tin_chi_tich_luy: number
  canh_bao_hoc_vu: boolean
}

export interface Graduation {
  tong_tin_chi_yeu_cau: number
  tin_chi_tich_luy: number
  gpa: number
  gpa_toi_thieu: number
  hoc_phan_con_thieu: {
    ma_hp: string
    ten_hp: string
    tin_chi: number
    bat_buoc: boolean
  }[]
  chung_chi: Record<string, boolean>
  du_dieu_kien: boolean
}

export interface Schedule {
  hoc_ky: string
  lop: {
    ma_lop: string
    ten_hp: string
    tin_chi: number
    thu: string
    tiet: string
    phong: string
    giang_vien: string
    /** "tự đăng ký" | "nhà trường xếp" (nâng cấp 16, 02/12/2026) */
    nguon?: string
    /** Lớp nhà trường xếp mà em chưa xác nhận kết quả đăng ký */
    cho_xac_nhan?: boolean
  }[]
  tong_tin_chi: number
  so_lop_cho_xac_nhan?: number
  /** Hạn xác nhận (hết hạn đăng ký của học kỳ), YYYY-MM-DD; chỉ có khi còn lớp chờ xác nhận */
  han_xac_nhan?: string | null
}

export interface PendingConfirmation {
  hoc_ky: string
  ma_lop: string[]
  tin_chi: number
  han: string | null
}

/**
 * Lớp nhà trường xếp chưa xác nhận (luồng cổng sinh viên HUNRE): ưu tiên học kỳ tới (kỳ đang mở
 * đăng ký), không có thì xét học kỳ đang xem. null = không có lớp nào chờ.
 */
export function pendingConfirmation(o: Overview): PendingConfirmation | null {
  for (const s of [o.thoi_khoa_bieu_ky_toi, o.thoi_khoa_bieu]) {
    const lop = (s?.lop ?? []).filter((c) => c.cho_xac_nhan)
    if (s && lop.length > 0)
      return {
        hoc_ky: s.hoc_ky,
        ma_lop: lop.map((c) => c.ma_lop),
        tin_chi: lop.reduce((sum, c) => sum + c.tin_chi, 0),
        han: s.han_xac_nhan ?? null,
      }
  }
  return null
}

export interface ExamSchedule {
  hoc_ky: string
  lich_thi: {
    ma_lop: string
    ten_hp: string
    ngay_thi: string
    gio: string
    phong: string
    hinh_thuc: string
  }[]
}

export interface Tuition {
  hoc_ky: string
  /** Không có khi trang_thai = 'tam_tinh' */
  phai_nop?: number
  da_nop?: number
  con_no: number
  han_nop: string | null
  trang_thai: string
  /** Học kỳ chưa có thông báo thu: ước tính theo tín chỉ đã đăng ký (bổ sung 23/12/2026) */
  tam_tinh?: TuitionEstimate | null
}

export interface TuitionEstimate {
  tin_chi: number
  don_gia_tu: number
  don_gia_den: number
  so_tien_tu: number
  so_tien_den: number
  can_cu: string
}

export interface Overview {
  ho_so: Profile | null
  bang_diem: Transcript | null
  tot_nghiep: Graduation | null
  thoi_khoa_bieu: Schedule | null
  /** TKB học kỳ sau (kỳ đang mở đăng ký), chỉ có khi xem kỳ hiện tại (bổ sung 30/11/2026) */
  thoi_khoa_bieu_ky_toi?: Schedule | null
  /** Học phí học kỳ sau, thường là tạm tính (bổ sung 23/12/2026) */
  hoc_phi_ky_toi?: Tuition | null
  lich_thi: ExamSchedule | null
  hoc_phi: Tuition | null
  nguon_loi: string[]
  tam_dung: string[]
  /** Tool báo không có dữ liệu (vd học kỳ chưa có học phí) — không phải lỗi. */
  khong_co_du_lieu?: string[]
}

export interface Alert {
  muc_do: 'khan' | 'chu_y' | 'tot'
  tieu_de: string
  chi_tiet: string
  /** Câu hỏi điền sẵn vào khung chat khi bấm "Hỏi trợ lý". */
  cau_hoi: string
}

export const CERTIFICATE_LABELS: Record<string, string> = {
  ngoai_ngu: 'Chứng chỉ ngoại ngữ',
  gdtc: 'Giáo dục thể chất',
  gdqp: 'Giáo dục quốc phòng - an ninh',
}

export const STUDENT_STATUS: Record<string, string> = {
  dang_hoc: 'Đang học',
  bao_luu: 'Đang bảo lưu',
  thoi_hoc: 'Thôi học',
  tot_nghiep: 'Đã tốt nghiệp',
}

export const TUITION_STATUS: Record<string, string> = {
  da_nop: 'Đã nộp đủ',
  nop_mot_phan: 'Nộp một phần',
  chua_nop: 'Chưa nộp',
}

const VND = new Intl.NumberFormat('vi-VN')

export function formatVnd(amount: number): string {
  return `${VND.format(amount)} đ`
}

/** 1520400, 1644300 -> "1.520.400–1.644.300 đ"; hai đầu bằng nhau thì một số. */
export function formatVndRange(from: number, to: number): string {
  return from === to ? formatVnd(from) : `${VND.format(from)}–${formatVnd(to)}`
}

/** "2025-2026-HK1" -> "HK1 năm học 2025-2026". */
export function semesterLabel(code: string): string {
  const m = /^(\d{4}-\d{4})-(HK\d)$/.exec(code)
  return m ? `${m[2]} năm học ${m[1]}` : code
}

export interface SemesterGroup {
  hoc_ky: string
  rows: TranscriptRow[]
  tin_chi: number
}

/** Nhóm bảng điểm theo học kỳ, học kỳ mới nhất lên đầu (mã học kỳ sắp xếp được theo chuỗi). */
export function groupBySemester(rows: TranscriptRow[]): SemesterGroup[] {
  const map = new Map<string, TranscriptRow[]>()
  for (const r of rows) map.set(r.hoc_ky, [...(map.get(r.hoc_ky) ?? []), r])
  return [...map.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([hoc_ky, list]) => ({
      hoc_ky,
      rows: list,
      tin_chi: list.reduce((sum, r) => sum + r.tin_chi, 0),
    }))
}

export function creditPercent(done: number, required: number): number {
  if (required <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((done / required) * 100)))
}

/** Những điều sinh viên cần biết ngay, khẩn trước. */
export function buildAlerts(o: Overview): Alert[] {
  const alerts: Alert[] = []
  const pending = pendingConfirmation(o)
  if (pending) {
    const due = pending.han ? `, hạn xác nhận ${pending.han.split('-').reverse().join('/')}` : ''
    alerts.push({
      muc_do: 'chu_y',
      tieu_de: `Em có ${pending.ma_lop.length} lớp nhà trường xếp chưa xác nhận`,
      chi_tiet: `${semesterLabel(pending.hoc_ky)}: ${pending.ma_lop.join(', ')} (${pending.tin_chi} tín chỉ${due}). Nhờ trợ lý xác nhận kết quả đăng ký giúp em.`,
      cau_hoi: `Xác nhận kết quả đăng ký các lớp nhà trường xếp cho em ${semesterLabel(pending.hoc_ky)} giúp em.`,
    })
  }
  if (o.bang_diem?.canh_bao_hoc_vu) {
    alerts.push({
      muc_do: 'khan',
      tieu_de: 'Em đang thuộc diện cảnh báo học vụ',
      chi_tiet: `GPA tích lũy ${formatDecimal(o.bang_diem.gpa_tich_luy, 2)}. Em nên đăng ký học lại các học phần bị F và giảm số tín chỉ đăng ký.`,
      cau_hoi: 'Em bị cảnh báo học vụ thì cần làm gì và được đăng ký tối đa bao nhiêu tín chỉ?',
    })
  }
  if (o.hoc_phi && o.hoc_phi.con_no > 0) {
    const due = o.hoc_phi.han_nop
      ? `, hạn nộp ${o.hoc_phi.han_nop.split('-').reverse().join('/')}`
      : ''
    alerts.push({
      muc_do: 'khan',
      tieu_de: 'Em còn nợ học phí',
      chi_tiet: `Còn nợ ${formatVnd(o.hoc_phi.con_no)} (${semesterLabel(o.hoc_phi.hoc_ky)}${due}).`,
      cau_hoi: 'Em còn nợ học phí bao nhiêu và nộp muộn thì bị xử lý thế nào?',
    })
  }
  const g = o.tot_nghiep
  if (g?.du_dieu_kien) {
    alerts.push({
      muc_do: 'tot',
      tieu_de: 'Em đã đủ điều kiện tốt nghiệp',
      chi_tiet: 'Em có thể theo dõi đợt xét tốt nghiệp gần nhất và chuẩn bị hồ sơ.',
      cau_hoi: 'Em đủ điều kiện tốt nghiệp rồi, thủ tục xét tốt nghiệp gồm những gì?',
    })
  } else if (g) {
    const missing = Object.entries(g.chung_chi)
      .filter(([, ok]) => !ok)
      .map(([k]) => (CERTIFICATE_LABELS[k] ?? k).toLowerCase())
    if (missing.length > 0) {
      alerts.push({
        muc_do: 'chu_y',
        tieu_de: 'Em còn thiếu chứng chỉ để tốt nghiệp',
        chi_tiet: `Chưa có: ${missing.join(', ')}.`,
        cau_hoi: 'Em còn thiếu chứng chỉ gì để tốt nghiệp và nộp ở đâu?',
      })
    }
  }
  return alerts
}

/** Truy vấn dùng chung (trang Học tập + gợi ý ở chat): mỗi lần tải gọi 6 tool -> giữ cache 5 phút. */
export const OVERVIEW_QUERY = overviewQuery()

/** Dữ liệu sinh viên có thể đổi sau khi xác nhận một hành động trong chat (khớp theo tiền tố). */
export const ACTION_AFFECTED_KEYS = [
  ['my-overview'],
  ['my-requests'],
  ['my-request'],
  ['reminders'],
]

/** Có học kỳ -> TKB, lịch thi, học phí của kỳ đó (bảng điểm / tốt nghiệp vẫn toàn khóa). */
export function overviewQuery(semester?: string) {
  return {
    queryKey: semester ? ['my-overview', semester] : ['my-overview'],
    queryFn: () =>
      api<Overview>(
        semester
          ? `/api/my/overview?ma_hoc_ky=${encodeURIComponent(semester)}`
          : '/api/my/overview',
      ),
    staleTime: 5 * 60_000,
  }
}

/** Học kỳ kế tiếp (HK1 -> HK2 cùng năm học; HK2 -> HK1 năm học sau). Mã lạ -> null. */
export function nextSemester(code: string): string | null {
  const m = /^(\d{4})-(\d{4})-HK([12])$/.exec(code)
  if (!m) return null
  const [from, to] = [Number(m[1]), Number(m[2])]
  return m[3] === '1' ? `${from}-${to}-HK2` : `${from + 1}-${to + 1}-HK1`
}

/** Các học kỳ cho ô chọn: kỳ sau, kỳ hiện tại, các kỳ trong bảng điểm — mới nhất trước. */
export function semesterOptions(current: string | undefined, rows: TranscriptRow[]): string[] {
  const codes = new Set(rows.map((r) => r.hoc_ky))
  if (current) {
    codes.add(current)
    const next = nextSemester(current)
    if (next) codes.add(next)
  }
  return [...codes].sort((a, b) => b.localeCompare(a))
}

export interface GridCell {
  ma_lop: string
  ten_hp: string
  phong: string
  /** Cột 0 = Thứ 2 ... 5 = Thứ 7, 6 = Chủ nhật. */
  col: number
  from: number
  to: number
}

export interface WeekGrid {
  days: string[]
  periods: number
  cells: GridCell[]
}

const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
const MIN_PERIODS = 10

/** Thời khóa biểu dạng lưới tuần. Nhãn thứ / tiết không đọc được -> bỏ qua lớp đó. */
export function weekGrid(classes: Schedule['lop']): WeekGrid {
  const cells: GridCell[] = []
  for (const c of classes) {
    const col = c.thu === 'Chủ nhật' ? 6 : WEEKDAYS.indexOf(c.thu)
    const m = /^(\d+)-(\d+)$/.exec(c.tiet)
    if (col < 0 || !m) continue
    const from = Number(m[1])
    const to = Number(m[2])
    if (from < 1 || to < from) continue
    cells.push({ ma_lop: c.ma_lop, ten_hp: c.ten_hp, phong: c.phong, col, from, to })
  }
  const hasSunday = cells.some((c) => c.col === 6)
  return {
    days: hasSunday ? [...WEEKDAYS, 'Chủ nhật'] : WEEKDAYS,
    periods: Math.max(MIN_PERIODS, ...cells.map((c) => c.to)),
    cells,
  }
}
