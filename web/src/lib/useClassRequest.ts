import { useQuery } from '@tanstack/react-query'
import type { StaffRequest } from './adminTypes'
import { api } from './api'
import { courseSeats, requestedCourses } from './classRequests'
import type { Course, SectionList } from './sections'

/** Môn được xin trong đơn + số chỗ hiện có. Chỉ gọi API khi đơn là câu hỏi gửi Phòng Đào tạo. */
export function useClassRequest(request: StaffRequest) {
  const enabled = request.loai_don === 'hoi_dap' && request.noi_dung.phong_ban === 'dao_tao'
  const courses = useQuery({
    queryKey: ['admin', 'sections', 'courses'],
    queryFn: () => api<Course[]>('/api/admin/sections/courses'),
    staleTime: Infinity,
    enabled,
  })
  const wanted = requestedCourses(request, courses.data ?? [])
  const list = useQuery({
    queryKey: ['admin', 'sections', 'list', ''],
    queryFn: () => api<SectionList>('/api/admin/sections'),
    enabled: wanted.length > 0,
    staleTime: 0, // sinh viên có thể vừa đăng ký hết chỗ
  })
  const semester = list.data?.hoc_ky ?? null
  const seats = semester ? wanted.map((c) => courseSeats(c, list.data?.lop ?? [])) : []
  return { wanted, semester, seats, loaded: list.isSuccess, failed: list.isError }
}
