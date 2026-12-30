import { CalendarPlus, UserPlus } from 'lucide-react'
import { formForCourse, type CourseSeats } from '../../lib/classRequests'
import type { useClassRequest } from '../../lib/useClassRequest'
import type { SectionEditing } from './SectionDrawer'
import { secondaryButton } from './ui'

export function ClassRequestPanel({
  info,
  onEdit,
}: {
  info: ReturnType<typeof useClassRequest>
  onEdit: (editing: SectionEditing) => void
}) {
  if (info.wanted.length === 0) return null
  return (
    <section
      aria-label="Lớp của môn được đề nghị"
      className="mb-4 space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"
    >
      <p className="text-slate-600">
        Đơn này xin mở lớp hoặc thêm chỗ. <strong>Chỉ trả lời đơn thì lớp chưa thay đổi</strong>: em
        sinh viên đăng ký được sau khi bạn mở lớp hoặc thêm chỗ ở đây.
      </p>
      {info.failed && <p className="text-err">Không tải được danh sách lớp, thử mở lại đơn.</p>}
      {info.loaded && !info.semester && (
        <p className="text-warn">Hiện không có học kỳ nào đang mở đăng ký học phần.</p>
      )}
      {info.seats.map((c) => (
        <CourseRow key={c.course.ma_hp} seats={c} onEdit={onEdit} />
      ))}
    </section>
  )
}

function CourseRow({
  seats,
  onEdit,
}: {
  seats: CourseSeats
  onEdit: (editing: SectionEditing) => void
}) {
  const { course, sections } = seats
  return (
    <div>
      <p className="font-medium text-navy">
        {course.ma_hp} · {course.ten_hp}
      </p>
      {sections.length === 0 && <p className="text-warn">Học kỳ này chưa có lớp nào.</p>}
      <ul className="mt-1 space-y-2">
        {sections.map((s) => (
          <li key={s.ma_lop} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 flex-1">
              <span className="font-mono">{s.ma_lop}</span>
              <span className="text-slate-500"> · {s.lich} · </span>
              <span className={s.con_trong > 0 ? 'text-ok' : 'font-medium text-err'}>
                {s.da_dang_ky}/{s.si_so_toi_da} {s.con_trong > 0 ? `(còn ${s.con_trong} chỗ)` : '(đã đầy)'}
              </span>
            </span>
            <button
              type="button"
              className={secondaryButton}
              aria-label={`Thêm chỗ lớp ${s.ma_lop}`}
              onClick={() => onEdit({ mode: 'edit', section: s })}
            >
              <UserPlus size={15} /> Thêm chỗ
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={`${secondaryButton} mt-2`}
        aria-label={`Mở lớp mới môn ${course.ma_hp}`}
        onClick={() => onEdit({ mode: 'create', form: formForCourse(seats) })}
      >
        <CalendarPlus size={15} /> Mở lớp mới
      </button>
    </div>
  )
}
