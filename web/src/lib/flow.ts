// Sơ đồ luồng trực tiếp (chế độ trình bày): trạng thái suy ra từ các sự kiện SSE của Agent.
// Hàm thuần để test được; ChatPage giữ state bằng useReducer và chuyển cho FlowDiagram.
import type { TraceGroup } from './presentation'
import type { AgentEvent } from './types'

export const FLOW_SERVERS = ['dao_tao', 'ctsv', 'tai_chinh', 'quy_che', 'thu_vien'] as const

export type FlowPhase = 'idle' | 'thinking' | 'tool' | 'answering' | 'verifying' | 'waiting' | 'error'

export interface FlowState {
  phase: FlowPhase
  /** MCP server đang được gọi (null = không gọi / backend cũ không gửi tên server). */
  server: string | null
  tool: string | null
  /** Các server đã gọi trong câu hỏi hiện tại (giữ lại sau khi xong để hội đồng xem). */
  used: string[]
  /** Lượt này đã tạo thẻ chờ xác nhận -> kết thúc thì quay về 'waiting' (LLM thường viết tiếp
   *  "em bấm Xác nhận nhé" sau khi tạo thẻ). */
  awaitingConfirm: boolean
}

/** `wait`: chờ sinh viên xác nhận khi PHÁT LẠI từ nhật ký (luồng trực tiếp dùng pending_action). */
export type FlowAction = { type: 'start' } | { type: 'reset' } | { type: 'wait' } | AgentEvent

export const initialFlow: FlowState = {
  phase: 'idle',
  server: null,
  tool: null,
  used: [],
  awaitingConfirm: false,
}

/**
 * Các ô MCP server vẽ trên sơ đồ: đúng những server trợ lý đang biết (/health), nên server Thư viện
 * chỉ hiện ra sau khi quản trị viên thêm nó. Chưa có /health thì dùng danh sách mặc định; server
 * đã gọi trong câu hỏi (vd phát lại nhật ký cũ) luôn được vẽ.
 */
export function flowServers(state: FlowState, known?: string[]): string[] {
  const order = FLOW_SERVERS as readonly string[]
  const base = known?.length
    ? [...order.filter((s) => known.includes(s)), ...known.filter((s) => !order.includes(s))]
    : [...order]
  const called = [...state.used, state.server].filter((s): s is string => !!s)
  return [...new Set([...base, ...called])]
}

/** Server gọi tiếp xuống đâu: quy_che tìm trong kho RAG, các server khác gọi qlsv_api. */
export function downstream(server: string): 'qlsv' | 'rag' {
  return server === 'quy_che' ? 'rag' : 'qlsv'
}

export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  if ('type' in action) {
    if (action.type === 'start') return { ...initialFlow, phase: 'thinking' }
    if (action.type === 'wait')
      return { ...state, server: null, tool: null, phase: 'waiting', awaitingConfirm: true }
    return initialFlow
  }
  // Sự kiện trễ (sau done / sau khi hủy) không làm sáng lại sơ đồ
  if (state.phase === 'idle') return state
  const calm = { ...state, server: null, tool: null }
  switch (action.event) {
    case 'tool_start': {
      const server = action.data.server ?? null
      const used = server && !state.used.includes(server) ? [...state.used, server] : state.used
      return { ...state, phase: 'tool', server, tool: action.data.ten, used }
    }
    case 'tool_end':
      return { ...calm, phase: 'thinking' }
    case 'token':
      return { ...calm, phase: 'answering' }
    case 'verifying':
      return { ...calm, phase: 'verifying' }
    case 'pending_action':
      return { ...calm, phase: 'waiting', awaitingConfirm: true }
    case 'done':
      return { ...calm, phase: state.awaitingConfirm ? 'waiting' : 'idle' }
    case 'error':
      return { ...calm, phase: 'error' }
    default:
      return state
  }
}

export function flowCaption(state: FlowState): string {
  switch (state.phase) {
    case 'idle':
      return 'Đang nghỉ — gửi một câu hỏi để xem luồng chạy.'
    case 'thinking':
      return 'LLM đọc câu hỏi và chọn công cụ (không có tham số ma_sv).'
    case 'tool':
      // quy_che nhận ma_khoa (khóa học của sinh viên), các server dữ liệu cá nhân nhận ma_sv
      return `assistant_api tiêm ${state.server === 'quy_che' ? 'ma_khoa' : 'ma_sv'}, cấp token scope=mcp:tool:${state.tool} rồi gọi ${state.server ?? 'MCP server'}.`
    case 'answering':
      return 'LLM viết câu trả lời, truyền dần về cho sinh viên.'
    case 'verifying':
      return 'LLM giám khảo kiểm chứng câu trả lời với đoạn quy chế.'
    case 'waiting':
      return 'Dừng lại: chờ sinh viên bấm “Xác nhận” trên thẻ (hết hạn sau 10 phút).'
    case 'error':
      return 'Có lỗi — xem thông báo trong khung chat.'
  }
}

export interface ReplayFrame {
  state: FlowState
  /** Lượt gọi công cụ ứng với khung này (để viền nổi bật thẻ trong bảng); null = không. */
  stepId: number | null
}

/** Dựng lại các khung sơ đồ của một câu hỏi từ nhật ký (/trace) — phát lại không cần gọi LLM. */
export function replayFrames(group: TraceGroup): ReplayFrame[] {
  const plan: { action: FlowAction; stepId: number | null }[] = [{ action: { type: 'start' }, stepId: null }]
  for (const step of group.steps) {
    const id = step.id
    const confirmed = step.xac_nhan
    // Câu gốc của công cụ cần xác nhận -> dừng chờ; câu "Xác nhận:" -> thực thi như bình thường
    const inConfirmQuestion =
      confirmed?.tin_nhan_id != null && confirmed.tin_nhan_id === group.question?.tin_nhan_id
    if (confirmed && !inConfirmQuestion) {
      plan.push({ action: { type: 'wait' }, stepId: id })
    } else if (step.trang_thai === 'bi_tu_choi') {
      // Bị chặn ở assistant_api (công cụ tắt / thiếu quyền): không có lời gọi tới MCP server
      plan.push({ action: { event: 'tool_end', data: { ten: step.ten_cong_cu, trang_thai: 'bi_tu_choi' } }, stepId: id })
    } else if (step.trang_thai === 'cho_xac_nhan' || step.trang_thai === 'da_huy') {
      plan.push({ action: { type: 'wait' }, stepId: id })
    } else {
      plan.push({
        action: { event: 'tool_start', data: { ten: step.ten_cong_cu, nhan: step.nhan, server: step.mcp_server } },
        stepId: id,
      })
      plan.push({ action: { event: 'tool_end', data: { ten: step.ten_cong_cu, trang_thai: step.trang_thai } }, stepId: null })
    }
  }
  const answer = group.question?.tra_loi
  if (answer) {
    plan.push({ action: { event: 'token', data: { text: '' } }, stepId: null })
    if (answer.kiem_chung) plan.push({ action: { event: 'verifying', data: {} }, stepId: null })
    plan.push({ action: { event: 'done', data: { tin_nhan_id: answer.tin_nhan_id } }, stepId: null })
  }
  const frames: ReplayFrame[] = []
  let state = initialFlow
  for (const { action, stepId } of plan) {
    state = flowReducer(state, action)
    frames.push({ state, stepId })
  }
  return frames
}
