/**
 * Danh mục trang quản trị (22/12/2026): một nơi cho đường dẫn, tên menu, biểu tượng và một dòng mô
 * tả — dùng chung cho thanh bên (AdminLayout) và đầu trang (PageHeader).
 */
import {
  BarChart3,
  CalendarDays,
  FileCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  ScrollText,
  Search,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export interface AdminPage {
  to: string
  label: string
  icon: LucideIcon
  description: string
}

export const ADMIN_PAGES: AdminPage[] = [
  {
    to: '/admin/tong-quan',
    label: 'Tổng quan',
    icon: LayoutDashboard,
    description: 'Việc cần xử lý hôm nay và tình trạng các thành phần của hệ thống.',
  },
  {
    to: '/admin/tai-lieu',
    label: 'Tài liệu',
    icon: FileText,
    description: 'Văn bản quy chế trợ lý dùng để trả lời: tải lên, lập chỉ mục, xem các đoạn.',
  },
  {
    to: '/admin/thu-truy-xuat',
    label: 'Thử truy xuất',
    icon: Search,
    description: 'Gõ thử một câu hỏi để xem RAG tìm được những đoạn nào, điểm bao nhiêu.',
  },
  {
    to: '/admin/mcp',
    label: 'MCP & quyền',
    icon: Wrench,
    description: 'Các MCP server, công cụ nào được bật, công cụ nào phải chờ sinh viên xác nhận.',
  },
  {
    to: '/admin/nhat-ky',
    label: 'Nhật ký',
    icon: ScrollText,
    description: 'Mọi lần trợ lý gọi công cụ: thành công, lỗi, bị từ chối hay chờ xác nhận.',
  },
  {
    to: '/admin/thong-ke',
    label: 'Thống kê',
    icon: BarChart3,
    description: 'Mức độ sử dụng, chất lượng câu trả lời và các chỉ số an toàn theo khoảng ngày.',
  },
  {
    to: '/admin/tai-khoan',
    label: 'Tài khoản',
    icon: Users,
    description: 'Tài khoản đăng nhập trợ lý: cấp mới, khóa, đặt lại mật khẩu.',
  },
  {
    to: '/admin/sinh-vien',
    label: 'Sinh viên (QLSV)',
    icon: GraduationCap,
    description: 'Hồ sơ sinh viên trong hệ thống quản lý sinh viên giả lập.',
  },
  {
    to: '/admin/lop-hoc-phan',
    label: 'Lớp học phần',
    icon: CalendarDays,
    description: 'Mở lớp, sửa lịch, xem sĩ số và các môn sinh viên cần nhưng chưa có lớp.',
  },
  {
    to: '/admin/don-tu',
    label: 'Đơn từ',
    icon: FileCheck,
    description: 'Đơn sinh viên (hoặc trợ lý thay mặt) đã nộp: nhận, duyệt, trả lời.',
  },
  {
    to: '/admin/tri-thuc',
    label: 'Tri thức',
    icon: Lightbulb,
    description: 'Lỗ hổng tri thức của trợ lý và kho hỏi đáp cán bộ dùng để bù vào.',
  },
]

/** Trang quản trị ứng với đường dẫn (kể cả đường dẫn con, vd /admin/don-tu/5). */
export function adminPageFor(pathname: string): AdminPage | undefined {
  return ADMIN_PAGES.find((p) => pathname === p.to || pathname.startsWith(`${p.to}/`))
}
