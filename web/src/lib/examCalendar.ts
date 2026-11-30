// "Học tập của em": tải lịch thi thành tệp iCalendar (.ics, RFC 5545) để nhập vào Google Calendar /
// Outlook / lịch điện thoại. Tạo trên trình duyệt từ dữ liệu đã tải, không cần API mới.
import type { ExamSchedule } from './overview'

type Exam = ExamSchedule['lich_thi'][number]

export const EXAM_FORMS: Record<string, string> = {
  tu_luan: 'Tự luận',
  trac_nghiem: 'Trắc nghiệm',
  van_dap: 'Vấn đáp',
  do_an: 'Đồ án',
}

export function examForm(code: string): string {
  return EXAM_FORMS[code] ?? code
}

/** CSDL chỉ lưu giờ bắt đầu -> đặt mặc định 90 phút (ghi rõ trong mô tả sự kiện). */
export const EXAM_MINUTES = 90

function icsTime(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
}

/** Thoát ký tự theo RFC 5545 §3.3.11. */
function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/** Dòng dài hơn 75 byte phải gập (dòng sau bắt đầu bằng một dấu cách), không cắt giữa ký tự UTF-8. */
function fold(line: string): string[] {
  const encoder = new TextEncoder()
  const out: string[] = []
  let current = ''
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74
    if (encoder.encode(current + ch).length > limit) {
      out.push(current)
      current = ch
    } else {
      current += ch
    }
  }
  out.push(current)
  return out.map((l, i) => (i === 0 ? l : ` ${l}`))
}

export function examsToIcs(exams: Exam[], semester: string, now: Date = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tro ly hoc vu//Lich thi//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`Lịch thi ${semester}`)}`,
  ]
  for (const e of exams) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.ngay_thi) || !/^\d{1,2}:\d{2}/.test(e.gio)) continue
    const [h, m] = e.gio.split(':')
    const start = new Date(`${e.ngay_thi}T${h.padStart(2, '0')}:${m.slice(0, 2)}:00+07:00`)
    if (Number.isNaN(start.getTime())) continue
    const end = new Date(start.getTime() + EXAM_MINUTES * 60_000)
    const description =
      `Lớp ${e.ma_lop} · ${examForm(e.hinh_thuc)}. Giờ kết thúc là ước tính (${EXAM_MINUTES} phút) — ` +
      'xem lại thông báo chính thức của phòng Đào tạo.'
    lines.push(
      'BEGIN:VEVENT',
      `UID:thi-${e.ma_lop}-${e.ngay_thi}-${h.padStart(2, '0')}${m.slice(0, 2)}@tro-ly-hoc-vu`,
      `DTSTAMP:${icsTime(now)}`,
      `DTSTART:${icsTime(start)}`,
      `DTEND:${icsTime(end)}`,
      `SUMMARY:${escapeText(`Thi: ${e.ten_hp}`)}`,
      `LOCATION:${escapeText(`Phòng ${e.phong}`)}`,
      `DESCRIPTION:${escapeText(description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(`Ngày mai thi ${e.ten_hp}`)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.flatMap(fold).join('\r\n') + '\r\n'
}

export function examFileName(semester: string): string {
  return `lich-thi_${semester}.ics`
}

export function downloadExamCalendar(exams: Exam[], semester: string): void {
  const blob = new Blob([examsToIcs(exams, semester)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = examFileName(semester)
  a.click()
  URL.revokeObjectURL(url)
}
