import { useState } from 'react'
import { formatDecimal } from '../../lib/format'
import { semesterLabel } from '../../lib/overview'
import type { SemesterGpa } from '../../lib/studyStats'

const MAX = 4
const TICKS = [1, 2, 3, 4]

/**
 * Cột điểm trung bình từng học kỳ (thang 4), một chuỗi -> không chú giải. Đường đứt nét: mức tối
 * thiểu để tốt nghiệp. Nhãn số chỉ trên kỳ gần nhất; các kỳ khác xem khi rê chuột / Tab tới cột.
 * Bảng ẩn cho trình đọc màn hình.
 */
export function GpaChart({ data, minimum }: { data: SemesterGpa[]; minimum?: number }) {
  const [active, setActive] = useState<number | null>(null)
  const last = data.length - 1
  const pct = (v: number) => `${(Math.max(0, Math.min(MAX, v)) / MAX) * 100}%`

  return (
    <figure>
      {minimum != null && (
        <p className="mb-2 flex items-center justify-end gap-1.5 text-[11px] text-slate-500">
          <span
            className="inline-block w-5 border-t-2 border-dashed border-warn/70"
            aria-hidden="true"
          />
          Tối thiểu để tốt nghiệp: {formatDecimal(minimum, 2)}
        </p>
      )}
      <div className="flex gap-2">
        {/* Trục tung */}
        <div className="relative h-44 w-7 shrink-0 text-[11px] text-slate-500 tabular-nums">
          {[0, ...TICKS].map((t) => (
            <span
              key={t}
              className="absolute right-0 translate-y-1/2 leading-none"
              style={{ bottom: pct(t) }}
            >
              {formatDecimal(t, 0)}
            </span>
          ))}
        </div>
        {/* Vùng vẽ */}
        <div className="relative h-44 min-w-0 flex-1 border-b border-slate-300">
          {TICKS.map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t border-line"
              style={{ bottom: pct(t) }}
              aria-hidden="true"
            />
          ))}
          {minimum != null && (
            <div
              className="absolute inset-x-0 z-10 border-t-2 border-dashed border-warn/70"
              style={{ bottom: pct(minimum) }}
              aria-hidden="true"
            ></div>
          )}
          <div className="absolute inset-0 flex items-end justify-around gap-[2px] px-1">
            {data.map((s, i) => {
              // Nhãn số: kỳ gần nhất, kỳ đang rê chuột, và kỳ dưới mức tối thiểu (cần chú ý)
              const below = minimum != null && s.gpa < minimum
              const showLabel = i === last || i === active || below
              return (
                <button
                  key={s.hoc_ky}
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  aria-label={`${semesterLabel(s.hoc_ky)}: ${formatDecimal(s.gpa, 2)}, ${s.tin_chi} tín chỉ`}
                  className="group relative flex h-full max-w-16 flex-1 items-end justify-center outline-none"
                >
                  {showLabel && (
                    <span
                      className={`absolute z-20 -translate-y-1 whitespace-nowrap text-xs font-semibold tabular-nums ${below ? 'text-err' : 'text-navy'}`}
                      style={{ bottom: pct(s.gpa) }}
                    >
                      {formatDecimal(s.gpa, 2)}
                    </span>
                  )}
                  {i === active && (
                    <span className="pointer-events-none absolute bottom-full z-30 mb-1 whitespace-nowrap rounded-lg bg-navy px-2.5 py-1.5 text-left text-xs text-[#fff] shadow-lg">
                      <span className="block font-semibold">{semesterLabel(s.hoc_ky)}</span>
                      Điểm TB {formatDecimal(s.gpa, 2)} · {s.tin_chi} tín chỉ
                    </span>
                  )}
                  <span
                    className={`w-full max-w-10 rounded-t-[4px] transition-colors ${
                      i === active ? 'bg-primary-dark' : 'bg-primary'
                    } group-focus-visible:ring-2 group-focus-visible:ring-accent`}
                    // Điểm 0 vẫn có vạch 3px để không trông như thiếu dữ liệu
                    style={{ height: pct(s.gpa), minHeight: 3 }}
                  />
                </button>
              )
            })}
          </div>
        </div>
      </div>
      {/* Trục hoành */}
      <div className="ml-9 mt-1.5 flex justify-around gap-[2px] px-1 text-[11px] text-slate-500">
        {data.map((s) => (
          <span key={s.hoc_ky} className="max-w-16 flex-1 text-center leading-tight">
            {shortSemester(s.hoc_ky)}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>Điểm trung bình theo học kỳ (thang 4)</caption>
          <thead>
            <tr>
              <th>Học kỳ</th>
              <th>Điểm trung bình</th>
              <th>Tín chỉ</th>
            </tr>
          </thead>
          <tbody>
            {data.map((s) => (
              <tr key={s.hoc_ky}>
                <td>{semesterLabel(s.hoc_ky)}</td>
                <td>{formatDecimal(s.gpa, 2)}</td>
                <td>{s.tin_chi}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  )
}

/** "2025-2026-HK1" -> "HK1 25-26" (nhãn trục ngắn). */
function shortSemester(code: string): string {
  const m = /^(\d{4})-(\d{4})-(HK\d|HE)$/i.exec(code)
  return m ? `${m[3].toUpperCase()} ${m[1].slice(2)}-${m[2].slice(2)}` : code
}
