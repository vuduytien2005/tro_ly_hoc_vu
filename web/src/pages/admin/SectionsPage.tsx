// Lớp học phần trên hệ thống QLSV (AD-12, bổ sung 30/11/2026) — MÔ PHỎNG phần mềm phòng đào tạo.
// Vì sao có trang này: lớp học phần trước đây chỉ có từ script seed, nên sinh viên mới thêm ở trang
// Sinh viên (AD-10) đăng ký môn của học kỳ mình thì "không có lớp". Mọi thao tác ghi qua qlsv_api.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Armchair,
  CalendarDays,
  CalendarPlus,
  CircleAlert,
  Download,
  Info,
  Layers,
  MessageSquare,
  LoaderCircle,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import {
  Badge,
  Card,
  Drawer,
  Field,
  FilterChip,
  PageHeader,
  SearchBox,
  StatTile,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../../components/admin/ui'
import { toQuery } from '../../lib/admin'
import { ApiError, api } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import {
  DAYS,
  EMPTY_FORM,
  MAX_PERIOD,
  applySlot,
  createBody,
  formFromMissing,
  formFromSection,
  occupancy,
  patchBody,
  scheduleLocked,
  sectionFormProblem,
  sectionStats,
  slotNote,
  usesSlot,
  type Course,
  type MissingCourse,
  type MissingList,
  type Section,
  type SectionForm,
  type SectionList,
  type SectionRoster,
  type SlotSuggestion,
  type SlotSuggestions,
} from '../../lib/sections'
import { BulkOpenDrawer } from './SectionsBulkDrawer'
import { downloadCsv } from '../../lib/statsCsv'
import { rosterFileName, rosterToCsv, sectionsFileName, sectionsToCsv } from '../../lib/sectionsCsv'

const KEY = ['admin', 'sections']

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : fallback

type Tab = 'lop' | 'thieu'
type Editing = { mode: 'create'; form: SectionForm } | { mode: 'edit'; section: Section }
type SavedSection = Section & { de_nghi_da_tra_loi?: string[] }

type Level = ReturnType<typeof occupancy>

const OCCUPANCY: Record<Level, { label: string; text: string; bar: string }> = {
  day: { label: 'Đã đầy', text: 'text-err', bar: 'bg-err' },
  gan_day: { label: 'Gần đầy', text: 'text-warn', bar: 'bg-warn' },
  con: { label: 'Còn chỗ', text: 'text-ok', bar: 'bg-primary' },
}

export default function SectionsPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'thieu' ? 'thieu' : 'lop'
  const setTab = (t: Tab) => setParams(t === 'lop' ? {} : { tab: t }, { replace: true })
  const [editing, setEditing] = useState<Editing | null>(null)

  // Học kỳ mặc định = học kỳ đang mở đăng ký (qlsv chọn); cả hai tab dùng chung
  const missing = useQuery({
    queryKey: [...KEY, 'missing'],
    queryFn: () => api<MissingList>('/api/admin/sections/missing'),
    retry: false,
  })
  const semester = missing.data?.hoc_ky ?? null

  return (
    <>
      <PageHeader title="Lớp học phần (hệ thống QLSV)">
        <button
          className={primaryButton}
          disabled={!semester}
          onClick={() => setEditing({ mode: 'create', form: EMPTY_FORM })}
        >
          <Plus size={16} /> Mở lớp
        </button>
      </PageHeader>

      <p className="mb-4 flex items-start gap-2 rounded-xl bg-primary/5 px-3 py-2 text-sm text-slate-600">
        <Info size={16} className="mt-0.5 shrink-0 text-primary" />
        <span>
          Mô phỏng phần mềm của phòng đào tạo: mở lớp cho học kỳ đang mở đăng ký để sinh viên (kể cả
          sinh viên mới) đăng ký được qua trợ lý. Hệ thống QLSV kiểm tra trùng mã lớp, trùng phòng
          và sĩ số.
          {semester && (
            <>
              {' '}
              Học kỳ: <strong>{semester.ten}</strong> ({semester.ma_hoc_ky}).
            </>
          )}
        </span>
      </p>

      {missing.isSuccess && !semester && (
        <p className="mb-4 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn">
          Hiện không có học kỳ nào đang mở đăng ký học phần.
        </p>
      )}
      {missing.isError && (
        <p role="alert" className="mb-4 rounded-[10px] bg-err-bg px-3 py-2 text-sm text-err">
          {errorText(missing.error, 'Không tải được dữ liệu lớp học phần.')}
        </p>
      )}

      <div role="tablist" className="mb-4 flex gap-1 border-b border-line">
        {(
          [
            ['lop', 'Danh sách lớp'],
            ['thieu', `Môn thiếu lớp${missing.data ? ` (${missing.data.tong})` : ''}`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === value
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-navy'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {semester &&
        (tab === 'lop' ? (
          <SectionsTab
            missing={missing.data?.tong}
            onEdit={(section) => setEditing({ mode: 'edit', section })}
          />
        ) : (
          <MissingTab
            data={missing.data}
            maHocKy={semester.ma_hoc_ky}
            onOpen={(form) => setEditing({ mode: 'create', form })}
          />
        ))}

      {editing && semester && (
        <SectionDrawer
          editing={editing}
          maHocKy={semester.ma_hoc_ky}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function SectionsTab({
  missing,
  onEdit,
}: {
  missing: number | undefined
  onEdit: (s: Section) => void
}) {
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const sections = useQuery({
    queryKey: [...KEY, 'list', q],
    queryFn: () => api<SectionList>(`/api/admin/sections${toQuery({ q })}`),
    placeholderData: (prev) => prev,
  })
  const remove = useMutation({
    mutationFn: (maLop: string) =>
      api<void>(`/api/admin/sections/${encodeURIComponent(maLop)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
  const [roster, setRoster] = useState<Section | null>(null)
  const [level, setLevel] = useState<Level | ''>('')
  // Số liệu toàn học kỳ: cùng khóa với danh sách khi ô tìm trống
  const everything = useQuery({
    queryKey: [...KEY, 'list', ''],
    queryFn: () => api<SectionList>('/api/admin/sections'),
  })
  const stats = everything.data && sectionStats(everything.data.lop)
  const found = sections.data?.lop ?? []
  const levels = sectionStats(found).by
  const rows = level ? found.filter((s) => occupancy(s) === level) : found

  return (
    <>
      {roster && <RosterDrawer section={roster} onClose={() => setRoster(null)} />}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={<CalendarDays size={20} />} label="Lớp đang mở" value={stats?.total} />
        <StatTile
          icon={<Armchair size={20} />}
          label="Chỗ đã đăng ký"
          value={stats && `${stats.registered}/${stats.seats}`}
        />
        <StatTile
          icon={<Users size={20} />}
          label="Lớp đầy hoặc gần đầy"
          value={stats && stats.by.day + stats.by.gan_day}
          tone={stats && stats.by.day + stats.by.gan_day > 0 ? 'warn' : 'neutral'}
        />
        <StatTile
          icon={<CircleAlert size={20} />}
          label="Môn thiếu lớp"
          value={missing}
          tone={missing ? 'err' : 'neutral'}
        />
      </div>

      <Card className="mb-4 flex flex-wrap items-center gap-2 p-3">
        <SearchBox
          value={q}
          onChange={setQ}
          label="Tìm lớp học phần"
          placeholder="Mã lớp, học phần, giảng viên"
        />
        <FilterChip
          label="Tất cả"
          count={sections.data ? found.length : '…'}
          active={level === ''}
          onClick={() => setLevel('')}
        />
        {(Object.keys(OCCUPANCY) as Level[]).map((key) => (
          <FilterChip
            key={key}
            label={OCCUPANCY[key].label}
            count={sections.data ? levels[key] : '…'}
            active={level === key}
            onClick={() => setLevel((v) => (v === key ? '' : key))}
          />
        ))}
        <button
          className={`${secondaryButton} ml-auto`}
          disabled={rows.length === 0}
          title="Xuất các lớp đang hiện (theo ô tìm và nút lọc) ra CSV, mở được bằng Excel"
          onClick={() =>
            sections.data &&
            downloadCsv(
              sectionsToCsv(rows),
              sectionsFileName(sections.data.hoc_ky?.ma_hoc_ky ?? 'hoc-ky'),
            )
          }
        >
          <Download size={15} /> Xuất CSV
        </button>
      </Card>

      {(sections.isError || remove.isError) && (
        <p role="alert" className="mb-3 rounded-[10px] bg-err-bg px-3 py-2 text-sm text-err">
          {remove.isError
            ? errorText(remove.error, 'Không đóng được lớp.')
            : errorText(sections.error, 'Không tải được danh sách lớp.')}
        </p>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-line bg-page text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Lớp</th>
              <th className="px-4 py-3 font-medium">Học phần</th>
              <th className="px-4 py-3 font-medium">Giảng viên</th>
              <th className="px-4 py-3 font-medium">Lịch học</th>
              <th className="px-4 py-3 font-medium">Sĩ số</th>
              <th className="px-4 py-3 text-right font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((s) => (
              <tr key={s.ma_lop}>
                <td className="px-4 py-3 font-mono text-navy">{s.ma_lop}</td>
                <td className="px-4 py-3">
                  <p className="font-medium">{s.ten_hp}</p>
                  <p className="text-xs text-slate-500">
                    {s.ma_hp} · {s.tin_chi} tín chỉ
                  </p>
                </td>
                <td className="px-4 py-3">{s.giang_vien}</td>
                <td className="px-4 py-3">{s.lich}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setRoster(s)}
                    title="Xem danh sách sinh viên đã đăng ký"
                    className="block w-32 rounded-lg p-1 text-left hover:bg-page"
                  >
                    <span className="flex items-center justify-between text-xs">
                      <span className="font-semibold tabular-nums text-navy">
                        {s.da_dang_ky}/{s.si_so_toi_da}
                      </span>
                      <span className={`font-medium ${OCCUPANCY[occupancy(s)].text}`}>
                        {OCCUPANCY[occupancy(s)].label}
                      </span>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <span
                        className={`block h-full rounded-full ${OCCUPANCY[occupancy(s)].bar}`}
                        style={{
                          width: `${Math.min(100, (s.da_dang_ky / Math.max(1, s.si_so_toi_da)) * 100)}%`,
                        }}
                      />
                    </span>
                  </button>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <button className={secondaryButton} onClick={() => onEdit(s)}>
                    <Pencil size={15} /> Sửa
                  </button>{' '}
                  <button
                    className={secondaryButton}
                    disabled={s.da_dang_ky > 0 || remove.isPending}
                    title={
                      s.da_dang_ky > 0
                        ? 'Lớp đã có sinh viên đăng ký, không đóng được'
                        : 'Đóng (xóa) lớp chưa có ai đăng ký'
                    }
                    onClick={() => {
                      if (window.confirm(`Đóng lớp ${s.ma_lop}? Lớp sẽ bị xóa khỏi học kỳ.`))
                        remove.mutate(s.ma_lop)
                    }}
                  >
                    <Trash2 size={15} /> Đóng
                  </button>
                </td>
              </tr>
            ))}
            {sections.data && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-slate-500">
                  Không có lớp nào khớp bộ lọc.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  )
}

function MissingTab({
  data,
  maHocKy,
  onOpen,
}: {
  data: MissingList | undefined
  maHocKy: string
  onOpen: (form: SectionForm) => void
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState<MissingCourse[] | null>(null)
  const toggle = (ma: string) =>
    setPicked((p) => {
      const next = new Set(p)
      if (next.has(ma)) next.delete(ma)
      else next.add(ma)
      return next
    })
  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>
  if (data.tong === 0)
    return (
      <p className="rounded-xl bg-ok-bg px-3 py-2 text-sm text-ok">
        Mọi môn sinh viên đang cần học tới học kỳ này đều đã có lớp.
      </p>
    )
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">
        Môn nằm trong chương trình đào tạo của sinh viên đang học, có học kỳ gợi ý không muộn hơn
        học kỳ hiện tại của các em, các em chưa học đạt và cũng không đang học dở; nhưng học kỳ này
        chưa có lớp nào; cùng các môn sinh viên đã gửi đề nghị mở lớp. Sắp xếp theo số sinh viên
        cần. Mở lớp xong, đề nghị của môn đó được trả lời tự động.
      </p>
      {bulk && (
        <BulkOpenDrawer
          courses={bulk}
          maHocKy={maHocKy}
          onClose={() => {
            setBulk(null)
            setPicked(new Set())
          }}
        />
      )}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button
          className={primaryButton}
          disabled={picked.size === 0}
          onClick={() => setBulk(data.hoc_phan.filter((m) => picked.has(m.ma_hp)))}
        >
          <Layers size={15} /> Mở {picked.size || ''} lớp cùng lúc
        </button>
        <button
          className={secondaryButton}
          onClick={() =>
            setPicked(
              picked.size === data.hoc_phan.length
                ? new Set()
                : new Set(data.hoc_phan.map((m) => m.ma_hp)),
            )
          }
        >
          {picked.size === data.hoc_phan.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
        </button>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm">
          <thead className="border-b border-line bg-page text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="w-10 px-4 py-3" />
              <th className="px-4 py-3 font-medium">Học phần</th>
              <th className="px-4 py-3 font-medium">Loại</th>
              <th className="px-4 py-3 font-medium">Học kỳ gợi ý</th>
              <th className="px-4 py-3 font-medium">Sinh viên cần</th>
              <th className="px-4 py-3 text-right font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.hoc_phan.map((m) => (
              <tr key={m.ma_hp}>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label={`Chọn ${m.ma_hp}`}
                    checked={picked.has(m.ma_hp)}
                    onChange={() => toggle(m.ma_hp)}
                  />
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium">{m.ten_hp}</p>
                  <p className="text-xs text-slate-500">
                    {m.ma_hp} · {m.tin_chi} tín chỉ
                  </p>
                  {m.la_tien_quyet_cua.length > 0 && (
                    <p className="mt-1 text-xs text-warn">
                      Là tiên quyết của {m.la_tien_quyet_cua.join(', ')}: chưa mở lớp thì các môn
                      này cũng bị chặn.
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge
                    className={m.bat_buoc ? 'bg-primary/10 text-primary' : 'bg-page text-slate-600'}
                  >
                    {m.bat_buoc ? 'Bắt buộc' : 'Tự chọn'}
                  </Badge>
                </td>
                <td className="px-4 py-3">{m.hoc_ky_goi_y || 'Ngoài kế hoạch'}</td>
                <td className="px-4 py-3">
                  <p className="font-semibold tabular-nums text-navy">{m.so_sv_can}</p>
                  <p className="font-mono text-xs text-slate-500">
                    {m.sinh_vien_mau.join(', ')}
                    {m.so_sv_can > m.sinh_vien_mau.length && '…'}
                  </p>
                  {m.so_de_nghi > 0 && (
                    <span
                      className="mt-1 inline-block"
                      title={`Đơn: ${m.de_nghi.join(', ')}${m.so_de_nghi > m.de_nghi.length ? '…' : ''}`}
                    >
                      <Badge className="bg-primary/10 text-primary">
                        <MessageSquare size={12} className="mr-1 inline" />
                        {m.so_de_nghi} đề nghị mở lớp
                      </Badge>
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <button className={primaryButton} onClick={() => onOpen(formFromMissing(m))}>
                    <CalendarPlus size={15} /> Mở lớp {m.goi_y_ma_lop}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}

function SectionDrawer({
  editing,
  maHocKy,
  onClose,
}: {
  editing: Editing
  maHocKy: string
  onClose: () => void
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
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

/** Sinh viên đang đăng ký lớp (bổ sung 30/11/2026): giải thích vì sao lớp không đóng / đổi lịch được. */
function RosterDrawer({ section, onClose }: { section: Section; onClose: () => void }) {
  const roster = useQuery({
    queryKey: [...KEY, 'roster', section.ma_lop],
    queryFn: () =>
      api<SectionRoster>(`/api/admin/sections/${encodeURIComponent(section.ma_lop)}/students`),
  })
  return (
    <Drawer title={`Sinh viên lớp ${section.ma_lop}`} onClose={onClose} wide>
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-sm text-slate-600">
          {section.ten_hp} · {section.lich} · {section.giang_vien}
        </p>
        <button
          className={secondaryButton}
          disabled={!roster.data?.sinh_vien.length}
          onClick={() =>
            roster.data && downloadCsv(rosterToCsv(roster.data), rosterFileName(section.ma_lop))
          }
        >
          <Download size={15} /> CSV
        </button>
      </div>
      {roster.isPending && <p className="text-sm text-slate-500">Đang tải…</p>}
      {roster.isError && (
        <p role="alert" className="rounded-[10px] bg-err-bg px-3 py-2 text-sm text-err">
          {errorText(roster.error, 'Không tải được danh sách sinh viên.')}
        </p>
      )}
      {roster.data && roster.data.sinh_vien.length === 0 && (
        <p className="text-sm text-slate-500">
          Chưa có sinh viên nào đăng ký lớp này (đóng lớp được).
        </p>
      )}
      {roster.data && roster.data.sinh_vien.length > 0 && (
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-medium">#</th>
              <th className="py-2 pr-3 font-medium">Sinh viên</th>
              <th className="py-2 pr-3 font-medium">Lớp · khóa</th>
              <th className="py-2 font-medium">Đăng ký lúc</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {roster.data.sinh_vien.map((sv, i) => (
              <tr key={sv.ma_sv}>
                <td className="py-2 pr-3 tabular-nums text-slate-400">{i + 1}</td>
                <td className="py-2 pr-3">
                  <p className="font-medium">{sv.ho_ten}</p>
                  <p className="font-mono text-xs text-navy">{sv.ma_sv}</p>
                </td>
                <td className="py-2 pr-3">
                  {sv.lop} · {sv.khoa}
                </td>
                <td className="py-2">{formatDateTime(sv.thoi_gian_dang_ky)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {roster.data && (
        <p className="mt-3 text-xs text-slate-500">
          {roster.data.sinh_vien.length}/{roster.data.lop.si_so_toi_da} chỗ đã dùng.
        </p>
      )}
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
