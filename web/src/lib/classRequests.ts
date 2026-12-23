// Đơn "Câu hỏi gửi cán bộ" xin mở lớp (bổ sung 23/12/2026): nhận ra môn được xin và lớp hiện có, để
// cán bộ mở lớp / thêm chỗ ngay trong đơn. Trả lời đơn chỉ là gửi lời nhắn, KHÔNG tự tạo lớp.
import { EMPTY_FORM, type Course, type Section, type SectionForm } from './sections'

// "mở ... lớp": cùng quy tắc với requested_courses() ở qlsv_api (đơn được tự trả lời khi mở lớp).
// Hai mẫu sau là đơn xin thêm chỗ vào lớp đã đầy ("mở thêm chỗ", "tăng chỉ tiêu", "đã hết chỗ").
const SEAT_REQUEST = [
  /mở\s+(?:\S+\s+){0,2}lớp/i,
  /(?:mở|thêm|tăng|nâng|xin)\s+(?:\S+\s+){0,2}(?:chỗ|slot|suất|chỉ tiêu|sĩ số)/i,
  /(?:hết|đủ|không còn)\s+(?:chỗ|slot|suất|chỉ tiêu)|(?:lớp|đã|bị)\s+đầy/i,
]
const COURSE_TOKEN = /[A-Za-zĐđ]+\d+/g

/** Chữ thường, dấu câu thành khoảng trắng — để so tên môn theo từ trọn vẹn. */
function normalizeName(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

interface RequestLike {
  loai_don: string
  noi_dung: Record<string, unknown>
}

/** Môn được xin mở lớp / thêm chỗ trong đơn; rỗng = không phải đơn loại này gửi Phòng Đào tạo. */
export function requestedCourses(request: RequestLike, known: Course[]): Course[] {
  if (request.loai_don !== 'hoi_dap' || request.noi_dung.phong_ban !== 'dao_tao') return []
  const text = String(request.noi_dung.cau_hoi ?? '').normalize('NFC')
  if (!SEAT_REQUEST.some((re) => re.test(text))) return []
  const codes = new Set((text.match(COURSE_TOKEN) ?? []).map((c) => c.toUpperCase()))
  const byCode = known.filter((c) => codes.has(c.ma_hp.toUpperCase()))
  if (byCode.length > 0) return byCode
  // Đơn chỉ ghi tên môn. Bỏ tên nằm trong tên dài hơn ("Ngoại ngữ 1" trong "Ngoại ngữ 1 nâng cao")
  const plain = ` ${normalizeName(text)} `
  const named = known.filter((c) => plain.includes(` ${normalizeName(c.ten_hp)} `))
  return named.filter(
    (c) =>
      !named.some(
        (o) => o !== c && ` ${normalizeName(o.ten_hp)} `.includes(` ${normalizeName(c.ten_hp)} `),
      ),
  )
}

export interface CourseSeats {
  course: Course
  sections: Section[]
  /** Tổng chỗ còn trống ở mọi lớp của môn; 0 = sinh viên chưa đăng ký được */
  free: number
}

export function courseSeats(course: Course, all: Section[]): CourseSeats {
  const sections = all.filter((s) => s.ma_hp === course.ma_hp)
  return { course, sections, free: sections.reduce((n, s) => n + Math.max(0, s.con_trong), 0) }
}

/** Form mở thêm lớp: mã lớp = số kế tiếp trong học kỳ (trùng mã học kỳ khác thì qlsv báo lỗi). */
export function formForCourse({ course, sections }: CourseSeats): SectionForm {
  const last = Math.max(
    0,
    ...sections.map((s) => Number(/\.(\d+)$/.exec(s.ma_lop)?.[1] ?? 0)),
  )
  return {
    ...EMPTY_FORM,
    ma_hp: course.ma_hp,
    ma_lop: `${course.ma_hp}.${String(last + 1).padStart(2, '0')}`,
  }
}

/** Lời nhắn soạn sẵn sau khi mở lớp, cho đơn không được hệ thống tự trả lời (vd xin "thêm chỗ"). */
export function sectionOpenedReply(s: Section): string {
  return `Phòng Đào tạo đã mở lớp ${s.ma_lop} (${s.ten_hp}, ${s.lich}), sĩ số ${s.si_so_toi_da}. Em đăng ký được ngay qua trợ lý, nhớ đăng ký sớm kẻo hết chỗ.`
}

/**
 * Lớp để "thêm 1 chỗ rồi trả lời" bằng một lần bấm: đơn chỉ xin một môn và môn đó hết chỗ. Ưu tiên
 * lớp được nêu tên trong đơn. null = không rõ nên thêm vào lớp nào, cán bộ tự chọn.
 */
export function sectionToExtend(seats: CourseSeats[], question: unknown): Section | null {
  if (seats.length !== 1 || seats[0].free > 0) return null
  const { sections } = seats[0]
  const text = String(question ?? '').toUpperCase()
  const named = sections.find((s) => text.includes(s.ma_lop.toUpperCase()))
  return named ?? (sections.length === 1 ? sections[0] : null)
}

/** Lời nhắn soạn sẵn sau khi thêm chỗ. */
export function seatsAddedReply(s: Section): string {
  return `Phòng Đào tạo đã tăng sĩ số lớp ${s.ma_lop} (${s.ten_hp}, ${s.lich}) lên ${s.si_so_toi_da}, hiện còn ${s.con_trong} chỗ. Em đăng ký được ngay qua trợ lý, nhớ đăng ký sớm kẻo hết chỗ.`
}

/** Cảnh báo khi cán bộ sắp trả lời mà môn vẫn chưa còn chỗ; null = không cần cảnh báo. */
export function noSeatWarning(seats: CourseSeats[]): string | null {
  const blocked = seats.filter((s) => s.free === 0)
  if (blocked.length === 0) return null
  const names = blocked
    .map((s) => `${s.course.ma_hp} ${s.sections.length ? 'vẫn hết chỗ' : 'vẫn chưa có lớp'}`)
    .join(', ')
  return `${names}. Trả lời đơn chỉ gửi lời nhắn, không tự mở lớp, nên sinh viên chưa đăng ký được.`
}
