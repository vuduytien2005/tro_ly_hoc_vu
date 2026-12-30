// Mở lớp hàng loạt (bổ sung 30/11/2026): lấy gợi ý lịch trống cho từng môn đã chọn, chọn lịch sao
// cho các lớp cùng đợt không trùng phòng và cố gắng khác giờ (lib/sectionsBulk.ts), admin chỉ cần
// nhập giảng viên rồi bấm mở. Gửi LẦN LƯỢT từng lớp: lớp lỗi (vd trùng phòng do người khác vừa mở)
// không làm hỏng các lớp còn lại, mỗi dòng hiện kết quả riêng.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, LoaderCircle, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Drawer, inputClass, primaryButton, secondaryButton } from '../../components/admin/ui'
import { toQuery } from '../../lib/admin'
import { ApiError, api } from '../../lib/api'
import {
  applySlot,
  createBody,
  sectionFormProblem,
  slotNote,
  usesSlot,
  type MissingCourse,
  type SectionForm,
  type SlotSuggestions,
} from '../../lib/sections'
import { batchRoomClashes, bulkRows, type BulkRow } from '../../lib/sectionsBulk'

const KEY = ['admin', 'sections']

export function BulkOpenDrawer({
  courses,
  maHocKy,
  onClose,
}: {
  courses: MissingCourse[]
  maHocKy: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const suggestions = useQuery({
    queryKey: [...KEY, 'bulk-slots', maHocKy, courses.map((c) => c.ma_hp)],
    queryFn: () =>
      Promise.all(
        courses.map(
          (c) =>
            api<SlotSuggestions>(
              `/api/admin/sections/suggest-slot${toQuery({ ma_hp: c.ma_hp, ma_hoc_ky: maHocKy })}`,
            )
              .then((r) => r.goi_y)
              .catch(() => []), // không có gợi ý: admin nhập phòng tay
        ),
      ),
    staleTime: Infinity,
  })
  const [rows, setRows] = useState<BulkRow[] | null>(null)
  const [teacher, setTeacher] = useState('')
  const [running, setRunning] = useState(false)

  // Khởi tạo đúng một lần, ngay khi render (không qua effect để khỏi vẽ thừa một lượt trống).
  // Sau đó giữ nguyên rows: admin đang sửa trên đó, dữ liệu tải lại không được ghi đè.
  if (suggestions.data && rows === null) setRows(bulkRows(courses, suggestions.data))

  const setForm = (i: number, patch: Partial<SectionForm> | ((f: SectionForm) => SectionForm)) =>
    setRows((rs) =>
      rs!.map((r, j) =>
        j === i
          ? {
              ...r,
              status: r.status === 'loi' ? 'cho' : r.status,
              form: typeof patch === 'function' ? patch(r.form) : { ...r.form, ...patch },
            }
          : r,
      ),
    )

  const pending = rows?.filter((r) => r.status !== 'da_mo') ?? []
  const clashes = rows ? batchRoomClashes(rows.map((r) => r.form)) : new Set<number>()
  const problems = rows?.map((r) => (r.status === 'da_mo' ? null : sectionFormProblem(r.form)))
  const blocked = !!problems?.some(Boolean) || clashes.size > 0

  async function openAll() {
    if (!rows) return
    setRunning(true)
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].status === 'da_mo') continue
      setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, status: 'dang_mo' } : r)))
      try {
        const created = await api<{ ma_lop: string; de_nghi_da_tra_loi?: string[] }>(
          '/api/admin/sections',
          { method: 'POST', json: createBody(rows[i].form, maHocKy) },
        )
        const answered = created.de_nghi_da_tra_loi?.length ?? 0
        setRows((rs) =>
          rs!.map((r, j) =>
            j === i
              ? {
                  ...r,
                  status: 'da_mo',
                  message: answered ? `Đã trả lời ${answered} đề nghị mở lớp` : 'Đã mở',
                }
              : r,
          ),
        )
      } catch (err) {
        const message = err instanceof ApiError ? err.message : 'Không mở được lớp.'
        setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, status: 'loi', message } : r)))
      }
    }
    setRunning(false)
    queryClient.invalidateQueries({ queryKey: KEY })
  }

  return (
    <Drawer title={`Mở ${courses.length} lớp cùng lúc`} onClose={onClose} wide>
      {suggestions.isPending && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <LoaderCircle size={16} className="animate-spin" /> Đang tìm lịch trống cho từng môn…
        </p>
      )}
      {rows && (
        <div className="space-y-4 text-sm">
          <p className="text-slate-600">
            Lịch đã chọn sẵn: không trùng phòng giữa các lớp trong đợt và cố gắng khác giờ nhau
            (sinh viên thường cần nhiều môn cùng lúc). Kiểm tra lại, nhập giảng viên rồi bấm mở.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Giảng viên cho mọi lớp chưa nhập
              </span>
              <input
                value={teacher}
                onChange={(e) => setTeacher(e.target.value)}
                className={`${inputClass} w-64`}
                placeholder="vd ThS. Nguyễn Văn A"
              />
            </label>
            <button
              className={secondaryButton}
              disabled={teacher.trim().length < 2}
              onClick={() =>
                rows.forEach((r, i) => {
                  if (!r.form.giang_vien.trim()) setForm(i, { giang_vien: teacher.trim() })
                })
              }
            >
              Điền
            </button>
          </div>

          <div className="space-y-3">
            {rows.map((r, i) => (
              <div
                key={r.course.ma_hp}
                className={`rounded-xl border p-3 ${clashes.has(i) ? 'border-err' : 'border-line'}`}
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-navy">
                      {r.course.ma_hp} · {r.course.ten_hp}
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.course.so_sv_can} sinh viên cần
                      {r.course.so_de_nghi > 0 && ` · ${r.course.so_de_nghi} đề nghị`}
                    </p>
                  </div>
                  <RowStatus row={r} />
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    aria-label={`Mã lớp ${r.course.ma_hp}`}
                    value={r.form.ma_lop}
                    disabled={r.status === 'da_mo' || running}
                    onChange={(e) => setForm(i, { ma_lop: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    aria-label={`Giảng viên ${r.course.ma_hp}`}
                    value={r.form.giang_vien}
                    disabled={r.status === 'da_mo' || running}
                    onChange={(e) => setForm(i, { giang_vien: e.target.value })}
                    className={`${inputClass} sm:col-span-2`}
                    placeholder="Giảng viên"
                  />
                  <input
                    aria-label={`Sĩ số ${r.course.ma_hp}`}
                    value={r.form.si_so_toi_da}
                    inputMode="numeric"
                    disabled={r.status === 'da_mo' || running}
                    onChange={(e) => setForm(i, { si_so_toi_da: e.target.value })}
                    className={inputClass}
                  />
                  <select
                    aria-label={`Lịch ${r.course.ma_hp}`}
                    className={`${inputClass} sm:col-span-3`}
                    disabled={r.status === 'da_mo' || running || r.options.length === 0}
                    value={r.options.findIndex((g) => usesSlot(r.form, g))}
                    onChange={(e) => setForm(i, (f) => applySlot(f, r.options[+e.target.value]))}
                  >
                    {r.options.length === 0 && (
                      <option value={-1}>Không có gợi ý, nhập phòng</option>
                    )}
                    {r.options.findIndex((g) => usesSlot(r.form, g)) === -1 &&
                      r.options.length > 0 && <option value={-1}>(Lịch tự nhập)</option>}
                    {r.options.map((g, k) => (
                      <option key={k} value={k}>
                        {g.lich} — {slotNote(g, r.course.so_sv_can)}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`Phòng ${r.course.ma_hp}`}
                    value={r.form.phong}
                    disabled={r.status === 'da_mo' || running}
                    onChange={(e) => setForm(i, { phong: e.target.value })}
                    className={inputClass}
                    placeholder="Phòng"
                  />
                </div>
                {clashes.has(i) && (
                  <p className="mt-1 text-xs text-err">
                    Trùng phòng và giờ với lớp khác trong đợt.
                  </p>
                )}
                {r.status !== 'da_mo' && problems?.[i] && r.form.giang_vien && (
                  <p className="mt-1 text-xs text-warn">{problems[i]}</p>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            {pending.length > 0 ? (
              <button className={primaryButton} disabled={running || blocked} onClick={openAll}>
                {running && <LoaderCircle size={16} className="animate-spin" />}
                Mở {pending.length} lớp
              </button>
            ) : (
              <button className={primaryButton} onClick={onClose}>
                Xong
              </button>
            )}
            {blocked && !running && pending.length > 0 && (
              <span className="self-center text-xs text-slate-500">
                Nhập đủ giảng viên, phòng cho mọi lớp và bỏ trùng phòng để mở.
              </span>
            )}
          </div>
        </div>
      )}
    </Drawer>
  )
}

function RowStatus({ row }: { row: BulkRow }) {
  if (row.status === 'dang_mo')
    return <LoaderCircle size={16} className="animate-spin text-primary" />
  if (row.status === 'da_mo')
    return (
      <span className="flex items-center gap-1 text-xs text-ok">
        <CheckCircle2 size={14} /> {row.message}
      </span>
    )
  if (row.status === 'loi')
    return (
      <span className="flex max-w-xs items-start gap-1 text-xs text-err">
        <XCircle size={14} className="mt-0.5 shrink-0" /> {row.message}
      </span>
    )
  return null
}
