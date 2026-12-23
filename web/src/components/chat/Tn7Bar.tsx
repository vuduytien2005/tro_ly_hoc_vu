// Thanh "Buổi thử TN7" cho người điều phối (bật bằng ?tn7=1). Logic: web/src/lib/tn7.ts.
import { ClipboardList, Download, Play, Square, Trash2, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  TN7_LIMIT_S,
  TN7_RESULTS,
  TN7_TASKS,
  cancelTask,
  downloadTn7Csv,
  elapsedSeconds,
  finishTask,
  hasRecord,
  nextPerson,
  nextTask,
  normalizePerson,
  removeRecord,
  startTask,
  type Tn7Result,
  type Tn7State,
  type Tn7Task,
} from '../../lib/tn7'

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

const btn =
  'inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'

export function Tn7Bar({
  state,
  update,
}: {
  state: Tn7State
  update: (fn: (s: Tn7State) => Tn7State) => void
}) {
  const running = state.running
  const now = useNow(running != null)
  const [task, setTask] = useState<Tn7Task>(() => nextTask(state) ?? 'N1')
  const [finishing, setFinishing] = useState(false)
  const [result, setResult] = useState<Tn7Result>('dat')
  const [note, setNote] = useState('')
  const [personDraft, setPersonDraft] = useState<string | null>(null) // null = không đang sửa
  const [showRecords, setShowRecords] = useState(false)

  const mine = state.records.filter((r) => r.ma_nguoi === state.person)
  const elapsed = running ? elapsedSeconds(running, now) : 0
  const over = elapsed >= TN7_LIMIT_S

  function start() {
    if (hasRecord(state, state.person, task)) {
      const ok = window.confirm(
        `${state.person} đã có kết quả ${task}. Làm lại sẽ thay kết quả cũ khi bấm Xong. Tiếp tục?`,
      )
      if (!ok) return
    }
    update((s) => startTask(s, task, Date.now()))
  }

  function save() {
    const at = Date.now()
    update((s) => finishTask(s, result, note, at))
    setTask(nextTask(finishTask(state, result, note, at)) ?? task)
    setFinishing(false)
    setResult('dat')
    setNote('')
  }

  function commitPerson() {
    const code = normalizePerson(personDraft ?? state.person)
    setPersonDraft(null)
    if (!code || code === state.person) return
    update((s) => ({ ...s, person: code }))
    setTask(nextTask(state, code) ?? 'N1')
  }

  function nextParticipant() {
    const code = nextPerson(state.person)
    update((s) => ({ ...s, person: code }))
    setTask(nextTask(state, code) ?? 'N1')
  }

  return (
    <div
      className="border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-slate-700 print:hidden"
      aria-label="Buổi thử TN7 (người điều phối)"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
          <ClipboardList size={14} /> TN7
        </span>
        <label className="inline-flex items-center gap-1">
          Người
          <input
            value={personDraft ?? state.person}
            onChange={(e) => setPersonDraft(e.target.value)}
            onBlur={commitPerson}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            disabled={running != null}
            className="w-14 rounded border border-line bg-white px-1 py-0.5 uppercase"
            aria-label="Mã người tham gia"
          />
        </label>

        {running ? (
          <>
            <span className="inline-flex items-center gap-1 font-medium">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" aria-hidden />
              {running.task}
            </span>
            <span
              className={`tabular-nums ${over ? 'font-bold text-red-600' : ''}`}
              title="Thời gian từ lúc bấm Bắt đầu (tối đa 5 phút)"
            >
              {clock(elapsed)}
            </span>
            <span title="Số tin nhắn người tham gia đã gửi trong nhiệm vụ này">
              · {running.messages} tin nhắn
            </span>
            {!finishing && (
              <>
                <button type="button" className={btn} onClick={() => setFinishing(true)}>
                  <Square size={12} /> Xong
                </button>
                <button
                  type="button"
                  className={btn}
                  onClick={() => window.confirm('Hủy nhiệm vụ này, không ghi kết quả?') && update(cancelTask)}
                >
                  <X size={12} /> Hủy
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <label className="inline-flex items-center gap-1">
              Nhiệm vụ
              <select
                value={task}
                onChange={(e) => setTask(e.target.value as Tn7Task)}
                className="rounded border border-line bg-white px-1 py-0.5"
              >
                {TN7_TASKS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                    {hasRecord(state, state.person, t) ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={btn} onClick={start}>
              <Play size={12} /> Bắt đầu
            </button>
          </>
        )}

        <span className="ml-auto inline-flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="underline decoration-dotted"
            onClick={() => setShowRecords((v) => !v)}
            aria-expanded={showRecords}
          >
            {state.person}: {mine.length}/5 · tổng {state.records.length} dòng
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => downloadTn7Csv(state.records)}
            disabled={state.records.length === 0}
            title="Tải ghi_nhiem_vu.csv cho evaluation/run_tn7.py"
          >
            <Download size={12} /> CSV
          </button>
          <button type="button" className={btn} onClick={nextParticipant} disabled={running != null}>
            <UserPlus size={12} /> Người tiếp
          </button>
        </span>
      </div>

      {running && finishing && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span>Kết quả {running.task}:</span>
          {(Object.keys(TN7_RESULTS) as Tn7Result[]).map((r) => (
            <label key={r} className="inline-flex items-center gap-1">
              <input
                type="radio"
                name="tn7-result"
                checked={result === r}
                onChange={() => setResult(r)}
                className="accent-primary"
              />
              {TN7_RESULTS[r]}
            </label>
          ))}
          <input
            value={note}
            aria-label="Ghi chú"
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú (câu gõ khi trợ lý hiểu sai, chỗ bối rối…)"
            className="min-w-[14rem] flex-1 rounded border border-line bg-white px-2 py-0.5"
          />
          <button type="button" className={btn} onClick={save}>
            Lưu
          </button>
          <button type="button" className={btn} onClick={() => setFinishing(false)}>
            Quay lại
          </button>
        </div>
      )}

      {showRecords && (
        <table className="mt-1.5 w-full max-w-2xl text-left">
          <thead className="text-slate-500">
            <tr>
              <th className="pr-2 font-normal">Nhiệm vụ</th>
              <th className="pr-2 font-normal">Kết quả</th>
              <th className="pr-2 font-normal">Thời gian</th>
              <th className="pr-2 font-normal">Tin nhắn</th>
              <th className="pr-2 font-normal">Ghi chú</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {mine.length === 0 && (
              <tr>
                <td colSpan={6} className="text-slate-500">
                  {state.person} chưa có kết quả nào.
                </td>
              </tr>
            )}
            {[...mine]
              .sort((a, b) => a.nhiem_vu.localeCompare(b.nhiem_vu))
              .map((r) => (
                <tr key={r.nhiem_vu}>
                  <td className="pr-2">{r.nhiem_vu}</td>
                  <td className="pr-2">{TN7_RESULTS[r.ket_qua]}</td>
                  <td className="pr-2 tabular-nums">{clock(r.thoi_gian_s)}</td>
                  <td className="pr-2">{r.so_tin_nhan}</td>
                  <td className="pr-2">{r.ghi_chu}</td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Xóa kết quả ${r.nhiem_vu}`}
                      className="text-slate-400 hover:text-red-600"
                      onClick={() =>
                        window.confirm(`Xóa kết quả ${state.person} ${r.nhiem_vu}?`) &&
                        update((s) => removeRecord(s, state.person, r.nhiem_vu))
                      }
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
