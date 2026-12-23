import { downstream, flowCaption, FLOW_SERVERS, type FlowState } from '../../lib/flow'

/**
 * Sơ đồ luồng trực tiếp (chế độ trình bày): Sinh viên ↔ assistant_api ↔ LLM, assistant_api →
 * MCP server → qlsv_api / kho RAG. Cạnh đang chạy sáng lên theo sự kiện SSE (lib/flow.ts).
 */
const W = 336
const GAP = 6
const BOX_H = 30

interface Box {
  x: number
  y: number
  w: number
  label: string
}

const TOP: Record<'sv' | 'api' | 'llm', Box> = {
  sv: { x: 6, y: 8, w: 92, label: 'Sinh viên' },
  api: { x: 122, y: 8, w: 92, label: 'assistant_api' },
  llm: { x: 238, y: 8, w: 92, label: 'LLM' },
}
const SERVER_Y = 92
const BOTTOM_Y = 168
const BOTTOM: Record<'qlsv' | 'rag', Box> = {
  qlsv: { x: 30, y: BOTTOM_Y, w: 150, label: 'qlsv_api (CSDL trường)' },
  rag: { x: 196, y: BOTTOM_Y, w: 134, label: 'RAG: Chroma + BM25' },
}

const mid = (b: Box) => b.x + b.w / 2

function serverBoxes(state: FlowState): Box[] {
  const extra = [...state.used, state.server].filter(
    (s): s is string => !!s && !(FLOW_SERVERS as readonly string[]).includes(s),
  )
  const names = [...FLOW_SERVERS, ...new Set(extra)]
  const w = (W - GAP * (names.length + 1)) / names.length
  return names.map((label, i) => ({ x: GAP + i * (w + GAP), y: SERVER_Y, w, label }))
}

export function FlowDiagram({ state }: { state: FlowState }) {
  const servers = serverBoxes(state)
  const active = servers.find((b) => b.label === state.server) ?? null
  const p = state.phase
  const on = {
    svApi: p === 'thinking' || p === 'answering' || p === 'waiting',
    apiLlm: p === 'thinking' || p === 'answering' || p === 'verifying',
  }
  const below = active ? BOTTOM[downstream(active.label)] : null

  return (
    <div className="border-b border-line bg-white px-2 pb-2 pt-1">
      <svg viewBox={`0 0 ${W} 206`} className="w-full" role="img" aria-label="Sơ đồ luồng Agent">
        {/* Cạnh tĩnh */}
        <Edge x1={TOP.sv.x + TOP.sv.w} y1={23} x2={TOP.api.x} y2={23} on={on.svApi} />
        <Edge x1={TOP.api.x + TOP.api.w} y1={23} x2={TOP.llm.x} y2={23} on={on.apiLlm} />
        {servers.map((b) => (
          <Edge key={b.label} x1={mid(TOP.api)} y1={8 + BOX_H} x2={mid(b)} y2={SERVER_Y} on={b === active} />
        ))}
        {active && below && (
          <Edge x1={mid(active)} y1={SERVER_Y + BOX_H} x2={mid(below)} y2={BOTTOM_Y} on />
        )}
        {active && state.tool && (
          <text
            x={W / 2}
            y={SERVER_Y - 8}
            textAnchor="middle"
            // Viền trắng quanh chữ để không lẫn với các đường nối phía sau
            style={{ paintOrder: 'stroke', stroke: 'white', strokeWidth: 4, strokeLinejoin: 'round' }}
            className="fill-amber-700 text-[9px] font-mono"
          >
            🔑 mcp:tool:{state.tool}
          </text>
        )}

        {/* Nút */}
        <Node box={TOP.sv} tone={p === 'waiting' ? 'wait' : on.svApi ? 'on' : 'off'} />
        <Node box={TOP.api} tone={p === 'error' ? 'err' : p === 'idle' ? 'off' : 'on'} />
        <Node box={TOP.llm} tone={on.apiLlm ? 'on' : 'off'} />
        {servers.map((b) => (
          <Node key={b.label} box={b} small tone={b === active ? 'on' : state.used.includes(b.label) ? 'used' : 'off'} />
        ))}
        <Node box={BOTTOM.qlsv} tone={below === BOTTOM.qlsv ? 'on' : 'off'} />
        <Node box={BOTTOM.rag} tone={below === BOTTOM.rag ? 'on' : 'off'} />
        <text x={6} y={SERVER_Y - 8} className="fill-slate-400 text-[9px]">
          MCP server
        </text>
      </svg>
      <p className={`px-1 text-xs ${p === 'waiting' ? 'font-medium text-amber-800' : p === 'error' ? 'text-err' : 'text-slate-600'}`} aria-live="polite">
        {flowCaption(state)}
      </p>
    </div>
  )
}

function Edge({ x1, y1, x2, y2, on }: { x1: number; y1: number; x2: number; y2: number; on: boolean }) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      strokeWidth={on ? 2.5 : 1}
      strokeDasharray={on ? '6 4' : undefined}
      className={on ? 'flow-active stroke-primary' : 'stroke-slate-300'}
    />
  )
}

const TONES = {
  off: 'fill-white stroke-slate-300',
  on: 'fill-green-50 stroke-primary',
  used: 'fill-emerald-50 stroke-emerald-600',
  wait: 'fill-amber-50 stroke-amber-500',
  err: 'fill-red-50 stroke-red-600',
} as const

function Node({ box, tone, small }: { box: Box; tone: keyof typeof TONES; small?: boolean }) {
  return (
    <g>
      <rect x={box.x} y={box.y} width={box.w} height={BOX_H} rx={6} strokeWidth={tone === 'off' ? 1 : 2} className={TONES[tone]} />
      <text
        x={mid(box)}
        y={box.y + BOX_H / 2 + 3.5}
        textAnchor="middle"
        className={`${small ? 'text-[9px] font-mono' : 'text-[11px] font-medium'} ${tone === 'off' ? 'fill-slate-500' : 'fill-slate-800'}`}
      >
        {box.label}
      </text>
    </g>
  )
}
