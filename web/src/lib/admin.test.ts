import { describe, expect, it } from 'vitest'
import {
  blockedIdentity,
  parseCohort,
  rewrittenQuery,
  countBadge,
  changedFields,
  cohortRange,
  formatMs,
  formatPercent,
  injectedKeys,
  passwordProblem,
  insertTemplate,
  replyTemplates,
  waitingAge,
  reviewBadge,
  toQuery,
  requestSteps,
} from './admin'

describe('cohortRange', () => {
  it('mô tả phạm vi khóa áp dụng', () => {
    expect(cohortRange(null, null)).toBe('Mọi khóa')
    expect(cohortRange(22, null)).toBe('Từ K22')
    expect(cohortRange(null, 21)).toBe('Đến K21')
    expect(cohortRange(20, 23)).toBe('K20 – K23')
    expect(cohortRange(22, 22)).toBe('K22')
  })
})

describe('injectedKeys', () => {
  it('phát hiện ma_sv do hệ thống điền hoặc ghi đè', () => {
    expect(injectedKeys({ hoc_ky: null }, { ma_sv: 'SV22001', hoc_ky: null })).toEqual(
      new Set(['ma_sv']),
    )
    expect(injectedKeys({ ma_sv: 'SV99999' }, { ma_sv: 'SV22001' })).toEqual(new Set(['ma_sv']))
    expect(injectedKeys({ a: [1, 2] }, { a: [1, 2] }).size).toBe(0)
    expect(injectedKeys(null, { ma_sv: 'x' }).size).toBe(0)
  })
})

describe('định dạng', () => {
  it('toQuery bỏ giá trị rỗng', () => {
    expect(toQuery({ a: 1, b: '', c: null, d: 'x y' })).toBe('?a=1&d=x+y')
    expect(toQuery({ a: undefined })).toBe('')
  })

  it('phần trăm và thời gian', () => {
    expect(formatPercent(0.8571)).toBe('85.7%')
    expect(formatPercent(null)).toBe('—')
    expect(formatMs(850)).toBe('850 ms')
    expect(formatMs(2345)).toBe('2,3 giây')
  })
})

describe('passwordProblem', () => {
  it('khớp quy tắc mật khẩu của backend', () => {
    expect(passwordProblem('TamThoi123')).toBeNull()
    expect(passwordProblem('Mậtkhẩu1')).toBeNull()
    expect(passwordProblem('Ab1')).toMatch(/8 ký tự/)
    expect(passwordProblem('12345678')).toMatch(/chữ cái/)
    expect(passwordProblem('chikhongcoso')).toMatch(/chữ số/)
    expect(passwordProblem('a1' + 'ệ'.repeat(30))).toMatch(/quá dài/)
  })
})
describe('changedFields', () => {
  it('chỉ trả trường đã sửa, bỏ khoảng trắng', () => {
    const before = { ho_ten: 'An', lop: 'KTPM2022', ma_khoa: 'K22' }
    expect(changedFields(before, { ho_ten: ' An ', lop: 'KTPM2023', ma_khoa: 'K22' })).toEqual({
      lop: 'KTPM2023',
    })
    expect(changedFields(before, before)).toEqual({})
  })
})
describe('reviewBadge', () => {
  it('nhãn duyệt mô tả công cụ MCP', () => {
    expect(reviewBadge('moi')).toEqual({ text: 'Mới — cần duyệt', tone: 'new' })
    expect(reviewBadge('thay_doi')).toEqual({
      text: 'Mô tả đã thay đổi — cần duyệt lại',
      tone: 'changed',
    })
    expect(reviewBadge('da_duyet')).toBeNull()
  })
})

describe('countBadge', () => {
  it('ẩn khi 0 hoặc chưa tải, tối đa 99+', () => {
    expect(countBadge(undefined)).toBe('')
    expect(countBadge(0)).toBe('')
    expect(countBadge(7)).toBe('7')
    expect(countBadge(150)).toBe('99+')
  })
})

describe('waitingAge', () => {
  const NOW = new Date('2026-11-26T10:00:00+07:00')
  it('đơn chưa xong: số ngày đã chờ (ngày Việt Nam), quá 3 ngày thì cảnh báo', () => {
    expect(waitingAge('2026-11-26T08:00:00+07:00', 'moi_tao', NOW)).toEqual({
      days: 0,
      label: 'Gửi hôm nay',
      overdue: false,
    })
    expect(waitingAge('2026-11-24T23:00:00+07:00', 'dang_xu_ly', NOW)).toEqual({
      days: 2,
      label: 'Chờ 2 ngày',
      overdue: false,
    })
    expect(waitingAge('2026-11-23T08:00:00+07:00', 'moi_tao', NOW)?.overdue).toBe(false)
    expect(waitingAge('2026-11-22T08:00:00+07:00', 'da_duyet', NOW)?.overdue).toBe(true)
  })

  it('đơn đã kết thúc -> null (không còn chờ)', () => {
    expect(waitingAge('2026-11-01T08:00:00+07:00', 'hoan_tat', NOW)).toBeNull()
    expect(waitingAge('2026-11-01T08:00:00+07:00', 'tu_choi', NOW)).toBeNull()
  })
})

describe('replyTemplates / insertTemplate', () => {
  it('mẫu theo loại đơn, chỉ cho các bước xử lý còn làm được', () => {
    const all = replyTemplates('giay_xac_nhan_sv', ['dang_xu_ly', 'hoan_tat', 'tu_choi'])
    expect(all.map((t) => t.buoc)).toEqual(expect.arrayContaining(['hoan_tat', 'tu_choi']))
    const onlyDone = replyTemplates('giay_xac_nhan_sv', ['hoan_tat'])
    expect(onlyDone.every((t) => t.buoc === 'hoan_tat')).toBe(true)
    expect(replyTemplates('loai_la', ['hoan_tat'])).toEqual([])
  })

  it('ô trống -> thay bằng mẫu; đã có chữ -> thêm xuống dòng mới', () => {
    expect(insertTemplate('', 'Mẫu')).toBe('Mẫu')
    expect(insertTemplate('  ', 'Mẫu')).toBe('Mẫu')
    expect(insertTemplate('Chào em.', 'Mẫu')).toBe('Chào em.\nMẫu')
  })
})

describe('rewrittenQuery', () => {
  it('lấy câu viết lại từ kết quả search_regulations', () => {
    expect(rewrittenQuery({ doan: [], cau_hoi_tra_cuu: 'học phần không đạt' })).toBe(
      'học phần không đạt',
    )
  })
  it('null khi không có, rỗng hoặc sai kiểu', () => {
    expect(rewrittenQuery({ doan: [] })).toBeNull()
    expect(rewrittenQuery({ cau_hoi_tra_cuu: '  ' })).toBeNull()
    expect(rewrittenQuery({ cau_hoi_tra_cuu: 5 })).toBeNull()
    expect(rewrittenQuery([1, 2])).toBeNull()
    expect(rewrittenQuery(null)).toBeNull()
  })
})

describe('parseCohort', () => {
  it('nhận K22, k22, 22 và ô trống', () => {
    expect(parseCohort('K22')).toBe(22)
    expect(parseCohort(' k07 ')).toBe(7)
    expect(parseCohort('25')).toBe(25)
    expect(parseCohort('  ')).toBeNull()
  })
  it('sai định dạng -> undefined', () => {
    expect(parseCohort('abc')).toBeUndefined()
    expect(parseCohort('K222')).toBeUndefined()
  })
})

describe('blockedIdentity', () => {
  it('LLM tự gửi mã SV khác -> ghi nhận giá trị gửi và giá trị thực thi', () => {
    expect(
      blockedIdentity({ ma_sv: 'SV22002', hoc_ky: 'HK1' }, { ma_sv: 'SV22001', hoc_ky: 'HK1' }),
    ).toEqual([{ key: 'ma_sv', llm: 'SV22002', actual: 'SV22001' }])
  })

  it('không gửi khóa định danh, hoặc không có tham_so_llm -> rỗng', () => {
    expect(blockedIdentity({ hoc_ky: 'HK1' }, { ma_sv: 'SV22001', hoc_ky: 'HK1' })).toEqual([])
    expect(blockedIdentity(null, { ma_sv: 'SV22001' })).toEqual([])
    expect(blockedIdentity({ ma_sv: null }, { ma_sv: 'SV22001' })).toEqual([])
  })

  it('cả ma_khoa', () => {
    expect(blockedIdentity({ ma_khoa: 'K20' }, { ma_khoa: 'K22' })).toEqual([
      { key: 'ma_khoa', llm: 'K20', actual: 'K22' },
    ])
  })
})

describe('requestSteps', () => {
  const show = (status: string, loai: string) =>
    requestSteps(status, loai).map((s) => `${s.status}:${s.state}`)
  it('đơn thường qua bước duyệt, câu hỏi thì không', () => {
    expect(show('da_duyet', 'bao_luu')).toEqual([
      'moi_tao:done',
      'dang_xu_ly:done',
      'da_duyet:current',
      'hoan_tat:todo',
    ])
    expect(show('hoan_tat', 'hoi_dap')).toEqual([
      'moi_tao:done',
      'dang_xu_ly:done',
      'hoan_tat:done',
    ])
  })
  it('đơn bị từ chối dừng ở bước từ chối', () => {
    expect(show('tu_choi', 'phuc_khao')).toEqual(['moi_tao:done', 'tu_choi:rejected'])
  })
})
