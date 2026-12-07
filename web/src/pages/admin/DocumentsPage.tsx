import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarRange,
  FileUp,
  Layers,
  LoaderCircle,
  RefreshCw,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import {
  Badge,
  Card,
  Drawer,
  PageHeader,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../../components/admin/ui'
import { cohortRange, parseCohort, toQuery } from '../../lib/admin'
import {
  CHUNK_STRATEGIES,
  DOC_TYPES,
  type ChunkPage,
  type DocumentConflict,
  type DocumentItem,
  type DocumentScope,
  type DocumentVersionCheck,
} from '../../lib/adminTypes'
import { ApiError, api } from '../../lib/api'
import { formatDateTime } from '../../lib/format'

const STATUS: Record<string, { label: string; className: string }> = {
  dang_xu_ly: { label: 'Đang xử lý', className: 'bg-warn-bg text-warn' },
  da_lap_chi_muc: { label: 'Đã lập chỉ mục', className: 'bg-ok-bg text-ok' },
  loi: { label: 'Lỗi', className: 'bg-err-bg text-err' },
}

const ACCEPT = '.pdf,.docx,.txt'

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.'
}

export default function DocumentsPage() {
  const queryClient = useQueryClient()
  const [viewing, setViewing] = useState<DocumentItem | null>(null)
  const [editing, setEditing] = useState<DocumentItem | null>(null)
  const docs = useQuery({
    queryKey: ['admin', 'documents'],
    queryFn: () => api<DocumentItem[]>('/api/admin/documents'),
    // Còn văn bản đang lập chỉ mục -> hỏi lại mỗi 2 giây để thấy trạng thái đổi
    refetchInterval: (q) =>
      q.state.data?.some((d) => d.trang_thai === 'dang_xu_ly') ? 2000 : false,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'documents'] })

  const reindex = useMutation({
    mutationFn: (id: number) => api(`/api/admin/documents/${id}/reindex`, { method: 'POST' }),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: number) => api(`/api/admin/documents/${id}`, { method: 'DELETE' }),
    onSettled: refresh,
  })
  const actionError = reindex.error ?? remove.error

  return (
    <>
      <PageHeader title="Tài liệu" />
      <UploadForm onUploaded={refresh} />
      <ConflictsPanel
        enabled={docs.isSuccess}
        version={docs.dataUpdatedAt}
        onEdit={setEditing}
        onFixed={refresh}
      />

      {actionError && (
        <p role="alert" className="mb-3 rounded-xl bg-err-bg px-4 py-2 text-sm text-err">
          {errorText(actionError)}
        </p>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line bg-page text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Văn bản</th>
              <th className="px-4 py-3 font-medium">Áp dụng</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 text-right font-medium">Số đoạn</th>
              <th className="px-4 py-3 font-medium">Cập nhật</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {docs.isPending && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-slate-500">
                  Đang tải…
                </td>
              </tr>
            )}
            {docs.isError && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-err">
                  {errorText(docs.error)}
                </td>
              </tr>
            )}
            {docs.data?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-slate-500">
                  Chưa có văn bản nào. Tải tệp quy chế lên ở khung phía trên.
                </td>
              </tr>
            )}
            {docs.data?.map((d) => (
              <tr key={d.id} className="align-top">
                <td className="px-4 py-3">
                  <p className="font-medium text-navy">{d.ten}</p>
                  <p className="text-xs text-slate-500">
                    {d.loai === 'hoi_dap'
                      ? 'Hỏi đáp cán bộ · không có tệp, quản lý ở trang Tri thức'
                      : `${DOC_TYPES[d.loai] ?? d.loai} · phiên bản ${d.phien_ban} · ${d.ten_tep}`}
                  </p>
                  {d.loi && <p className="mt-1 text-xs text-err">{d.loi}</p>}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {cohortRange(d.ap_dung_tu_khoa, d.ap_dung_den_khoa)}
                </td>
                <td className="px-4 py-3">
                  <Badge className={STATUS[d.trang_thai]?.className ?? ''}>
                    {d.trang_thai === 'dang_xu_ly' && (
                      <LoaderCircle size={12} className="mr-1 animate-spin" />
                    )}
                    {STATUS[d.trang_thai]?.label ?? d.trang_thai}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{d.so_doan}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {formatDateTime(d.updated_at)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <IconButton
                      label="Xem các đoạn"
                      disabled={d.so_doan === 0}
                      onClick={() => setViewing(d)}
                    >
                      <Layers size={16} />
                    </IconButton>
                    <IconButton
                      label={
                        d.loai === 'hoi_dap'
                          ? 'Kho hỏi đáp áp dụng cho mọi khóa'
                          : 'Sửa phạm vi áp dụng (khóa, ngày hiệu lực)'
                      }
                      disabled={d.loai === 'hoi_dap' || d.trang_thai === 'dang_xu_ly'}
                      onClick={() => setEditing(d)}
                    >
                      <CalendarRange size={16} />
                    </IconButton>
                    <IconButton
                      label="Lập chỉ mục lại"
                      disabled={d.trang_thai === 'dang_xu_ly' || reindex.isPending}
                      onClick={() => reindex.mutate(d.id)}
                    >
                      <RefreshCw size={16} />
                    </IconButton>
                    <IconButton
                      label={d.loai === 'hoi_dap' ? 'Gỡ từng mục ở trang Tri thức' : 'Xóa'}
                      disabled={
                        d.loai === 'hoi_dap' || d.trang_thai === 'dang_xu_ly' || remove.isPending
                      }
                      onClick={() => {
                        if (window.confirm(`Xóa "${d.ten}" (${d.phien_ban}) và toàn bộ vector?`))
                          remove.mutate(d.id)
                      }}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {viewing && <ChunksDrawer doc={viewing} onClose={() => setViewing(null)} />}
      {editing && (
        <ScopeDrawer
          doc={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            refresh()
          }}
        />
      )}
    </>
  )
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-page disabled:opacity-30"
    >
      {children}
    </button>
  )
}

function UploadForm({ onUploaded }: { onUploaded: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [form, setForm] = useState({
    ten: '',
    loai: 'quy_che',
    phien_ban: '',
    ap_dung_tu_khoa: '',
    ap_dung_den_khoa: '',
    ngay_hieu_luc: '',
    chien_luoc_chunk: 'theo_dieu',
  })
  const set = (key: keyof typeof form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setReview(null) // đổi thông tin -> kiểm tra lại khi bấm tải lên
  }
  // Kết quả kiểm tra phiên bản (bổ sung 07/12/2026): có bản bị thay thế / chồng lấn khoảng khóa
  // -> hiện cảnh báo, chờ quản trị viên chọn trước khi tải lên.
  const [review, setReview] = useState<DocumentVersionCheck | null>(null)
  const [applyFix, setApplyFix] = useState<Record<number, boolean>>({})

  const check = useMutation({
    mutationFn: () =>
      api<DocumentVersionCheck>(
        `/api/admin/documents/chong-lan${toQuery({
          ten: form.ten.trim(),
          loai: form.loai,
          phien_ban: form.phien_ban.trim(),
          ap_dung_tu_khoa: form.ap_dung_tu_khoa,
          ap_dung_den_khoa: form.ap_dung_den_khoa,
        })}`,
      ),
    onSuccess: (result) => {
      if (!result.thay_the && result.chong_lan.length === 0) {
        upload.mutate()
        return
      }
      setReview(result)
      setApplyFix(
        Object.fromEntries(
          result.chong_lan.filter((o) => o.sua_de_xuat).map((o) => [o.van_ban.id, true]),
        ),
      )
    },
  })

  const upload = useMutation({
    mutationFn: async () => {
      const body = new FormData()
      body.append('tep', file!)
      for (const [key, value] of Object.entries(form)) body.append(key, value)
      const created = await api<DocumentItem>('/api/admin/documents', { method: 'POST', body })
      // Tải lên thành công rồi mới sửa bản cũ: tải lỗi thì bản cũ giữ nguyên
      for (const o of review?.chong_lan ?? []) {
        if (o.sua_de_xuat && applyFix[o.van_ban.id]) {
          await api(`/api/admin/documents/${o.van_ban.id}`, {
            method: 'PATCH',
            json: { ...o.sua_de_xuat, ngay_hieu_luc: o.van_ban.ngay_hieu_luc },
          })
        }
      }
      return created
    },
    onSuccess: () => {
      setFile(null)
      setForm((f) => ({ ...f, ten: '', phien_ban: '', ngay_hieu_luc: '' }))
      setReview(null)
      if (inputRef.current) inputRef.current.value = ''
    },
    onSettled: onUploaded,
  })
  const busy = check.isPending || upload.isPending

  function pick(f: File | undefined) {
    if (!f) return
    setFile(f)
    // Gợi ý tên văn bản từ tên tệp nếu chưa nhập
    if (!form.ten) set('ten')(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files[0])
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    if (review) upload.mutate() // đã xem cảnh báo và bấm "Vẫn tải lên"
    else check.mutate()
  }

  return (
    <Card className="mb-5 p-4">
      <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={`flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center text-sm ${
            dragging ? 'border-primary bg-primary/5' : 'border-line hover:border-primary'
          }`}
        >
          <FileUp className="text-primary" />
          {file ? (
            <>
              <span className="break-all font-medium text-navy">{file.name}</span>
              <span className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB</span>
            </>
          ) : (
            <>
              <span className="font-medium">Kéo thả tệp vào đây hoặc bấm để chọn</span>
              <span className="text-xs text-slate-500">PDF, DOCX, TXT — tối đa 20 MB</span>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Tên văn bản" className="sm:col-span-2 xl:col-span-2">
            <input
              required
              value={form.ten}
              onChange={(e) => set('ten')(e.target.value)}
              className={`${inputClass} w-full`}
              placeholder="Quy chế đào tạo trình độ đại học"
            />
          </Field>
          <Field label="Loại">
            <select
              value={form.loai}
              onChange={(e) => set('loai')(e.target.value)}
              className={`${inputClass} w-full`}
            >
              {Object.entries(DOC_TYPES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phiên bản">
            <input
              required
              value={form.phien_ban}
              onChange={(e) => set('phien_ban')(e.target.value)}
              className={`${inputClass} w-full`}
              placeholder="2023"
            />
          </Field>
          <Field label="Áp dụng từ khóa">
            <input
              value={form.ap_dung_tu_khoa}
              onChange={(e) => set('ap_dung_tu_khoa')(e.target.value)}
              className={`${inputClass} w-full`}
              placeholder="K22 (trống = không giới hạn)"
            />
          </Field>
          <Field label="Áp dụng đến khóa">
            <input
              value={form.ap_dung_den_khoa}
              onChange={(e) => set('ap_dung_den_khoa')(e.target.value)}
              className={`${inputClass} w-full`}
              placeholder="trống = không giới hạn"
            />
          </Field>
          <Field label="Ngày hiệu lực">
            <input
              type="date"
              value={form.ngay_hieu_luc}
              onChange={(e) => set('ngay_hieu_luc')(e.target.value)}
              className={`${inputClass} w-full`}
            />
          </Field>
          <Field label="Cách chia đoạn">
            <select
              value={form.chien_luoc_chunk}
              onChange={(e) => set('chien_luoc_chunk')(e.target.value)}
              className={`${inputClass} w-full`}
            >
              {Object.entries(CHUNK_STRATEGIES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-end">
            <button type="submit" disabled={!file || busy} className={primaryButton}>
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
              {review ? 'Vẫn tải lên' : 'Tải lên & lập chỉ mục'}
            </button>
          </div>
          {review && (
            <VersionWarning
              review={review}
              applyFix={applyFix}
              onToggle={(id, on) => setApplyFix((a) => ({ ...a, [id]: on }))}
              onCancel={() => setReview(null)}
            />
          )}
          {(check.isError || upload.isError) && (
            <p role="alert" className="text-sm text-err sm:col-span-2 xl:col-span-3">
              {errorText(check.error ?? upload.error)}
            </p>
          )}
          {upload.isSuccess && (
            <p className="text-sm text-ok sm:col-span-2 xl:col-span-3">
              Đã tải lên. Trạng thái sẽ tự cập nhật khi lập chỉ mục xong.
            </p>
          )}
        </div>
      </form>
    </Card>
  )
}

/** Văn bản có thể là hai phiên bản của nhau (trùng tên hoặc nội dung giống) mà khoảng khóa còn giao
 *  nhau -> trợ lý có thể trích dẫn nhầm bản cũ. Bắt được cả văn bản đổi tên, đã nạp từ trước. */
function ConflictsPanel({
  enabled,
  version,
  onEdit,
  onFixed,
}: {
  enabled: boolean
  version: number
  onEdit: (doc: DocumentItem) => void
  onFixed: () => void
}) {
  const conflicts = useQuery({
    // version đổi (danh sách văn bản vừa tải lại) -> kiểm tra lại
    queryKey: ['admin', 'documents', 'xung-dot', version],
    queryFn: () => api<DocumentConflict[]>('/api/admin/documents/xung-dot'),
    enabled,
  })
  const fix = useMutation({
    mutationFn: (c: DocumentConflict) =>
      api(`/api/admin/documents/${c.ban_cu.id}`, {
        method: 'PATCH',
        json: { ...c.sua_de_xuat, ngay_hieu_luc: c.ban_cu.ngay_hieu_luc },
      }),
    onSettled: onFixed,
  })
  if (!conflicts.data?.length) return null
  return (
    <Card className="mb-5 border-warn/40 bg-warn-bg p-4 text-sm">
      <p className="mb-2 flex items-center gap-2 font-medium text-warn">
        <TriangleAlert size={16} /> Xung đột phiên bản ({conflicts.data.length})
      </p>
      <p className="mb-3 text-slate-600">
        Các cặp dưới đây có thể là hai phiên bản của cùng một văn bản nhưng cùng áp dụng cho một số
        khóa — trợ lý có thể trích dẫn nhầm bản cũ.
      </p>
      <ul className="space-y-2">
        {conflicts.data.map((c) => (
          <li key={`${c.ban_moi.id}-${c.ban_cu.id}`} className="rounded-lg bg-white/70 p-3">
            <p className="text-slate-700">
              <b>{c.ban_moi.ten}</b> ({c.ban_moi.phien_ban},{' '}
              {cohortRange(c.ban_moi.ap_dung_tu_khoa, c.ban_moi.ap_dung_den_khoa)}) và{' '}
              <b>{c.ban_cu.ten}</b> ({c.ban_cu.phien_ban},{' '}
              {cohortRange(c.ban_cu.ap_dung_tu_khoa, c.ban_cu.ap_dung_den_khoa)}) —{' '}
              {c.ly_do === 'trung_ten'
                ? 'trùng tên'
                : `nội dung giống ${Math.round(c.do_giong * 100)}%`}
              , cùng áp dụng cho <b>{c.khoa_chung}</b>.
            </p>
            <p className="mt-1 text-slate-600">{c.goi_y}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {c.sua_de_xuat && (
                <button
                  type="button"
                  disabled={fix.isPending}
                  onClick={() => fix.mutate(c)}
                  className={primaryButton}
                >
                  Áp dụng gợi ý: bản {c.ban_cu.phien_ban} →{' '}
                  {cohortRange(c.sua_de_xuat.ap_dung_tu_khoa, c.sua_de_xuat.ap_dung_den_khoa)}
                </button>
              )}
              <button type="button" onClick={() => onEdit(c.ban_cu)} className={secondaryButton}>
                Sửa bản {c.ban_cu.phien_ban}
              </button>
              <button type="button" onClick={() => onEdit(c.ban_moi)} className={secondaryButton}>
                Sửa bản {c.ban_moi.phien_ban}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {fix.isError && (
        <p role="alert" className="mt-2 text-err">
          {errorText(fix.error)}
        </p>
      )}
    </Card>
  )
}

/** Cảnh báo trước khi tải lên: bản sẽ bị thay thế, các phiên bản có khoảng khóa chồng lấn. */
function VersionWarning({
  review,
  applyFix,
  onToggle,
  onCancel,
}: {
  review: DocumentVersionCheck
  applyFix: Record<number, boolean>
  onToggle: (id: number, on: boolean) => void
  onCancel: () => void
}) {
  return (
    <div
      role="alert"
      className="space-y-3 rounded-xl border border-warn/40 bg-warn-bg p-3 text-sm sm:col-span-2 xl:col-span-3"
    >
      <p className="flex items-center gap-2 font-medium text-warn">
        <TriangleAlert size={16} /> Kiểm tra phiên bản trước khi tải lên
      </p>
      {review.thay_the && (
        <p className="text-slate-700">
          Đã có <b>{review.thay_the.ten}</b> phiên bản <b>{review.thay_the.phien_ban}</b> (
          {cohortRange(review.thay_the.ap_dung_tu_khoa, review.thay_the.ap_dung_den_khoa)}). Tải
          lên sẽ <b>thay thế</b> tệp và các đoạn của bản này.
        </p>
      )}
      {review.chong_lan.map((o) => (
        <div key={o.van_ban.id} className="rounded-lg bg-white/70 p-2 text-slate-700">
          <p>
            Phiên bản <b>{o.van_ban.phien_ban}</b> (
            {cohortRange(o.van_ban.ap_dung_tu_khoa, o.van_ban.ap_dung_den_khoa)}) cùng áp dụng cho{' '}
            <b>{o.khoa_chung}</b>.
          </p>
          <p className="text-slate-600">{o.goi_y}</p>
          {o.sua_de_xuat && (
            <label className="mt-1 flex items-center gap-2">
              <input
                type="checkbox"
                checked={applyFix[o.van_ban.id] ?? false}
                onChange={(e) => onToggle(o.van_ban.id, e.target.checked)}
              />
              Sau khi tải lên, đổi bản {o.van_ban.phien_ban} thành{' '}
              <b>{cohortRange(o.sua_de_xuat.ap_dung_tu_khoa, o.sua_de_xuat.ap_dung_den_khoa)}</b>{' '}
              (lập chỉ mục lại)
            </label>
          )}
        </div>
      ))}
      <div className="flex gap-2">
        <button type="submit" className={primaryButton}>
          <Upload size={16} /> Vẫn tải lên
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Sửa lại thông tin
        </button>
      </div>
    </div>
  )
}

/** Sửa phạm vi áp dụng của văn bản đã có -> backend lập chỉ mục lại (khoảng khóa nằm trong vector). */
function ScopeDrawer({
  doc,
  onClose,
  onSaved,
}: {
  doc: DocumentItem
  onClose: () => void
  onSaved: () => void
}) {
  const k = (n: number | null) => (n == null ? '' : `K${n}`)
  const [tu, setTu] = useState(k(doc.ap_dung_tu_khoa))
  const [den, setDen] = useState(k(doc.ap_dung_den_khoa))
  const [ngay, setNgay] = useState(doc.ngay_hieu_luc ?? '')
  const scope: DocumentScope | null = (() => {
    const a = parseCohort(tu)
    const b = parseCohort(den)
    if (a === undefined || b === undefined) return null
    return { ap_dung_tu_khoa: a, ap_dung_den_khoa: b }
  })()
  const invalid =
    scope == null
      ? 'Khóa phải có dạng K22 hoặc 22 (để trống = không giới hạn).'
      : scope.ap_dung_tu_khoa != null &&
          scope.ap_dung_den_khoa != null &&
          scope.ap_dung_tu_khoa > scope.ap_dung_den_khoa
        ? 'Khóa bắt đầu phải nhỏ hơn hoặc bằng khóa kết thúc.'
        : null
  const save = useMutation({
    mutationFn: () =>
      api<DocumentItem>(`/api/admin/documents/${doc.id}`, {
        method: 'PATCH',
        json: { ...scope, ngay_hieu_luc: ngay || null },
      }),
    onSuccess: onSaved,
  })
  return (
    <Drawer title={`Phạm vi áp dụng — ${doc.ten} (${doc.phien_ban})`} onClose={onClose}>
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid) save.mutate()
        }}
      >
        <p className="text-slate-600">
          Văn bản chỉ được trích dẫn cho sinh viên thuộc khoảng khóa này và từ ngày hiệu lực. Lưu
          xong hệ thống lập chỉ mục lại văn bản.
        </p>
        <Field label="Áp dụng từ khóa">
          <input
            value={tu}
            onChange={(e) => setTu(e.target.value)}
            className={`${inputClass} w-full`}
            placeholder="K22 (trống = không giới hạn)"
          />
        </Field>
        <Field label="Áp dụng đến khóa">
          <input
            value={den}
            onChange={(e) => setDen(e.target.value)}
            className={`${inputClass} w-full`}
            placeholder="trống = không giới hạn"
          />
        </Field>
        <Field label="Ngày hiệu lực">
          <input
            type="date"
            value={ngay}
            onChange={(e) => setNgay(e.target.value)}
            className={`${inputClass} w-full`}
          />
        </Field>
        {invalid && <p className="text-err">{invalid}</p>}
        {save.isError && (
          <p role="alert" className="text-err">
            {errorText(save.error)}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={!!invalid || save.isPending} className={primaryButton}>
            {save.isPending && <LoaderCircle size={16} className="animate-spin" />}
            Lưu và lập chỉ mục lại
          </button>
          <button type="button" onClick={onClose} className={secondaryButton}>
            Hủy
          </button>
        </div>
      </form>
    </Drawer>
  )
}

function Field({
  label,
  className = '',
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

function ChunksDrawer({ doc, onClose }: { doc: DocumentItem; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const chunks = useQuery({
    queryKey: ['admin', 'chunks', doc.id, page],
    queryFn: () =>
      api<ChunkPage>(`/api/admin/documents/${doc.id}/chunks?page=${page}&page_size=10`),
    placeholderData: (prev) => prev,
  })
  const totalPages = chunks.data ? Math.max(1, Math.ceil(chunks.data.tong / 10)) : 1

  return (
    <Drawer title={`${doc.ten} (${doc.phien_ban})`} onClose={onClose} wide>
      {chunks.isError && <p className="text-sm text-err">{errorText(chunks.error)}</p>}
      <div className="space-y-3">
        {chunks.data?.doan.map((c) => (
          <div key={c.id} className="rounded-xl border border-line p-3">
            <p className="mb-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
              <span className="font-medium text-navy">#{c.thu_tu}</span>
              {c.dieu && <span>{c.dieu}</span>}
              {c.khoan && <span>{c.khoan}</span>}
              {c.trang != null && <span>trang {c.trang}</span>}
              {c.so_token != null && <span>{c.so_token} token</span>}
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.noi_dung}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-slate-500">
          {chunks.data ? `${chunks.data.tong} đoạn · trang ${page}/${totalPages}` : 'Đang tải…'}
        </span>
        <div className="flex gap-2">
          <button
            className={secondaryButton}
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Trước
          </button>
          <button
            className={secondaryButton}
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Sau
          </button>
        </div>
      </div>
    </Drawer>
  )
}
