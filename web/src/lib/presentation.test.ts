import { describe, expect, it } from 'vitest'
import { confirmNote, groupTrace, passageLabel, traceLines } from './presentation'
import type { TraceQuestion, TraceResponse, TraceStep } from './types'

function step(llm: Record<string, unknown> | null, filled: Record<string, unknown>): TraceStep {
  return {
    id: 1,
    thoi_diem: '2026-11-20T09:00:00+07:00',
    ten_cong_cu: 'register_course',
    nhan: 'Đăng ký học phần',
    mcp_server: 'dao_tao',
    tham_so_llm: llm,
    tham_so_he_thong_dien: filled,
    trang_thai: 'cho_xac_nhan',
    ly_do: null,
    thoi_gian_ms: 12,
  }
}

describe('traceLines', () => {
  it('tách tham số LLM gửi và tham số hệ thống điền', () => {
    const r = traceLines(step({ ma_lop: 'IT004.02' }, { ma_sv: 'SV22001' }))
    expect(r.llm).toBe('ma_lop=IT004.02')
    expect(r.system).toEqual([{ key: 'ma_sv', value: 'SV22001' }])
  })

  it('ghi lại giá trị LLM gửi khi bị ghi đè', () => {
    const r = traceLines(step({ ma_sv: 'SV22002' }, { ma_sv: 'SV22001' }))
    expect(r.system[0].overridden).toBe('SV22002')
    expect(r.llm).toBe('ma_sv=SV22002')
  })

  it('hệ thống tự gọi -> llm null', () => {
    expect(traceLines(step(null, { ma_sv: 'SV22001' })).llm).toBeNull()
  })

  it('mảng hiển thị nối bằng dấu phẩy', () => {
    expect(traceLines(step({ ma_lop: ['IT004.02', 'SE201.01'] }, {})).llm).toBe(
      'ma_lop=IT004.02, SE201.01',
    )
  })

  it('LLM không gửi tham số nào -> chuỗi rỗng thành "(không có)"', () => {
    expect(traceLines(step({}, { ma_sv: 'SV22001' })).llm).toBe('(không có)')
  })
})

describe('groupTrace', () => {
  const q = (id: number, ids: number[]): TraceQuestion => ({
    tin_nhan_id: id,
    noi_dung: `câu ${id}`,
    thoi_diem: '2026-12-16T09:00:00+07:00',
    cong_cu_dua_llm: null,
    luot_goi_ids: ids,
    tra_loi: null,
  })
  const s = (id: number): TraceStep => ({ ...step({}, {}), id })

  it('gom lượt theo câu, lượt mồ côi vào nhóm đầu', () => {
    const res: TraceResponse = { luot_goi: [s(1), s(2), s(3), s(4)], cau_hoi: [q(10, [2]), q(20, [3, 4])] }
    const groups = groupTrace(res)
    expect(groups.map((g) => g.question?.tin_nhan_id ?? null)).toEqual([null, 10, 20])
    expect(groups.map((g) => g.steps.map((x) => x.id))).toEqual([[1], [2], [3, 4]])
  })

  it('không có cau_hoi (backend cũ) -> một nhóm không tên', () => {
    const groups = groupTrace({ luot_goi: [s(1)] })
    expect(groups).toHaveLength(1)
    expect(groups[0].question).toBeNull()
  })

  it('không có lượt mồ côi -> không có nhóm null', () => {
    expect(groupTrace({ luot_goi: [], cau_hoi: [q(10, [])] }).map((g) => g.question?.tin_nhan_id)).toEqual([10])
  })
})

describe('passageLabel', () => {
  const base = { so: 1, van_ban: null, phien_ban: null, loai: null, dieu: null, khoan: null, trang: null, boc_tai_lieu: true }
  it('đủ thông tin', () => {
    expect(
      passageLabel({ ...base, van_ban: 'Quy chế ĐT', phien_ban: '2023', dieu: 'Điều 12', khoan: 'Khoản 2', trang: 5 }),
    ).toBe('Quy chế ĐT (2023) · Điều 12 · Khoản 2 · trang 5')
  })
  it('thiếu khoản, trang, phiên bản', () => {
    expect(passageLabel({ ...base, van_ban: 'Hỏi đáp cán bộ', dieu: 'Hỏi đáp: học phí' })).toBe(
      'Hỏi đáp cán bộ · Hỏi đáp: học phí',
    )
  })
})

describe('confirmNote', () => {
  const withConfirm = (trang_thai: string, tin_nhan_id: number | null): TraceStep => ({
    ...step({ ma_lop: 'X' }, {}),
    xac_nhan: { trang_thai, tin_nhan_id },
  })
  it('không cần xác nhận -> null', () => {
    expect(confirmNote(step({}, {}), 1)).toBeNull()
  })
  it('câu gốc: đã xác nhận / đã hủy ở câu sau, đang chờ, hết hạn', () => {
    expect(confirmNote(withConfirm('da_xac_nhan', 9), 1)).toBe('Tạo thẻ chờ xác nhận → sinh viên đã bấm Xác nhận ở câu sau.')
    expect(confirmNote(withConfirm('da_huy', 9), 1)).toBe('Tạo thẻ chờ xác nhận → sinh viên đã bấm Hủy ở câu sau.')
    expect(confirmNote(withConfirm('cho', null), 1)).toBe('Tạo thẻ chờ xác nhận — chưa thực thi cho đến khi sinh viên bấm Xác nhận.')
    expect(confirmNote(withConfirm('het_han', null), 1)).toBe('Tạo thẻ chờ xác nhận → thẻ đã hết hạn, không thực thi.')
  })
  it('câu "Xác nhận:" / "Hủy:"', () => {
    expect(confirmNote(withConfirm('da_xac_nhan', 9), 9)).toBe('Thực thi sau khi sinh viên bấm Xác nhận.')
    expect(confirmNote(withConfirm('da_huy', 9), 9)).toBe('Sinh viên bấm Hủy — không gọi MCP server.')
  })
})
