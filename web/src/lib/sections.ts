// Trang quản trị "Lớp học phần" (AD-12): kiểu dữ liệu + hàm thuần cho form mở / sửa lớp.
// Ràng buộc thật (trùng mã, trùng phòng, sĩ số < số đăng ký...) do qlsv_api kiểm tra; ở đây chỉ
// chặn sớm lỗi nhập hiển nhiên để nút "Lưu" không bấm được.

export interface Semester {
  ma_hoc_ky: string
  ten: string
  ngay_bat_dau: string
  ngay_ket_thuc: string
  dang_ky_tu: string | null
  dang_ky_den: string | null
  tin_chi_toi_da: number
}

export interface Section {
  ma_lop: string
  ma_hp: string
  ten_hp: string
  tin_chi: number
  hoc_ky: string
  giang_vien: string
  thu: number
  tiet_bat_dau: number
  tiet_ket_thuc: number
  phong: string
  lich: string
  si_so_toi_da: number
  da_dang_ky: number
  con_trong: number
}

export interface SectionList {
  hoc_ky: Semester | null
  tong: number
  lop: Section[]
}

export interface MissingCourse {
  ma_hp: string
  ten_hp: string
  tin_chi: number
  hoc_ky_goi_y: number
  bat_buoc: boolean
  so_sv_can: number
  sinh_vien_mau: string[]
  /** Học phần đang bị chặn vì chưa đạt môn này (mở lớp = gỡ chặn dây chuyền) */
  la_tien_quyet_cua: string[]
  /** Đề nghị mở lớp sinh viên đã gửi Phòng Đào tạo, còn chờ (mã đơn, tối đa 5) */
  so_de_nghi: number
  de_nghi: string[]
  goi_y_ma_lop: string
}

export interface MissingList {
  hoc_ky: Semester | null
  tong: number
  hoc_phan: MissingCourse[]
}

export interface Course {
  ma_hp: string
  ten_hp: string
  tin_chi: number
}

/** Giá trị form (chuỗi, như ô nhập). Số được đổi khi gửi. */
export interface SectionForm {
  ma_lop: string
  ma_hp: string
  giang_vien: string
  si_so_toi_da: string
  thu: string
  tiet_bat_dau: string
  tiet_ket_thuc: string
  phong: string
}

export const DAYS: [number, string][] = [
  [2, 'Thứ 2'],
  [3, 'Thứ 3'],
  [4, 'Thứ 4'],
  [5, 'Thứ 5'],
  [6, 'Thứ 6'],
  [7, 'Thứ 7'],
  [8, 'Chủ nhật'],
]

export const MAX_PERIOD = 15

export const EMPTY_FORM: SectionForm = {
  ma_lop: '',
  ma_hp: '',
  giang_vien: '',
  si_so_toi_da: '50',
  thu: '2',
  tiet_bat_dau: '1',
  tiet_ket_thuc: '3',
  phong: '',
}

/** Form mở lớp điền sẵn từ một dòng "Môn thiếu lớp". */
export function formFromMissing(m: MissingCourse): SectionForm {
  return { ...EMPTY_FORM, ma_lop: m.goi_y_ma_lop, ma_hp: m.ma_hp }
}

export function formFromSection(s: Section): SectionForm {
  return {
    ma_lop: s.ma_lop,
    ma_hp: s.ma_hp,
    giang_vien: s.giang_vien,
    si_so_toi_da: String(s.si_so_toi_da),
    thu: String(s.thu),
    tiet_bat_dau: String(s.tiet_bat_dau),
    tiet_ket_thuc: String(s.tiet_ket_thuc),
    phong: s.phong,
  }
}

const isInt = (v: string) => /^\d+$/.test(v.trim())

/**
 * Lỗi nhập đầu tiên (tiếng Việt) hoặc null nếu hợp lệ. `registered` = số SV đang đăng ký lớp
 * (khi sửa): không hạ sĩ số dưới con số này.
 */
export function sectionFormProblem(f: SectionForm, registered = 0): string | null {
  if (!f.ma_lop.trim() || /\s/.test(f.ma_lop.trim())) return 'Nhập mã lớp (không có khoảng trắng).'
  if (!f.ma_hp.trim()) return 'Chọn học phần.'
  if (f.giang_vien.trim().length < 2) return 'Nhập tên giảng viên.'
  if (!f.phong.trim()) return 'Nhập phòng học.'
  if (!isInt(f.si_so_toi_da) || +f.si_so_toi_da < 1 || +f.si_so_toi_da > 500)
    return 'Sĩ số tối đa từ 1 đến 500.'
  if (+f.si_so_toi_da < registered)
    return `Lớp đang có ${registered} sinh viên đăng ký, sĩ số không được nhỏ hơn.`
  const bd = +f.tiet_bat_dau
  const kt = +f.tiet_ket_thuc
  if (!isInt(f.tiet_bat_dau) || !isInt(f.tiet_ket_thuc) || bd < 1 || kt > MAX_PERIOD)
    return `Tiết học từ 1 đến ${MAX_PERIOD}.`
  if (bd > kt) return 'Tiết bắt đầu phải nhỏ hơn hoặc bằng tiết kết thúc.'
  return null
}

/** Thân POST /api/admin/sections. */
export function createBody(f: SectionForm, maHocKy: string) {
  return {
    ma_lop: f.ma_lop.trim().toUpperCase(),
    ma_hp: f.ma_hp.trim(),
    ma_hoc_ky: maHocKy,
    giang_vien: f.giang_vien.trim(),
    si_so_toi_da: +f.si_so_toi_da,
    thu: +f.thu,
    tiet_bat_dau: +f.tiet_bat_dau,
    tiet_ket_thuc: +f.tiet_ket_thuc,
    phong: f.phong.trim().toUpperCase(),
  }
}

const NUMERIC: (keyof SectionForm)[] = ['si_so_toi_da', 'thu', 'tiet_bat_dau', 'tiet_ket_thuc']
const EDITABLE: (keyof SectionForm)[] = ['giang_vien', 'phong', ...NUMERIC]

/** Thân PATCH: chỉ trường đã đổi (mã lớp / học phần không sửa được). */
export function patchBody(
  initial: SectionForm,
  current: SectionForm,
): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const key of EDITABLE) {
    const value = current[key].trim()
    if (value === initial[key].trim()) continue
    out[key] = NUMERIC.includes(key) ? +value : key === 'phong' ? value.toUpperCase() : value
  }
  return out
}

/** Lớp đã có đăng ký mà form đổi thứ / tiết -> qlsv sẽ từ chối; báo trước trên form. */
export function scheduleLocked(
  initial: SectionForm,
  current: SectionForm,
  registered: number,
): boolean {
  return (
    registered > 0 &&
    (['thu', 'tiet_bat_dau', 'tiet_ket_thuc'] as const).some(
      (k) => initial[k].trim() !== current[k].trim(),
    )
  )
}

/** Mức đầy của lớp để tô màu sĩ số: đầy / gần đầy (>= 90%) / còn chỗ. */
export function occupancy(
  s: Pick<Section, 'da_dang_ky' | 'si_so_toi_da'>,
): 'day' | 'gan_day' | 'con' {
  if (s.da_dang_ky >= s.si_so_toi_da) return 'day'
  return s.da_dang_ky >= s.si_so_toi_da * 0.9 ? 'gan_day' : 'con'
}

/** Số liệu các lớp cho ô số liệu và nút lọc theo mức đầy (nâng cấp 23/12/2026). */
export function sectionStats(list: Pick<Section, 'da_dang_ky' | 'si_so_toi_da'>[]) {
  const by = { day: 0, gan_day: 0, con: 0 }
  for (const s of list) by[occupancy(s)]++
  return {
    total: list.length,
    registered: list.reduce((sum, s) => sum + s.da_dang_ky, 0),
    seats: list.reduce((sum, s) => sum + s.si_so_toi_da, 0),
    by,
  }
}

// ----- Danh sách sinh viên của lớp / gợi ý lịch trống (bổ sung 30/11/2026) ----
export interface SectionStudent {
  ma_sv: string
  ho_ten: string
  lop: string
  khoa: string
  thoi_gian_dang_ky: string
}

export interface SectionRoster {
  lop: Section
  sinh_vien: SectionStudent[]
}

export interface SlotSuggestion {
  thu: number
  tiet_bat_dau: number
  tiet_ket_thuc: number
  phong: string
  lich: string
  so_sv_trung_lich: number
  so_sv_co_the_trung: number
}

export interface SlotSuggestions {
  ma_hp: string
  ma_hoc_ky: string
  so_tiet: number
  so_sv_can: number
  goi_y: SlotSuggestion[]
}

/** Điền thứ / tiết / phòng của một gợi ý vào form, giữ nguyên các trường khác. */
export function applySlot(form: SectionForm, g: SlotSuggestion): SectionForm {
  return {
    ...form,
    thu: String(g.thu),
    tiet_bat_dau: String(g.tiet_bat_dau),
    tiet_ket_thuc: String(g.tiet_ket_thuc),
    phong: g.phong,
  }
}

/** Mô tả ngắn mức trùng lịch của một gợi ý với sinh viên cần môn. */
export function slotNote(g: SlotSuggestion, studentsInNeed: number): string {
  if (studentsInNeed === 0) return 'Phòng trống (chưa có sinh viên nào đang cần môn này)'
  if (g.so_sv_trung_lich > 0)
    return `${g.so_sv_trung_lich} sinh viên cần môn đã có lớp khác giờ này`
  if (g.so_sv_co_the_trung > 0)
    return `Có thể trùng với ${g.so_sv_co_the_trung} sinh viên (môn khác chỉ có một lớp giờ này)`
  return `Không trùng lịch ${studentsInNeed} sinh viên cần môn`
}

/** Form đang dùng đúng một gợi ý? (để tô gợi ý đã chọn) */
export function usesSlot(form: SectionForm, g: SlotSuggestion): boolean {
  return (
    form.thu === String(g.thu) &&
    form.tiet_bat_dau === String(g.tiet_bat_dau) &&
    form.tiet_ket_thuc === String(g.tiet_ket_thuc) &&
    form.phong.trim().toUpperCase() === g.phong
  )
}
