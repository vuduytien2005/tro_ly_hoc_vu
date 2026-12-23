// Form mở / sửa lớp học phần (tách khỏi SectionsPage 23/12/2026 để trang Đơn từ dùng lại).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, MessageSquare, Sparkles } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { toQuery } from '../../lib/admin'
import { ApiError, api } from '../../lib/api'
import {
  DAYS,
  MAX_PERIOD,
  applySlot,
  createBody,
  formFromSection,
  patchBody,
  scheduleLocked,
  sectionFormProblem,
  slotNote,
  usesSlot,
  type Course,
  type Section,
  type SectionForm,
  type SlotSuggestion,
  type SlotSuggestions,
} from '../../lib/sections'
import { Drawer, Field, inputClass, primaryButton, secondaryButton } from './ui'

const KEY = ['admin', 'sections']

export type SectionEditing =
  | { mode: 'create'; form: SectionForm }
  | { mode: 'edit'; section: Section }
export type SavedSection = Section & { de_nghi_da_tra_loi?: string[] }

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback

/** Ngăn mở / sửa lớp học phần, dùng chung cho trang "Lớp học phần" và trang "Đơn từ". */
export function SectionDrawer({
  editing,
  maHocKy,
  onClose,
  onSaved,
}: {
  editing: SectionEditing
  maHocKy: string
  onClose: () => void
  onSaved?: (section: SavedSection) => void
}) {
  const queryClient = useQueryClient()
  const isEdit = editing.mode === 'edit'
  const registered = editing.mode === 'edit' ? editing.section.da_dang_ky : 0
  const initial = useMemo(
    () => (editing.mode === 'edit' ? formFromSection(editing.section) : editing.form),
    [editing],
  )
  const [form, setForm] = useState<SectionForm>(initial)
  const set = (key: keyof SectionForm) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }))

  const courses = useQuery({
    queryKey: [...KEY, 'courses'],
    queryFn: () => api<Course[]>('/api/admin/sections/courses'),
    staleTime: Infinity,
    enabled: !isEdit,
  })

  const save = useMutation({
    mutationFn: () =>
      editing.mode === 'edit'
        ? api<SavedSection>(`/api/admin/sections/${encodeURIComponent(editing.section.ma_lop)}`, {
            method: 'PATCH',
            json: patchBody(initial, form),
          })
        : api<SavedSection>('/api/admin/sections', {
            method: 'POST',
            json: createBody(form, maHocKy),
          }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: KEY })
      // Mở lớp làm đơn đề nghị mở lớp được trả lời tự động -> danh sách đơn, huy hiệu menu đọc lại
      if (saved.de_nghi_da_tra_loi?.length)
        queryClient.invalidateQueries({ queryKey: ['admin', 'requests'] })
      onSaved?.(saved)
    },
  })

  const problem = sectionFormProblem(form, registered)
  const locked = isEdit && scheduleLocked(initial, form, registered)
  const nothingChanged = isEdit && Object.keys(patchBody(initial, form)).length === 0

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!problem && !locked && !nothingChanged) save.mutate()
  }

  if (save.isSuccess) {
    return (
      <Drawer title={isEdit ? 'Đã lưu lớp' : 'Đã mở lớp'} onClose={onClose}>
        <div className="space-y-4 text-sm">
          <p className="rounded-xl bg-ok-bg px-3 py-2 text-ok">
            {isEdit
              ? `Đã cập nhật lớp ${save.data.ma_lop}.`
              : `Đã mở lớp ${save.data.ma_lop} (${save.data.ten_hp}). Sinh viên tra cứu và đăng ký được ngay qua trợ lý.`}
          </p>
          <p className="text-slate-600">{save.data.lich}</p>
          {!!save.data.de_nghi_da_tra_loi?.length && (
            <p className="flex items-start gap-2 rounded-xl bg-primary/5 px-3 py-2 text-slate-600">
              <MessageSquare size={16} className="mt-0.5 shrink-0 text-primary" />
              <span>
                Đã tự trả lời {save.data.de_nghi_da_tra_loi.length} đề nghị mở lớp (
                {save.data.de_nghi_da_tra_loi.join(', ')}); các em thấy thông báo ở chuông nhắc
                việc.
              </span>
            </p>
          )}
          <button className={primaryButton} onClick={onClose}>
            Xong
          </button>
        </div>
      </Drawer>
    )
  }

  return (
    <Drawer
      title={
        editing.mode === 'edit' ? `Sửa lớp · ${editing.section.ma_lop}` : `Mở lớp · ${maHocKy}`
      }
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        {isEdit ? (
          <p className="text-slate-500 sm:col-span-2">
            {editing.mode === 'edit' && `${editing.section.ten_hp} (${editing.section.ma_hp})`} ·
            đang có {registered} sinh viên đăng ký. Mã lớp và học phần không đổi được.
          </p>
        ) : (
          <>
            <Field label="Học phần">
              <select
                value={form.ma_hp}
                onChange={(e) => set('ma_hp')(e.target.value)}
                className={`${inputClass} w-full`}
                required
              >
                <option value="">— Chọn học phần —</option>
                {/* Môn chọn từ "Môn thiếu lớp" luôn hiện kể cả khi danh mục chưa tải xong */}
                {!courses.data && form.ma_hp && <option value={form.ma_hp}>{form.ma_hp}</option>}
                {courses.data?.map((c) => (
                  <option key={c.ma_hp} value={c.ma_hp}>
                    {c.ma_hp} · {c.ten_hp} ({c.tin_chi} TC)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Mã lớp">
              <input
                value={form.ma_lop}
                onChange={(e) => set('ma_lop')(e.target.value.toUpperCase())}
                className={`${inputClass} w-full font-mono`}
                placeholder="vd IT004.03"
                required
              />
            </Field>
            {form.ma_hp && (
              <SlotPicker
                maHp={form.ma_hp}
                maHocKy={maHocKy}
                form={form}
                onPick={(g) => setForm((f) => applySlot(f, g))}
              />
            )}
          </>
        )}
        <Field label="Giảng viên">
          <input
            value={form.giang_vien}
            onChange={(e) => set('giang_vien')(e.target.value)}
            className={`${inputClass} w-full`}
            placeholder="vd TS. Nguyễn Văn A"
            required
            autoFocus
          />
        </Field>
        <Field label="Sĩ số tối đa">
          <input
            type="number"
            min={Math.max(1, registered)}
            max={500}
            value={form.si_so_toi_da}
            onChange={(e) => set('si_so_toi_da')(e.target.value)}
            className={`${inputClass} w-full`}
            required
          />
        </Field>
        <Field label="Thứ">
          <select
            value={form.thu}
            onChange={(e) => set('thu')(e.target.value)}
            className={`${inputClass} w-full`}
          >
            {DAYS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Phòng">
          <input
            value={form.phong}
            onChange={(e) => set('phong')(e.target.value.toUpperCase())}
            className={`${inputClass} w-full font-mono`}
            placeholder="vd B2.101"
            required
          />
        </Field>
        <Field label="Tiết bắt đầu">
          <input
            type="number"
            min={1}
            max={MAX_PERIOD}
            value={form.tiet_bat_dau}
            onChange={(e) => set('tiet_bat_dau')(e.target.value)}
            className={`${inputClass} w-full`}
            required
          />
        </Field>
        <Field label="Tiết kết thúc">
          <input
            type="number"
            min={1}
            max={MAX_PERIOD}
            value={form.tiet_ket_thuc}
            onChange={(e) => set('tiet_ket_thuc')(e.target.value)}
            className={`${inputClass} w-full`}
            required
          />
        </Field>

        {locked && (
          <p className="rounded-xl bg-warn-bg px-3 py-2 text-warn sm:col-span-2">
            Lớp đã có {registered} sinh viên đăng ký nên không đổi được thứ / tiết (có thể làm trùng
            thời khóa biểu của các em). Hãy mở thêm lớp mới nếu cần lịch khác.
          </p>
        )}
        {problem && (form.giang_vien || isEdit) && (
          <p className="text-warn sm:col-span-2">{problem}</p>
        )}
        {save.isError && (
          <p role="alert" className="rounded-[10px] bg-err-bg px-3 py-2 text-err sm:col-span-2">
            {errorText(save.error, 'Không lưu được lớp.')}
          </p>
        )}
        <div className="sm:col-span-2">
          <button
            type="submit"
            className={primaryButton}
            disabled={save.isPending || !!problem || locked || nothingChanged}
          >
            {save.isPending && <LoaderCircle size={16} className="animate-spin" />}
            {isEdit ? 'Lưu thay đổi' : 'Mở lớp'}
          </button>
        </div>
      </form>
    </Drawer>
  )
}

/** Gợi ý thứ / ca / phòng trống, ít trùng lịch sinh viên cần môn nhất (bổ sung 30/11/2026). */
function SlotPicker({
  maHp,
  maHocKy,
  form,
  onPick,
}: {
  maHp: string
  maHocKy: string
  form: SectionForm
  onPick: (g: SlotSuggestion) => void
}) {
  const [asked, setAsked] = useState(false)
  const slots = useQuery({
    queryKey: [...KEY, 'slots', maHp, maHocKy],
    queryFn: () =>
      api<SlotSuggestions>(
        `/api/admin/sections/suggest-slot${toQuery({ ma_hp: maHp, ma_hoc_ky: maHocKy })}`,
      ),
    enabled: asked,
  })
  return (
    <div className="space-y-2 rounded-xl border border-line p-3 sm:col-span-2">
      <div className="flex items-center gap-2">
        <Sparkles size={16} className="text-primary" />
        <span className="flex-1 font-medium text-navy">Gợi ý lịch trống</span>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => (asked ? slots.refetch() : setAsked(true))}
          disabled={slots.isFetching}
        >
          {slots.isFetching && <LoaderCircle size={15} className="animate-spin" />}
          {asked ? 'Gợi ý lại' : 'Tìm giờ / phòng trống'}
        </button>
      </div>
      {!asked && (
        <p className="text-xs text-slate-500">
          Tìm thứ, ca và phòng còn trống trong học kỳ, ưu tiên giờ không trùng lịch của các sinh
          viên đang cần môn này.
        </p>
      )}
      {slots.isError && (
        <p className="text-xs text-err">{errorText(slots.error, 'Không lấy được gợi ý.')}</p>
      )}
      {slots.data && slots.data.goi_y.length === 0 && (
        <p className="text-xs text-warn">Không còn ca chuẩn nào có phòng trống, hãy nhập tay.</p>
      )}
      {slots.data?.goi_y.map((g) => {
        const chosen = usesSlot(form, g)
        return (
          <button
            key={`${g.thu}-${g.tiet_bat_dau}-${g.phong}`}
            type="button"
            onClick={() => onPick(g)}
            className={`block w-full rounded-[10px] border px-3 py-2 text-left hover:border-primary ${
              chosen ? 'border-primary bg-primary/5' : 'border-line'
            }`}
          >
            <span className="block font-medium">
              {g.lich}
              {chosen && <span className="ml-2 text-xs text-primary">(đang chọn)</span>}
            </span>
            <span
              className={`block text-xs ${
                g.so_sv_trung_lich > 0
                  ? 'text-err'
                  : g.so_sv_co_the_trung > 0
                    ? 'text-warn'
                    : 'text-ok'
              }`}
            >
              {slotNote(g, slots.data.so_sv_can)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
