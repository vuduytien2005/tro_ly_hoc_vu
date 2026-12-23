import { useMutation } from '@tanstack/react-query'
import { Columns3, LoaderCircle, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  Badge,
  Card,
  FilterChip,
  PageHeader,
  Switch,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../../components/admin/ui'
import type { RagHit, RagSearchResult } from '../../lib/adminTypes'
import { ApiError, api } from '../../lib/api'
import {
  COMPARE_CONFIGS,
  SAMPLE_QUESTIONS,
  SOURCE_LABELS,
  appearances,
  highlight,
  hitSource,
  rankWidth,
  rrfFormula,
  type HitSource,
} from '../../lib/retrieval'

const COHORTS = ['K20', 'K21', 'K22', 'K23', 'K24', 'K25']

const TOGGLES = [
  { key: 'use_vector', label: 'Vector (ngữ nghĩa)' },
  { key: 'use_keyword', label: 'Từ khóa (BM25)' },
  { key: 'use_version_filter', label: 'Lọc phiên bản theo khóa' },
  { key: 'use_rerank', label: 'Rerank (cross-encoder)' },
  { key: 'use_query_rewrite', label: 'Viết lại câu hỏi (LLM)' },
] as const

type ToggleKey = (typeof TOGGLES)[number]['key']

/** Gọi đúng bộ truy xuất mà trợ lý dùng, bật/tắt từng thành phần để so sánh (minh họa Chương 4). */
export default function RetrievalPage() {
  const [question, setQuestion] = useState('')
  const [cohort, setCohort] = useState('K22')
  const [topK, setTopK] = useState(5)
  const [toggles, setToggles] = useState<Record<ToggleKey, boolean>>({
    use_vector: true,
    use_keyword: true,
    use_version_filter: true,
    use_rerank: false,
    use_query_rewrite: true,
  })

  const search = useMutation({
    mutationFn: () =>
      api<RagSearchResult>('/api/admin/rag/search', {
        method: 'POST',
        json: { cau_hoi: question.trim(), ma_khoa: cohort, top_k: topK, ...toggles },
      }),
  })

  // Tắt viết lại câu hỏi và rerank: so đúng hai nhánh truy xuất, không tốn lượt gọi mô hình AI
  const compare = useMutation({
    mutationFn: () =>
      Promise.all(
        COMPARE_CONFIGS.map(({ use_vector, use_keyword }) =>
          api<RagSearchResult>('/api/admin/rag/search', {
            method: 'POST',
            json: {
              cau_hoi: question.trim(),
              ma_khoa: cohort,
              top_k: topK,
              use_version_filter: toggles.use_version_filter,
              use_rerank: false,
              use_query_rewrite: false,
              use_vector,
              use_keyword,
            },
          }),
        ),
      ),
  })
  // Câu hỏi của kết quả đang hiện (ô nhập có thể đã bị sửa sau khi tìm)
  const [asked, setAsked] = useState('')
  const tooShort = question.trim().length < 2
  const noBranch = !toggles.use_vector && !toggles.use_keyword
  const busy = search.isPending || compare.isPending

  function submit(e: FormEvent) {
    e.preventDefault()
    if (tooShort || noBranch || busy) return
    setAsked(question.trim())
    compare.reset()
    search.mutate()
  }

  const result = search.data
  const failure = search.error ?? compare.error

  return (
    <>
      <PageHeader title="Thử truy xuất" />
      <Card className="mb-5 p-4">
        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ví dụ: học lại học phần bị điểm F như thế nào?"
              className={`${inputClass} flex-1`}
              aria-label="Câu hỏi"
            />
            <select
              value={cohort}
              onChange={(e) => setCohort(e.target.value)}
              className={inputClass}
              aria-label="Khóa"
            >
              {COHORTS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <select
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className={inputClass}
              aria-label="Số đoạn"
            >
              {[3, 5, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} đoạn
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy || tooShort || noBranch} className={primaryButton}>
              {search.isPending ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Search size={16} />
              )}
              Tìm
            </button>
            <button
              type="button"
              disabled={busy || tooShort}
              onClick={() => {
                setAsked(question.trim())
                search.reset()
                compare.mutate()
              }}
              title="Cùng câu hỏi, đặt cạnh nhau: chỉ vector, chỉ từ khóa, kết hợp"
              className={secondaryButton}
            >
              {compare.isPending ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Columns3 size={16} />
              )}
              So sánh 3 cách
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500">Câu mẫu:</span>
            {SAMPLE_QUESTIONS.map((q) => (
              <FilterChip
                key={q}
                label={q}
                active={question === q}
                onClick={() => setQuestion(q)}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {TOGGLES.map((t) => (
              <label key={t.key} className="flex items-center gap-2 text-sm">
                <Switch
                  checked={toggles[t.key]}
                  label={t.label}
                  onChange={(v) => setToggles((s) => ({ ...s, [t.key]: v }))}
                />
                {t.label}
              </label>
            ))}
          </div>
          {noBranch && (
            <p role="alert" className="text-sm text-err">
              Cần bật ít nhất một trong hai nhánh: vector hoặc từ khóa.
            </p>
          )}
        </form>
      </Card>

      {failure && (
        <p role="alert" className="mb-3 rounded-xl bg-err-bg px-4 py-2 text-sm text-err">
          {failure instanceof ApiError ? failure.message : 'Không truy xuất được.'}
        </p>
      )}

      {result && (
        <>
          {result.cau_hoi_tra_cuu && (
            <p className="mb-2 text-sm text-slate-600">
              Câu đã viết lại để tra cứu:{' '}
              <span className="font-medium text-navy">“{result.cau_hoi_tra_cuu}”</span>
            </p>
          )}
          <p className="mb-3 text-sm text-slate-500">
            {result.doan.length} đoạn · {result.thoi_gian_ms} ms
            {result.ghi_chu.map((n) => (
              <span key={n} className="ml-2 text-warn">
                · {n}
              </span>
            ))}
          </p>
          {result.doan.length === 0 && (
            <Card className="p-6 text-sm text-slate-500">
              Không tìm thấy đoạn nào phù hợp với cấu hình này.
            </Card>
          )}
          {result.doan.length > 0 && <SourceSummary hits={result.doan} />}
          <div className="space-y-3">
            {result.doan.map((d) => (
              <HitCard key={d.doan_id} hit={d} queries={[asked, result.cau_hoi_tra_cuu]} />
            ))}
          </div>
        </>
      )}

      {compare.data && <Comparison results={compare.data} question={asked} />}
    </>
  )
}

const SOURCE_CLASS: Record<HitSource, string> = {
  ca_hai: 'bg-ok-bg text-ok',
  vector: 'bg-primary/10 text-primary',
  tu_khoa: 'bg-warn-bg text-warn',
}

function SourceSummary({ hits }: { hits: RagHit[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {(Object.keys(SOURCE_LABELS) as HitSource[]).map((key) => {
        const n = hits.filter((h) => hitSource(h) === key).length
        return n > 0 ? (
          <Badge key={key} className={SOURCE_CLASS[key]}>
            {SOURCE_LABELS[key]}: {n}
          </Badge>
        ) : null
      })}
    </div>
  )
}

function where(d: RagHit): string {
  return [d.dieu, d.khoan, d.trang != null ? `trang ${d.trang}` : null].filter(Boolean).join(' · ')
}

function HitCard({ hit: d, queries }: { hit: RagHit; queries: (string | null)[] }) {
  const [open, setOpen] = useState(false)
  const formula = rrfFormula(d)
  const source = hitSource(d)
  const reranked = d.diem_rerank != null
  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-primary/10 text-xs font-semibold text-primary">
          {d.so}
        </span>
        <span className="font-medium text-navy">
          {d.van_ban} ({d.phien_ban})
        </span>
        <span className="text-slate-500">{where(d)}</span>
        <Badge className={SOURCE_CLASS[source]}>{SOURCE_LABELS[source]}</Badge>
      </div>
      <div className="mb-3 grid gap-3 rounded-xl bg-page p-3 text-xs sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <RankBar label="Vector (ngữ nghĩa)" rank={d.hang_vector} />
        <RankBar label="Từ khóa (BM25)" rank={d.hang_tu_khoa} />
        <div className="sm:text-right">
          <p className="text-slate-500">{reranked ? 'Điểm rerank' : 'Điểm RRF'}</p>
          <p className="text-base font-semibold tabular-nums text-navy">
            {d.diem.toFixed(4).replace('.', ',')}
          </p>
        </div>
        <p className="text-slate-500 sm:col-span-3">
          {formula
            ? `Cách tính: ${formula}`
            : reranked
              ? 'Thứ tự do cross-encoder chấm lại, không còn là điểm RRF.'
              : 'Điểm cộng từ nhiều danh sách (câu gốc và câu viết lại); hạng ở trên là hạng tốt nhất.'}
        </p>
      </div>
      <p
        className={`whitespace-pre-wrap text-sm leading-relaxed text-slate-700 ${open ? '' : 'line-clamp-6'}`}
      >
        <Highlighted text={d.noi_dung} queries={queries} />
      </p>
      {d.noi_dung.length > 400 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-2 text-sm font-medium text-primary hover:underline"
        >
          {open ? 'Thu gọn' : 'Xem cả đoạn'}
        </button>
      )}
    </Card>
  )
}

function Highlighted({ text, queries }: { text: string; queries: (string | null)[] }) {
  return highlight(text, queries).map((s, i) =>
    s.hit ? (
      <mark key={i} className="rounded bg-accent/30 px-0.5 text-inherit">
        {s.text}
      </mark>
    ) : (
      s.text
    ),
  )
}

function RankBar({ label, rank }: { label: string; rank: number | null }) {
  return (
    <div>
      <p className="mb-1 flex justify-between text-slate-500">
        <span>{label}</span>
        <b className="tabular-nums text-navy">{rank == null ? 'không có' : `hạng ${rank}`}</b>
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${rankWidth(rank)}%` }} />
      </div>
    </div>
  )
}

/** Ba cấu hình cạnh nhau. Đoạn chỉ một cấu hình tìm ra được đánh dấu để thấy hai nhánh bù nhau. */
function Comparison({ results, question }: { results: RagSearchResult[]; question: string }) {
  const seen = appearances(results.map((r) => r.doan))
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">
        Cùng một câu hỏi, không viết lại câu và không rerank. Viền cam = đoạn chỉ có ở một cột
        (trong số đoạn đang lấy).
      </p>
      <div className="grid gap-4 lg:grid-cols-3">
        {COMPARE_CONFIGS.map((config, i) => {
          const r = results[i]
          return (
            <section key={config.key} aria-label={config.label}>
              <h2 className="mb-2 flex items-baseline justify-between font-semibold text-navy">
                {config.label}
                <span className="text-xs font-normal tabular-nums text-slate-500">
                  {r.thoi_gian_ms} ms
                </span>
              </h2>
              <ol className="space-y-2">
                {r.doan.map((d) => {
                  const only = seen.get(d.doan_id) === 1
                  return (
                    <li
                      key={d.doan_id}
                      className={`rounded-xl border bg-white p-3 text-sm ${only ? 'border-warn' : 'border-line'}`}
                    >
                      <p className="font-medium text-navy">
                        {d.so}. {where(d) || d.van_ban}
                      </p>
                      <p className="text-xs text-slate-500">
                        {d.van_ban} ({d.phien_ban})
                      </p>
                      <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-700">
                        <Highlighted text={d.noi_dung} queries={[question]} />
                      </p>
                      {only && (
                        <p className="mt-1 text-xs font-medium text-warn">Chỉ có ở cột này</p>
                      )}
                    </li>
                  )
                })}
                {r.doan.length === 0 && (
                  <li className="text-sm text-slate-500">Không tìm thấy đoạn nào.</li>
                )}
              </ol>
            </section>
          )
        })}
      </div>
    </>
  )
}
