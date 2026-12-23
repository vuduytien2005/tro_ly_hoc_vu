import { describe, expect, it } from 'vitest'
import { downstream, flowCaption, flowReducer, initialFlow, replayFrames, type FlowAction, type FlowState, type ReplayFrame, flowServers } from './flow'
import type { TraceQuestion, TraceStep } from './types'

const run = (actions: FlowAction[], from: FlowState = initialFlow) => actions.reduce(flowReducer, from)
const toolStart = (ten: string, server?: string): FlowAction => ({
  event: 'tool_start',
  data: { ten, nhan: ten, server },
})

describe('flowReducer', () => {
  it('start -> thinking, xóa server đã gọi của câu trước', () => {
    const s = run([{ type: 'start' }], { ...initialFlow, used: ['ctsv'] })
    expect(s.phase).toBe('thinking')
    expect(s.used).toEqual([])
  })

  it('tool_start -> tool, ghi server + công cụ, used không trùng', () => {
    const s = run([{ type: 'start' }, toolStart('get_transcript', 'dao_tao'), toolStart('get_schedule', 'dao_tao')])
    expect(s).toMatchObject({ phase: 'tool', server: 'dao_tao', tool: 'get_schedule' })
    expect(s.used).toEqual(['dao_tao'])
  })

  it('tool_end -> thinking, giữ used', () => {
    const s = run([
      { type: 'start' },
      toolStart('search_regulations', 'quy_che'),
      { event: 'tool_end', data: { ten: 'search_regulations', trang_thai: 'thanh_cong' } },
    ])
    expect(s).toMatchObject({ phase: 'thinking', server: null, tool: null, used: ['quy_che'] })
  })

  it('token / verifying / pending_action / done / error', () => {
    const started = run([{ type: 'start' }, toolStart('get_transcript', 'dao_tao')])
    expect(flowReducer(started, { event: 'token', data: { text: 'a' } }).phase).toBe('answering')
    expect(flowReducer(started, { event: 'verifying', data: {} }).phase).toBe('verifying')
    expect(flowReducer(started, { event: 'pending_action', data: {} as never }).phase).toBe('waiting')
    const done = flowReducer(started, { event: 'done', data: { tin_nhan_id: 1 } })
    expect(done.phase).toBe('idle')
    expect(done.used).toEqual(['dao_tao'])
    expect(flowReducer(started, { event: 'error', data: { detail: 'x', code: 'Y' } }).phase).toBe('error')
  })

  it('done sau pending_action vẫn giữ trạng thái chờ xác nhận', () => {
    const s = run([
      { type: 'start' },
      { event: 'pending_action', data: {} as never },
      { event: 'done', data: { tin_nhan_id: 0 } },
    ])
    expect(s.phase).toBe('waiting')
  })

  it('LLM viết tiếp sau khi tạo thẻ: kết thúc vẫn chờ xác nhận', () => {
    const s = run([
      { type: 'start' },
      toolStart('register_course', 'dao_tao'),
      { event: 'pending_action', data: {} as never },
      { event: 'token', data: { text: 'Em bấm Xác nhận nhé' } },
      { event: 'done', data: { tin_nhan_id: 3 } },
    ])
    expect(s.phase).toBe('waiting')
    expect(run([{ type: 'start' }], s).phase).toBe('thinking') // câu mới -> xóa cờ chờ
  })

  it('sự kiện trễ khi đang nghỉ không làm sáng sơ đồ', () => {
    const s = run([{ event: 'tool_end', data: { ten: 'x', trang_thai: 'thanh_cong' } }, { event: 'token', data: { text: 'a' } }])
    expect(s.phase).toBe('idle')
  })

  it('tool_start thiếu server (backend cũ) -> server null nhưng vẫn ở phase tool', () => {
    const s = run([{ type: 'start' }, toolStart('get_transcript')])
    expect(s).toMatchObject({ phase: 'tool', server: null, tool: 'get_transcript', used: [] })
  })

  it('reset -> nghỉ, xóa hết', () => {
    expect(run([{ type: 'start' }, toolStart('a', 'ctsv'), { type: 'reset' }])).toEqual(initialFlow)
  })
})

describe('flowCaption / downstream', () => {
  it('caption khi gọi công cụ có scope', () => {
    const s = run([{ type: 'start' }, toolStart('get_transcript', 'dao_tao')])
    expect(flowCaption(s)).toContain('mcp:tool:get_transcript')
  })
  it('caption nói đúng tham số được tiêm: quy_che tiêm ma_khoa, server khác tiêm ma_sv', () => {
    const rag = run([{ type: 'start' }, toolStart('search_regulations', 'quy_che')])
    expect(flowCaption(rag)).toContain('ma_khoa')
    expect(flowCaption(rag)).not.toContain('ma_sv')
    expect(flowCaption(run([{ type: 'start' }, toolStart('get_transcript', 'dao_tao')]))).toContain('ma_sv')
  })
  it('caption mỗi phase không rỗng', () => {
    for (const phase of ['idle', 'thinking', 'answering', 'verifying', 'waiting', 'error'] as const)
      expect(flowCaption({ ...initialFlow, phase })).not.toBe('')
  })
  it('quy_che -> RAG, còn lại -> qlsv_api', () => {
    expect(downstream('quy_che')).toBe('rag')
    expect(downstream('dao_tao')).toBe('qlsv')
    expect(downstream('may_chu_moi')).toBe('qlsv')
  })
})

describe('replayFrames', () => {
  const step = (id: number, ten: string, server: string, trang_thai: string, llm: Record<string, unknown> | null = {}): TraceStep => ({
    id,
    thoi_diem: '2026-12-16T09:00:00+07:00',
    ten_cong_cu: ten,
    nhan: ten,
    mcp_server: server,
    tham_so_llm: llm,
    tham_so_he_thong_dien: {},
    trang_thai,
    ly_do: null,
    thoi_gian_ms: 10,
  })
  const question = (answer: boolean, verified = false): TraceQuestion => ({
    tin_nhan_id: 1,
    noi_dung: 'q',
    thoi_diem: '2026-12-16T09:00:00+07:00',
    cong_cu_dua_llm: null,
    luot_goi_ids: [],
    tra_loi: answer
      ? {
          tin_nhan_id: 2,
          thoi_gian_ms: 1,
          so_token_vao: 1,
          so_token_ra: 1,
          mo_hinh: 'm',
          kiem_chung: verified ? { tong: 1, co_can_cu: 1, y: [], mo_hinh: 'm', thoi_gian_ms: 1 } : null,
        }
      : null,
  })
  const phases = (frames: ReplayFrame[]) => frames.map((f) => f.state.phase)

  it('tra cứu quy chế + trả lời + giám khảo', () => {
    const frames = replayFrames({ question: question(true, true), steps: [step(7, 'search_regulations', 'quy_che', 'thanh_cong')] })
    expect(phases(frames)).toEqual(['thinking', 'tool', 'thinking', 'answering', 'verifying', 'idle'])
    expect(frames[1]).toMatchObject({ stepId: 7, state: { server: 'quy_che', tool: 'search_regulations' } })
    expect(frames.at(-1)!.state.used).toEqual(['quy_che'])
  })

  it('công cụ cần xác nhận: hệ thống kiểm tra rồi chờ, kết thúc ở waiting', () => {
    const frames = replayFrames({
      question: question(false),
      steps: [step(1, 'check_registration', 'dao_tao', 'thanh_cong', null), step(2, 'register_course', 'dao_tao', 'cho_xac_nhan')],
    })
    expect(phases(frames)).toEqual(['thinking', 'tool', 'thinking', 'waiting'])
    expect(frames.at(-1)!.stepId).toBe(2)
  })

  it('bị từ chối: không sáng server', () => {
    const frames = replayFrames({ question: question(true), steps: [step(3, 'get_transcript', 'dao_tao', 'bi_tu_choi')] })
    expect(frames.every((f) => f.state.server === null)).toBe(true)
    expect(frames.some((f) => f.stepId === 3)).toBe(true)
  })

  it('lượt đã xác nhận: câu gốc dừng chờ, câu "Xác nhận:" gọi server thật', () => {
    const reg = { ...step(5, 'register_course', 'dao_tao', 'thanh_cong'), xac_nhan: { trang_thai: 'da_xac_nhan', tin_nhan_id: 9 } }
    const asked = replayFrames({ question: question(true), steps: [reg] })
    // LLM vẫn viết "em bấm Xác nhận nhé" sau khi tạo thẻ, xong thì quay về chờ
    expect(phases(asked)).toEqual(['thinking', 'waiting', 'answering', 'waiting'])
    expect(asked.every((f) => f.state.server === null)).toBe(true)
    const confirmQ = { ...question(true), tin_nhan_id: 9 }
    const confirmed = replayFrames({ question: confirmQ, steps: [reg] })
    expect(phases(confirmed)).toEqual(['thinking', 'tool', 'thinking', 'answering', 'idle'])
    expect(confirmed[1].state.server).toBe('dao_tao')
  })

  it('lượt đã hủy: câu "Hủy:" không gọi server', () => {
    const reg = { ...step(5, 'register_course', 'dao_tao', 'da_huy'), xac_nhan: { trang_thai: 'da_huy', tin_nhan_id: 9 } }
    const frames = replayFrames({ question: { ...question(true), tin_nhan_id: 9 }, steps: [reg] })
    expect(frames.every((f) => f.state.server === null)).toBe(true)
    expect(frames.some((f) => f.stepId === 5)).toBe(true)
  })

  it('không có lượt gọi / không có câu hỏi', () => {
    expect(phases(replayFrames({ question: question(true), steps: [] }))).toEqual(['thinking', 'answering', 'idle'])
    expect(phases(replayFrames({ question: null, steps: [step(4, 'x', 'ctsv', 'loi')] }))).toEqual(['thinking', 'tool', 'thinking'])
  })
})

describe('flowServers', () => {
  const four = ['ctsv', 'dao_tao', 'quy_che', 'tai_chinh']
  it('chỉ vẽ server trợ lý đang biết, đúng thứ tự cố định', () => {
    expect(flowServers(initialFlow, four)).toEqual(['dao_tao', 'ctsv', 'tai_chinh', 'quy_che'])
    expect(flowServers(initialFlow, [...four, 'thu_vien']).at(-1)).toBe('thu_vien')
  })
  it('chưa có /health: danh sách mặc định; server lạ hoặc đã gọi vẫn được vẽ', () => {
    expect(flowServers(initialFlow)).toHaveLength(5)
    expect(flowServers({ ...initialFlow, used: ['thu_vien'] }, four)).toContain('thu_vien')
    expect(flowServers(initialFlow, ['dao_tao', 'phong_khac'])).toEqual(['dao_tao', 'phong_khac'])
  })
})
