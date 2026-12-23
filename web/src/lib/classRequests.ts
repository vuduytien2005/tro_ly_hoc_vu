// Đơn "Câu hỏi gửi cán bộ" xin mở lớp (bổ sung 23/12/2026): nhận ra môn được xin và lớp hiện có, để
// cán bộ mở lớp / thêm chỗ ngay trong đơn. Trả lời đơn chỉ là gửi lời nhắn, KHÔNG tự tạo lớp.
import { EMPTY_FORM, type Course, type Section, type SectionForm } from './sections'

// Cùng quy tắc với requested_courses() ở qlsv_api/services/section_admin_service.py
const OPEN_CLASS = /mở\s+(?:\S+\s+){0,2}lớp/i
const COURSE_TOKEN = /[A-Za-zĐđ]+\d+/g

interface RequestLike {
  loai_don: string
  noi_dung: Record<string, unknown>
}

/** Môn được xin mở lớp trong đơn; rỗng = không phải đơn xin mở lớp gửi Phòng Đào tạo. */
export function requestedCourses(request: RequestLike, known: Course[]): Course[] {
  if (request.loai_don !== 'hoi_dap' || request.noi_dung.phong_ban !== 'dao_tao') return []
  const text = String(request.noi_dung.cau_hoi ?? '').normalize('NFC')
  if (!OPEN_CLASS.test(text)) return []
  const codes = new Set((text.match(COURSE_TOKEN) ?? []).map((c) => c.toUpperCase()))
  return known.filter((c) => codes.has(c.ma_hp.toUpperCase()))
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

/** Lời nhắn soạn sẵn sau khi thêm chỗ (mở lớp mới thì hệ thống tự trả lời đơn). */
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
