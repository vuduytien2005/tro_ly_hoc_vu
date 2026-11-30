// Cảnh báo khi thêm sinh viên vào khóa cũ (bổ sung 30/11/2026).
// Sinh viên mới thêm chưa có điểm. Nếu gán khóa đã nhập học từ năm trước (vd K23), hệ thống coi em
// đang ở học kỳ thứ 7–8: mọi môn có tiên quyết bị chặn khi đăng ký và "Môn thiếu lớp" tính cả các
// môn năm nhất. Lỗi thật gặp khi demo: sinh viên HTTT K23 mới tạo đăng ký môn thì "không có môn".

/** "K23" -> 2023. Mã khóa không theo dạng K + 2 chữ số -> null (không cảnh báo). */
export function cohortStartYear(maKhoa: string): number | null {
  const m = /^K(\d{2})$/i.exec(maKhoa.trim())
  return m ? 2000 + Number(m[1]) : null
}

/** Năm học hiện tại (học kỳ 1 bắt đầu khoảng tháng 8): 30/11/2026 -> 2026, 15/03/2027 -> 2026. */
export function academicYear(now: Date = new Date()): number {
  const [y, m] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number)
  return m >= 8 ? y : y - 1
}

/** Câu cảnh báo cho form thêm sinh viên, hoặc null nếu là khóa đang học năm nhất. */
export function oldCohortWarning(maKhoa: string, now: Date = new Date()): string | null {
  const start = cohortStartYear(maKhoa)
  if (start === null) return null
  const years = academicYear(now) - start
  if (years < 1) return null
  const semester = years * 2 + 1
  return (
    `Khóa ${maKhoa.toUpperCase()} nhập học năm ${start}: hệ thống coi sinh viên đang ở khoảng ` +
    `học kỳ thứ ${semester} nhưng chưa có điểm môn nào, nên các môn có tiên quyết sẽ bị chặn khi ` +
    'đăng ký. Nếu là tân sinh viên, hãy chọn khóa mới nhất của ngành.'
  )
}
