// Các khối trình bày của trang quản trị "Tài liệu" (nâng cấp 22–23/12/2026). Phép tính ở lib/documentLibrary.ts.
import {
  CircleAlert,
  File,
  FileText,
  FileType,
  Files,
  Layers,
  LoaderCircle,
  MessagesSquare,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { cohortRange } from '../../lib/admin'
import { DOC_TYPES, type DocumentItem } from '../../lib/adminTypes'
import {
  DOC_STATUS,
  cohortTimeline,
  countBy,
  fileKind,
  libraryStats,
  typeLabel,
  type DocFilter,
  type FileKind,
} from '../../lib/documentLibrary'
import { Card, FilterChip, SearchBox, StatTile } from './ui'

const NEUTRAL = 'bg-slate-100 text-slate-600'

/** Bốn ô số liệu đầu trang: văn bản, đoạn, đang xử lý, lỗi (hai ô sau chỉ đổi màu khi > 0). */
export function LibraryTiles({ docs }: { docs: DocumentItem[] | undefined }) {
  const s = docs ? libraryStats(docs) : null
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile icon={<Files size={20} />} label="Văn bản" value={s?.total} tone="ok" />
      <StatTile
        icon={<Layers size={20} />}
        label="Đoạn đã lập chỉ mục"
        value={s?.chunks}
        tone="ok"
      />
      <StatTile
        icon={<LoaderCircle size={20} className={s?.processing ? 'animate-spin' : ''} />}
        label="Đang xử lý"
        value={s?.processing}
        tone={s?.processing ? 'warn' : 'neutral'}
      />
      <StatTile
        icon={<CircleAlert size={20} />}
        label="Lỗi"
        value={s?.errors}
        tone={s?.errors ? 'err' : 'neutral'}
      />
    </div>
  )
}

/** Ô tìm (không phân biệt dấu) + nút lọc theo loại và trạng thái, kèm số văn bản. */
export function LibraryFilters({
  docs,
  value,
  onChange,
}: {
  docs: DocumentItem[]
  value: DocFilter
  onChange: (value: DocFilter) => void
}) {
  const types = countBy(docs, 'loai')
  const statuses = countBy(docs, 'trang_thai')
  // Giữ nút đang chọn dù số đếm vừa về 0 (vd lọc "Đang xử lý" rồi lập chỉ mục xong) để còn bỏ chọn được
  const shown = (counts: Record<string, number>, selected: string, order: string[]) =>
    order.filter((key) => counts[key] || key === selected)
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
      <SearchBox
        value={value.q}
        onChange={(q) => onChange({ ...value, q })}
        label="Tìm văn bản"
        placeholder="Tìm tên, tệp, phiên bản…"
      />
      <div role="group" aria-label="Lọc theo loại" className="flex flex-wrap gap-2">
        {shown(types, value.type, [
          ...new Set([...Object.keys(DOC_TYPES), ...Object.keys(types)]),
        ]).map((key) => (
          <FilterChip
            key={key}
            label={typeLabel(key)}
            count={types[key] ?? 0}
            active={value.type === key}
            onClick={() => onChange({ ...value, type: value.type === key ? '' : key })}
          />
        ))}
      </div>
      <span className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
      <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {shown(statuses, value.status, Object.keys(DOC_STATUS)).map((key) => (
          <FilterChip
            key={key}
            label={DOC_STATUS[key].label}
            count={statuses[key] ?? 0}
            active={value.status === key}
            onClick={() => onChange({ ...value, status: value.status === key ? '' : key })}
          />
        ))}
      </div>
    </div>
  )
}

const KINDS: Record<FileKind, { icon: LucideIcon; label: string; className: string }> = {
  pdf: { icon: FileText, label: 'PDF', className: 'bg-err-bg text-err' },
  docx: { icon: FileType, label: 'DOCX', className: 'bg-primary/10 text-primary' },
  txt: { icon: File, label: 'TXT', className: NEUTRAL },
  qa: { icon: MessagesSquare, label: 'Q&A', className: 'bg-ok-bg text-ok' },
  other: { icon: File, label: 'Tệp', className: NEUTRAL },
}

/** Ô biểu tượng loại tệp, có chữ để không phải đoán theo màu. */
export function FileKindIcon({ doc }: { doc: DocumentItem }) {
  const { icon: Icon, label, className } = KINDS[fileKind(doc)]
  return (
    <span
      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl ${className}`}
    >
      <Icon size={18} aria-hidden="true" />
      <span className="text-[10px] font-semibold leading-tight">{label}</span>
    </span>
  )
}

/** Số đoạn + thanh nhỏ so với văn bản nhiều đoạn nhất. */
export function ChunkBar({ value, max }: { value: number; max: number }) {
  return (
    <div className="ml-auto w-24 text-right">
      <span className="tabular-nums">{value.toLocaleString('vi-VN')}</span>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: max > 0 ? `${(value / max) * 100}%` : 0 }}
        />
      </div>
    </div>
  )
}

/** Dải "văn bản nào áp dụng cho khóa nào": bấm một dòng để sửa phạm vi. */
export function CohortTimeline({
  docs,
  onEdit,
}: {
  docs: DocumentItem[]
  onEdit: (doc: DocumentItem) => void
}) {
  const { cohorts, rows } = cohortTimeline(docs)
  if (rows.length === 0) return null
  const columns = { gridTemplateColumns: `repeat(${cohorts.length}, minmax(0, 1fr))` }
  const overlaps = rows.some((r) => r.overlap)
  return (
    <Card className="mb-5 p-4">
      <h2 className="font-semibold text-navy">Phạm vi áp dụng theo khóa</h2>
      <p className="mb-3 text-sm text-slate-500">
        Sinh viên khóa nào thì trợ lý chỉ trích dẫn văn bản có thanh phủ qua khóa đó. Mũi tên =
        không giới hạn. Bấm một dòng để sửa.
      </p>
      <div className="overflow-x-auto">
        <div className="min-w-[640px] text-sm">
          <div className="flex text-xs text-slate-500">
            <span className="w-64 shrink-0" />
            <div className="grid flex-1" style={columns}>
              {cohorts.map((c) => (
                <span key={c} className="text-center tabular-nums">
                  K{c}
                </span>
              ))}
            </div>
          </div>
          {rows.map(({ doc, start, end, openStart, openEnd, overlap }) => {
            const range = cohortRange(doc.ap_dung_tu_khoa, doc.ap_dung_den_khoa)
            const busy = doc.trang_thai === 'dang_xu_ly'
            return (
              <button
                key={doc.id}
                type="button"
                disabled={busy}
                onClick={() => onEdit(doc)}
                title={
                  busy
                    ? 'Đang lập chỉ mục, chờ xong rồi sửa phạm vi'
                    : `${doc.ten} (${doc.phien_ban}): ${range}${overlap ? ' — chồng lấn với phiên bản khác' : ''}`
                }
                className="flex w-full items-center rounded-lg py-1 text-left hover:bg-page disabled:cursor-not-allowed"
              >
                <span className="flex w-64 shrink-0 items-center gap-1.5 px-2">
                  {overlap && <TriangleAlert size={14} className="shrink-0 text-warn" />}
                  <span className="truncate">{doc.ten}</span>
                  <span className="shrink-0 text-xs text-slate-500">{doc.phien_ban}</span>
                </span>
                <span className="grid flex-1" style={columns}>
                  <span
                    style={{ gridColumn: `${start + 1} / ${end + 2}` }}
                    className={`mx-0.5 flex h-6 items-center justify-between gap-1 overflow-hidden whitespace-nowrap rounded-md border px-1.5 text-xs font-medium ${
                      overlap
                        ? 'border-warn/50 bg-warn-bg text-warn'
                        : 'border-ok/30 bg-ok-bg text-ok'
                    }`}
                  >
                    <span aria-hidden="true">{openStart ? '←' : ''}</span>
                    <span className="truncate">{range}</span>
                    <span aria-hidden="true">{openEnd ? '→' : ''}</span>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {overlaps && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-warn">
          <TriangleAlert size={14} className="shrink-0" /> Các bản màu cam cùng tên và cùng áp dụng
          cho một số khóa — trợ lý có thể trích dẫn nhầm bản.
        </p>
      )}
    </Card>
  )
}
