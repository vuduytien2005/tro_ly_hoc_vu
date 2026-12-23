import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Database,
  Hand,
  LoaderCircle,
  Lock,
  Plug,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useState } from 'react'
import {
  Badge,
  Card,
  Drawer,
  Field,
  FilterChip,
  JsonBlock,
  PageHeader,
  SearchBox,
  StatTile,
  Switch,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../../components/admin/ui'
import { reviewBadge } from '../../lib/admin'
import {
  RISK_LABELS,
  type McpCheckResult,
  type McpServerItem,
  type Tool,
} from '../../lib/adminTypes'
import { ApiError, api } from '../../lib/api'
import { serverLabel } from '../../lib/health'
import {
  TOOL_FILTERS,
  filterServers,
  matchesFilter,
  toolStats,
  type ToolFilter,
} from '../../lib/mcpTools'

const KEY = ['admin', 'mcp-servers']

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback
}

const TONE_CLASS = { new: 'bg-sky-100 text-sky-800', changed: 'bg-warn-bg text-warn' }

const RISK_CLASS: Record<Tool['muc_rui_ro'], string> = {
  doc: 'border-line',
  ghi: 'border-warn/50 text-warn',
  nhay_cam: 'border-err/50 text-err',
}

function serverHint(hint: boolean | null): string | null {
  if (hint === true) return 'Server tự khai báo: chỉ đọc'
  if (hint === false) return 'Server tự khai báo: có thay đổi dữ liệu'
  return null
}

export default function McpPage() {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const [filter, setFilter] = useState<ToolFilter>('')
  const [query, setQuery] = useState('')
  const servers = useQuery({
    queryKey: KEY,
    queryFn: () => api<McpServerItem[]>('/api/admin/mcp-servers'),
  })

  const refresh = useMutation({
    mutationFn: () => api<McpServerItem[]>('/api/admin/mcp-servers/refresh', { method: 'POST' }),
    onSuccess: (data) => queryClient.setQueryData(KEY, data),
  })

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<Tool> }) =>
      api<Tool>(`/api/admin/tools/${id}`, { method: 'PATCH', json: body }),
    onMutate: () => setError(null),
    onSuccess: (tool) =>
      queryClient.setQueryData<McpServerItem[]>(KEY, (old) =>
        old?.map((s) => ({ ...s, cong_cu: s.cong_cu.map((t) => (t.id === tool.id ? tool : t)) })),
      ),
    onError: (err) => setError(errorText(err, 'Không lưu được thay đổi.')),
  })

  const all = servers.data ?? []
  const stats = servers.data ? toolStats(servers.data) : undefined
  const shown = filterServers(all, filter, query)
  const tools = all.flatMap((s) => s.cong_cu)

  const update = (tool: Tool, body: Partial<Tool>) => patch.mutate({ id: tool.id, body })

  return (
    <>
      <PageHeader title="MCP & quyền">
        <button className={primaryButton} onClick={() => setAdding(true)}>
          <Plus size={16} />
          Thêm MCP server
        </button>
        <button
          className={secondaryButton}
          disabled={refresh.isPending}
          onClick={() => refresh.mutate()}
        >
          {refresh.isPending ? (
            <LoaderCircle size={16} className="animate-spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          Đồng bộ lại
        </button>
      </PageHeader>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          icon={<Plug size={20} />}
          label="Server kết nối được"
          value={stats && `${stats.connected}/${stats.servers}`}
          tone={stats && stats.connected < stats.servers ? 'err' : 'ok'}
        />
        <StatTile
          icon={<Wrench size={20} />}
          label="Công cụ đang gửi cho mô hình AI"
          value={stats && `${stats.offered}/${stats.tools}`}
        />
        <StatTile
          icon={<Hand size={20} />}
          label="Phải chờ sinh viên xác nhận"
          value={stats?.confirm}
          tone="warn"
        />
        <StatTile
          icon={<ShieldAlert size={20} />}
          label="Chờ duyệt mô tả"
          value={stats?.review}
          tone={stats?.review ? 'err' : 'neutral'}
        />
      </div>

      <CallPath />

      <p className="mb-4 text-sm text-slate-500">
        Thay đổi có hiệu lực ngay ở câu hỏi tiếp theo của sinh viên. Công cụ mức "Ghi"/"Nhạy cảm"
        luôn phải chờ sinh viên xác nhận. Bật một công cụ nghĩa là đã đọc và duyệt mô tả của nó: nếu
        server đổi mô tả sau đó, công cụ tự tắt và chờ duyệt lại.
      </p>
      {error && (
        <p role="alert" className="mb-3 rounded-xl bg-err-bg px-4 py-2 text-sm text-err">
          {error}
        </p>
      )}
      {servers.isPending && <p className="text-sm text-slate-500">Đang tải…</p>}
      {servers.isError && <p className="text-sm text-err">Không tải được danh sách server.</p>}

      {servers.data && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox
            value={query}
            onChange={setQuery}
            label="Tìm công cụ"
            placeholder="Tìm tên, mô tả, server…"
          />
          {TOOL_FILTERS.map((f) => (
            <FilterChip
              key={f.value}
              label={f.label}
              title={f.hint}
              count={tools.filter((t) => matchesFilter(t, f.value)).length}
              active={filter === f.value}
              onClick={() => setFilter(f.value)}
            />
          ))}
        </div>
      )}
      {all.length > 0 && shown.length === 0 && (
        <Card className="p-6 text-sm text-slate-500">Không có công cụ nào khớp bộ lọc.</Card>
      )}

      <div className="space-y-5">
        {shown.map((s) => {
          const ok = s.trang_thai === 'ok'
          return (
            <Card key={s.id} className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-3 border-b border-line bg-page px-4 py-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    ok
                      ? 'bg-ok-bg text-ok'
                      : s.bat
                        ? 'bg-err-bg text-err'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Server size={20} />
                </span>
                <div className="min-w-[12rem] flex-1">
                  <p className="font-semibold text-navy">
                    {serverLabel(s.ten)}{' '}
                    <span className="font-mono text-xs font-normal text-slate-500">{s.ten}</span>
                  </p>
                  <p className="text-sm text-slate-500">{s.mo_ta}</p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <Badge
                    className={
                      ok
                        ? 'bg-ok-bg text-ok'
                        : s.bat
                          ? 'bg-err-bg text-err'
                          : 'bg-slate-100 text-slate-600'
                    }
                  >
                    {ok ? 'Đã kết nối' : s.bat ? 'Không kết nối được' : 'Đang tắt'}
                  </Badge>
                  <p className="mt-1 font-mono">{s.dia_chi}</p>
                  {!ok && s.bat && <p className="mt-0.5 max-w-xs text-err">{s.trang_thai}</p>}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-medium">Công cụ</th>
                      <th className="px-4 py-2 font-medium">Mức rủi ro</th>
                      <th className="px-4 py-2 text-center font-medium">Cần xác nhận</th>
                      <th className="px-4 py-2 text-center font-medium">Bật</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {s.cong_cu.map((t) => {
                      const badge = reviewBadge(t.duyet)
                      const expanded = open === t.id
                      const hint = serverHint(t.chi_doc_theo_server)
                      return (
                        <Fragment key={t.id}>
                          <tr className={t.bat ? '' : 'bg-slate-50 text-slate-500'}>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  onClick={() => setOpen(expanded ? null : t.id)}
                                  aria-expanded={expanded}
                                  aria-label={`Xem mô tả đầy đủ của ${t.ten}`}
                                  className="flex h-6 w-6 items-center justify-center rounded hover:bg-page"
                                >
                                  {expanded ? (
                                    <ChevronDown size={16} />
                                  ) : (
                                    <ChevronRight size={16} />
                                  )}
                                </button>
                                <span className="font-mono text-[13px] font-medium text-navy">
                                  {t.ten}
                                </span>
                                {t.title && (
                                  <span className="text-xs text-slate-600">{t.title}</span>
                                )}
                                {badge && (
                                  <Badge className={TONE_CLASS[badge.tone]}>{badge.text}</Badge>
                                )}
                                {(t.tham_so_an ?? []).length > 0 && (
                                  <span title="Mô hình AI không thấy tham số này; hệ thống điền từ tài khoản đang đăng nhập">
                                    <Badge className="bg-accent/20 text-amber-800">
                                      <Lock size={11} className="mr-1" />
                                      {t.tham_so_an!.join(', ')}
                                    </Badge>
                                  </span>
                                )}
                                {t.can_xac_nhan && (
                                  <Badge className="bg-warn-bg text-warn">
                                    <Hand size={11} className="mr-1" /> Chờ xác nhận
                                  </Badge>
                                )}
                                {!t.co_tren_server && (
                                  <Badge className="bg-warn-bg text-warn">
                                    Server không còn cung cấp
                                  </Badge>
                                )}
                              </div>
                              <p className="ml-8 text-xs text-slate-500">{t.mo_ta}</p>
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={t.muc_rui_ro}
                                onChange={(e) =>
                                  update(t, {
                                    muc_rui_ro: e.target.value as Tool['muc_rui_ro'],
                                    // Nâng lên ghi/nhạy cảm thì bật luôn xác nhận (backend bắt buộc)
                                    ...(e.target.value !== 'doc' ? { can_xac_nhan: true } : {}),
                                  })
                                }
                                aria-label={`Mức rủi ro của ${t.ten}`}
                                className={`h-9 rounded-lg border bg-white px-2 text-sm font-medium ${RISK_CLASS[t.muc_rui_ro]}`}
                              >
                                {Object.entries(RISK_LABELS).map(([v, l]) => (
                                  <option key={v} value={v}>
                                    {l}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Switch
                                checked={t.can_xac_nhan}
                                label={`Cần xác nhận: ${t.ten}`}
                                disabled={patch.isPending}
                                onChange={(v) => update(t, { can_xac_nhan: v })}
                              />
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Switch
                                checked={t.bat}
                                label={`Bật ${t.ten}`}
                                disabled={patch.isPending}
                                onChange={(v) => update(t, { bat: v })}
                              />
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="bg-page">
                              <td colSpan={4} className="space-y-2 px-4 py-3">
                                <p className="text-xs font-medium text-slate-500">
                                  Mô tả server gửi cho mô hình AI
                                  {hint && <span className="ml-2 font-normal">({hint})</span>}
                                </p>
                                <p className="whitespace-pre-wrap text-sm text-slate-700">
                                  {t.mo_ta_day_du ?? 'Server hiện không cung cấp công cụ này.'}
                                </p>
                                {t.tham_so && (
                                  <>
                                    <p className="text-xs font-medium text-slate-500">
                                      Tham số mô hình AI thấy
                                      {(t.tham_so_an ?? []).length > 0 &&
                                        ` (đã ẩn: ${t.tham_so_an!.join(', ')})`}
                                    </p>
                                    <JsonBlock value={t.tham_so} />
                                  </>
                                )}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                    {s.cong_cu.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-3 text-slate-500">
                          Chưa có công cụ (server chưa đồng bộ được).
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {s.cong_cu_bi_bo_qua.length > 0 && (
                <ul className="space-y-1 border-t border-line bg-warn-bg px-4 py-2 text-xs text-warn">
                  {s.cong_cu_bi_bo_qua.map((k) => (
                    <li key={k.ten}>
                      <span className="font-mono">{k.ten}</span>: trùng tên với công cụ của server{' '}
                      <span className="font-mono">{k.trung_voi}</span> — bị bỏ qua
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )
        })}
      </div>

      {adding && <AddServerDrawer onClose={() => setAdding(false)} />}
    </>
  )
}

const PATH: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Bot, title: 'Mô hình AI', text: 'Chỉ thấy công cụ đang bật, không điền được mã sinh viên' },
  {
    icon: ShieldCheck,
    title: 'Backend trợ lý',
    text: 'Điền ma_sv từ tài khoản, chờ xác nhận nếu cần, ghi nhật ký',
  },
  { icon: Server, title: 'MCP server', text: 'Kiểm tra token OAuth sống 60 giây' },
  { icon: Database, title: 'Dữ liệu trường', text: 'QLSV giả lập và kho quy chế' },
]

/** Đường đi của một lượt gọi công cụ và chốt bảo vệ ở từng chặng. */
function CallPath() {
  return (
    <Card className="mb-4 p-4">
      <h2 className="mb-3 font-semibold text-navy">Một lượt gọi công cụ đi qua đâu</h2>
      <ol className="grid gap-3 md:grid-cols-4">
        {PATH.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="relative flex gap-3 rounded-xl bg-page p-3">
            <Icon size={20} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium text-navy">
                {i + 1}. {title}
              </p>
              <p className="text-xs text-slate-500">{text}</p>
            </div>
            {i < PATH.length - 1 && (
              <ChevronRight
                size={16}
                aria-hidden="true"
                className="absolute -right-3.5 top-1/2 z-10 hidden -translate-y-1/2 text-slate-500 md:block"
              />
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}

function AddServerDrawer({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [ten, setTen] = useState('')
  const [moTa, setMoTa] = useState('')
  const [diaChi, setDiaChi] = useState('http://127.0.0.1:9105/mcp')
  const [checkedAddress, setCheckedAddress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const check = useMutation({
    mutationFn: () =>
      api<McpCheckResult>('/api/admin/mcp-servers/check', {
        method: 'POST',
        json: { dia_chi: diaChi },
      }),
    onMutate: () => {
      setError(null)
      setCheckedAddress(null)
    },
    onSuccess: () => setCheckedAddress(diaChi),
    onError: (err) => setError(errorText(err, 'Không kiểm tra được kết nối.')),
  })

  const save = useMutation({
    mutationFn: () =>
      api<McpServerItem>('/api/admin/mcp-servers', {
        method: 'POST',
        json: { ten: ten.trim(), mo_ta: moTa.trim(), dia_chi: diaChi },
      }),
    onMutate: () => setError(null),
    onSuccess: (server) => {
      queryClient.setQueryData<McpServerItem[]>(KEY, (old) => [...(old ?? []), server])
      onClose()
    },
    onError: (err) => setError(errorText(err, 'Không lưu được server.')),
  })

  // Đổi địa chỉ sau khi kiểm tra -> phải kiểm tra lại mới được lưu
  const checked = checkedAddress !== null && checkedAddress === diaChi
  const preview = checked ? (check.data?.cong_cu ?? []) : []

  return (
    <Drawer title="Thêm MCP server" onClose={onClose} wide>
      <div className="space-y-4">
        <Field label="Tên (chữ thường không dấu, số, gạch dưới — vd thu_vien)">
          <input
            className={`${inputClass} w-full font-mono`}
            value={ten}
            onChange={(e) => setTen(e.target.value)}
            maxLength={50}
          />
        </Field>
        <Field label="Mô tả">
          <input
            className={`${inputClass} w-full`}
            value={moTa}
            onChange={(e) => setMoTa(e.target.value)}
            maxLength={255}
          />
        </Field>
        <Field label="Địa chỉ (chỉ http://127.0.0.1:<cổng>/mcp hoặc http://localhost:<cổng>/mcp)">
          <input
            className={`${inputClass} w-full font-mono`}
            value={diaChi}
            onChange={(e) => setDiaChi(e.target.value)}
            maxLength={255}
          />
        </Field>

        {error && (
          <p role="alert" className="rounded-xl bg-err-bg px-4 py-2 text-sm text-err">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            className={secondaryButton}
            disabled={check.isPending || !diaChi.trim()}
            onClick={() => check.mutate()}
          >
            {check.isPending && <LoaderCircle size={16} className="animate-spin" />}
            Kiểm tra kết nối
          </button>
          <button
            className={primaryButton}
            disabled={!checked || !ten.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending && <LoaderCircle size={16} className="animate-spin" />}
            Lưu
          </button>
        </div>

        {checked && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Kết nối được, server cung cấp {preview.length} công cụ. Sau khi lưu, các công cụ ở
              trạng thái <b>tắt</b> và cần xác nhận; hãy đọc mô tả rồi mới bật.
            </p>
            {preview.map((t) => {
              const hint = serverHint(t.chi_doc_theo_server)
              return (
                <Card key={t.ten} className="space-y-1 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-medium text-navy">{t.ten}</span>
                    {t.title && <span className="text-xs text-slate-600">{t.title}</span>}
                    {hint && <Badge className="bg-slate-100 text-slate-600">{hint}</Badge>}
                    {t.trung_ten_voi && (
                      <Badge className="bg-warn-bg text-warn">
                        Trùng tên với công cụ của server {t.trung_ten_voi} — sẽ bị bỏ qua
                      </Badge>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{t.mo_ta}</p>
                  <JsonBlock value={t.tham_so} />
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </Drawer>
  )
}
