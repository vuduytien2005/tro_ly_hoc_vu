export interface ToolChip {
  ten: string
  nhan: string
  trang_thai: 'dang_chay' | 'thanh_cong' | 'loi'
}

// Nhãn dự phòng nếu backend không gửi "nhan" (docs/08: map tên tool -> câu tiếng Việt)
const LABELS: Record<string, string> = {
  search_regulations: 'Đang tra cứu quy chế',
  get_transcript: 'Đang xem bảng điểm của em',
  get_graduation_progress: 'Đang đối chiếu tiến độ tốt nghiệp',
  search_course_sections: 'Đang tìm lớp học phần',
  register_course: 'Đang đăng ký học phần',
}

export function toolLabel(ten: string, nhan?: string): string {
  return nhan || LABELS[ten] || `Đang dùng công cụ ${ten}`
}
