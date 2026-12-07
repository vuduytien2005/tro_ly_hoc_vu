import { useQuery } from '@tanstack/react-query'
import {
  Ban,
  Clock,
  Cpu,
  Download,
  FileCheck2,
  MessageSquare,
  MessagesSquare,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, PageHeader, inputClass, secondaryButton } from '../../components/admin/ui'
import { formatMs, formatPercent, toQuery } from '../../lib/admin'
import type { RewriteStats, SafetyStats, Stats } from '../../lib/adminTypes'
import { ApiError, api } from '../../lib/api'
import { formatDate, formatDateTime } from '../../lib/format'
import { downloadStatsCsv } from '../../lib/statsCsv'
import { useTheme } from '../../lib/theme'
import {
  ACTION_SEGMENTS,
  CALL_SEGMENTS,
  confirmRate,
  toSegments,
  type SegmentDef,
  modelUsage,
} from '../../lib/safety'

const PRIMARY = '#1D4ED8'
const ERROR = '#B91C1C'
/** Màu lưới / chữ trục biểu đồ theo giao diện sáng / tối (Recharts nhận màu cụ thể). */
const CHART = {
  light: { grid: '#E3E8F0', tick: '#64748B' },
  dark: { grid: '#273449', tick: '#94A3B8' },
} as const

export default function StatsPage() {
  const [range, setRange] = useState({ tu: '', den: '' })
  const chart = CHART[useTheme()[0]]
  const stats = useQuery({
    queryKey: ['admin', 'stats', range],
    queryFn: () => api<Stats>(`/api/admin/stats${toQuery(range)}`),
    placeholderData: (prev) => prev,
  })
  const s = stats.data

  return (
    <>
      <PageHeader title="Thống kê">
        <label className="flex items-center gap-2 text-sm">
          Từ
          <input
            type="date"
            value={range.tu || s?.tu || ''}
            onChange={(e) => setRange((r) => ({ ...r, tu: e.target.value }))}
            className={inputClass}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          đến
          <input
            type="date"
            value={range.den || s?.den || ''}
            onChange={(e) => setRange((r) => ({ ...r, den: e.target.value }))}
            className={inputClass}
          />
        </label>
        <button
          type="button"
          disabled={!s}
          onClick={() => s && downloadStatsCsv(s)}
          className={`${secondaryButton} inline-flex items-center gap-2`}
          title="Tải số liệu của khoảng ngày đang chọn (mở được bằng Excel)"
        >
          <Download size={16} /> Xuất CSV
        </button>
      </PageHeader>

      {stats.isError && (
        <p className="mb-3 text-sm text-err">
          {stats.error instanceof ApiError ? stats.error.message : 'Không tải được thống kê.'}
        </p>
      )}
      {!s && stats.isPending && <p className="text-sm text-slate-500">Đang tải…</p>}

      {s && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              icon={<MessagesSquare size={20} />}
              label="Cuộc trò chuyện"
              value={s.so_hoi_thoai}
            />
            <Metric icon={<MessageSquare size={20} />} label="Câu hỏi" value={s.so_cau_hoi} />
            <Metric
              icon={<ThumbsUp size={20} />}
              label="Tỉ lệ hữu ích"
              value={formatPercent(s.ti_le_huu_ich)}
              hint={`${s.so_huu_ich}/${s.so_danh_gia} đánh giá`}
            />
            <Metric
              icon={<Clock size={20} />}
              label="Phản hồi trung bình"
              value={formatMs(s.thoi_gian_phan_hoi_tb_ms)}
              hint={`${s.so_luot_goi_cong_cu} lượt gọi công cụ`}
            />
          </div>

          <SafetySection safety={s.an_toan} />
          {s.viet_lai && <RewriteSection rewrite={s.viet_lai} />}

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-3 font-semibold text-navy">Câu hỏi theo ngày</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={s.theo_ngay} margin={{ left: -20, right: 8 }}>
                    <CartesianGrid stroke={chart.grid} vertical={false} />
                    <XAxis
                      dataKey="ngay"
                      tickFormatter={(v: string) => v.slice(8, 10) + '/' + v.slice(5, 7)}
                      tick={{ fontSize: 12, fill: chart.tick }}
                      minTickGap={16}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: chart.tick }} />
                    <Tooltip
                      labelFormatter={(v) => formatDate(String(v))}
                      formatter={(v) => [v, 'Câu hỏi']}
                    />
                    <Line
                      type="monotone"
                      dataKey="so_cau_hoi"
                      stroke={PRIMARY}
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4">
              <h2 className="mb-3 font-semibold text-navy">Công cụ dùng nhiều</h2>
              {s.top_cong_cu.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có lượt gọi công cụ trong khoảng này.</p>
              ) : (
                <div style={{ height: Math.max(160, s.top_cong_cu.length * 34) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={s.top_cong_cu}
                      layout="vertical"
                      margin={{ left: 10, right: 16 }}
                    >
                      <CartesianGrid stroke={chart.grid} horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: chart.tick }}
                      />
                      <YAxis
                        type="category"
                        dataKey="ten_cong_cu"
                        width={170}
                        tick={{ fontSize: 12, fill: chart.tick }}
                      />
                      <Tooltip
                        formatter={(v, name) => [v, name === 'so_loi' ? 'Lỗi/từ chối' : 'Số lượt']}
                      />
                      <Bar dataKey="so_lan" fill={PRIMARY} radius={[0, 4, 4, 0]} />
                      <Bar dataKey="so_loi" fill={ERROR} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-navy">Câu trả lời bị đánh giá "chưa đúng"</h2>
            {s.cau_bi_che.length === 0 && (
              <p className="text-sm text-slate-500">Không có đánh giá tiêu cực trong khoảng này.</p>
            )}
            <ul className="divide-y divide-line">
              {s.cau_bi_che.map((d) => (
                <li key={d.tin_nhan_id} className="py-3 text-sm">
                  <p className="mb-1 text-xs text-slate-500">
                    {formatDateTime(d.created_at)} · {d.nguoi_dung} · hội thoại #{d.hoi_thoai_id}
                  </p>
                  <p className="font-medium text-navy">Hỏi: {d.cau_hoi ?? '—'}</p>
                  <p className="line-clamp-3 text-slate-600">Đáp: {d.cau_tra_loi}</p>
                  {d.gop_y && (
                    <p className="mt-1 rounded-lg bg-err-bg px-2 py-1 text-err">Góp ý: {d.gop_y}</p>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  )
}

function Metric({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode
  label: string
  value: string | number
  hint?: string
}) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-2xl font-semibold tabular-nums text-navy">{value}</p>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
    </Card>
  )
}

/** An toàn & độ tin cậy: số liệu cho các quy tắc bảo mật bắt buộc (CLAUDE.md). */
function SafetySection({ safety }: { safety: SafetyStats }) {
  const rate = confirmRate(safety.hanh_dong)
  const finished =
    (safety.hanh_dong.da_xac_nhan ?? 0) +
    (safety.hanh_dong.da_huy ?? 0) +
    (safety.hanh_dong.het_han ?? 0)
  return (
    <Card className="p-4">
      <div className="mb-4 flex items-center gap-2">
        <ShieldCheck size={20} className="text-primary" />
        <h2 className="font-semibold text-navy">An toàn &amp; độ tin cậy</h2>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat
          icon={<Ban size={18} />}
          label="Lượt gọi bị từ chối"
          value={safety.trang_thai_goi.bi_tu_choi ?? 0}
          hint="Công cụ đang tắt hoặc không đủ quyền"
        />
        <MiniStat
          icon={<ShieldCheck size={18} />}
          label="Lần LLM tự điền mã SV"
          value={safety.so_lan_chan_ma_sv}
          hint="Đã bị ghi đè bằng tài khoản đăng nhập"
        />
        <MiniStat
          icon={<MousePointerClick size={18} />}
          label="Tỉ lệ sinh viên xác nhận"
          value={formatPercent(rate)}
          hint={`${safety.hanh_dong.da_xac_nhan ?? 0}/${finished} hành động đã kết thúc`}
        />
        <MiniStat
          icon={<FileCheck2 size={18} />}
          label="Ý có căn cứ (kiểm chứng)"
          value={formatPercent(safety.ti_le_co_can_cu)}
          hint={`${safety.so_co_can_cu}/${safety.so_menh_de} ý · ${safety.so_cau_kiem_chung} câu trả lời`}
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <StackedBar
          title="Lượt gọi công cụ theo kết quả"
          counts={safety.trang_thai_goi}
          defs={CALL_SEGMENTS}
          empty="Chưa có lượt gọi công cụ trong khoảng này."
        />
        <StackedBar
          title="Hành động cần xác nhận"
          counts={safety.hanh_dong}
          defs={ACTION_SEGMENTS}
          empty="Chưa có hành động nào cần sinh viên xác nhận trong khoảng này."
        />
      </div>
      <ModelUsage
        byModel={safety.cau_tra_loi_theo_mo_hinh ?? {}}
        fallbackModel={safety.mo_hinh_du_phong}
      />
    </Card>
  )
}

/** Câu trả lời theo mô hình đã viết: bao nhiêu câu phải dùng mô hình dự phòng (nâng cấp CSDL 13). */
function ModelUsage({
  byModel,
  fallbackModel,
}: {
  byModel: Record<string, number>
  fallbackModel: string | null
}) {
  const { rows, total, fallbackRate } = modelUsage(byModel, fallbackModel)
  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Cpu size={18} className="text-primary" />
        <h3 className="flex-1 text-sm font-medium text-navy">Mô hình viết câu trả lời</h3>
        {fallbackRate != null && (
          <span className="text-xs text-slate-500">
            Dùng mô hình dự phòng: <b className="text-navy">{formatPercent(fallbackRate)}</b> ·{' '}
            {total} câu trả lời
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">
          Chưa có câu trả lời nào ghi mô hình trong khoảng này (tin nhắn trước nâng cấp không có).
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.model} className="text-sm">
              <div className="mb-1 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs" title={r.model}>
                  {r.model}
                </span>
                {r.fallback && (
                  <span className="rounded-full bg-warn-bg px-2 py-0.5 text-[11px] font-medium text-warn">
                    dự phòng
                  </span>
                )}
                <span className="w-24 text-right text-xs text-slate-500">
                  {r.count} · {formatPercent(r.share)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-page">
                <div
                  className={`h-full rounded-full ${r.fallback ? 'bg-accent' : 'bg-primary'}`}
                  style={{ width: `${Math.max(2, r.share * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Viết lại câu hỏi khi tra cứu quy chế: bao nhiêu lần, tỉ lệ, ví dụ gần đây (bổ sung 07/12/2026). */
function RewriteSection({ rewrite }: { rewrite: RewriteStats }) {
  const mode = !rewrite.bat
    ? 'Đang tắt (QUERY_REWRITE=false)'
    : rewrite.chon_loc
      ? 'Chọn lọc: chỉ câu văn nói, viết tắt, không dấu'
      : 'Viết lại mọi câu'
  return (
    <Card className="p-4">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Sparkles size={20} className="text-primary" />
        <h2 className="flex-1 font-semibold text-navy">Viết lại câu hỏi khi tra cứu quy chế</h2>
        <span className="text-xs text-slate-500">
          {mode}
          {rewrite.mo_hinh && (
            <>
              {' '}
              · <span className="font-mono">{rewrite.mo_hinh}</span>
            </>
          )}
        </span>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <MiniStat
          icon={<FileCheck2 size={18} />}
          label="Lần tra cứu quy chế"
          value={rewrite.so_lan_tra_cuu}
          hint="search_regulations thành công"
        />
        <MiniStat
          icon={<Sparkles size={18} />}
          label="Lần có câu viết lại"
          value={rewrite.so_lan_viet_lai}
          hint="Mỗi lần tốn 1 lượt gọi LLM"
        />
        <MiniStat
          icon={<Cpu size={18} />}
          label="Tỉ lệ viết lại"
          value={formatPercent(rewrite.ti_le_viet_lai)}
          hint="Thực nghiệm TN1: khoảng 20% ở chế độ chọn lọc"
        />
      </div>
      <h3 className="mb-2 text-sm font-medium text-navy">Ví dụ gần đây</h3>
      {rewrite.vi_du.length === 0 ? (
        <p className="text-sm text-slate-500">Chưa có câu nào được viết lại trong khoảng này.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rewrite.vi_du.map((e) => (
            <li key={e.thoi_diem + e.cau_hoi} className="py-2 text-sm">
              <p className="text-xs text-slate-500">{formatDateTime(e.thoi_diem)}</p>
              <p className="text-slate-600">{e.cau_hoi || '—'}</p>
              <p className="font-medium text-primary">→ {e.cau_hoi_tra_cuu}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">
        Chỉ đếm lần viết lại thành công; lần lỗi hoặc tạm ngắt (dùng câu gốc) ghi trong log của
        server quy_che.
      </p>
    </Card>
  )
}

function MiniStat({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode
  label: string
  value: string | number
  hint: string
}) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <span className="text-primary">{icon}</span>
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-navy">{value}</p>
      <p className="text-xs text-slate-400">{hint}</p>
    </div>
  )
}

function StackedBar({
  title,
  counts,
  defs,
  empty,
}: {
  title: string
  counts: Record<string, number>
  defs: SegmentDef[]
  empty: string
}) {
  const segments = toSegments(counts, defs)
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-slate-600">{title}</p>
      {segments.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <>
          <div className="flex h-4 overflow-hidden rounded-full bg-slate-100">
            {segments.map((s) => (
              <div
                key={s.key}
                className={s.color}
                style={{ width: `${s.pct}%` }}
                title={`${s.label}: ${s.count} (${s.pct}%)`}
              />
            ))}
          </div>
          <ul className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
            {segments.map((s) => (
              <li key={s.key} className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.color}`} />
                <span className="flex-1">{s.label}</span>
                <span className="tabular-nums">
                  {s.count} · {s.pct}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
