import { describe, expect, it } from 'vitest'
import { openCount, requestKind, statusCounts, stepStates } from './procedures'
import type { RequestSummary } from './types'

describe('requestKind', () => {
  it('theo mã hoặc tên hiển thị', () => {
    expect(requestKind('giay_xac_nhan_sv')).toBe('xac_nhan')
    expect(requestKind('Giấy xác nhận sinh viên')).toBe('xac_nhan')
    expect(requestKind('Đơn bảo lưu')).toBe('bao_luu')
    expect(requestKind('phuc_khao')).toBe('phuc_khao')
    expect(requestKind('hoi_dap')).toBe('hoi_dap')
    expect(requestKind('Câu hỏi gửi cán bộ')).toBe('hoi_dap')
    expect(requestKind('lạ')).toBe('khac')
    expect(requestKind(undefined)).toBe('khac')
  })
})

describe('stepStates', () => {
  const states = (s: string) => stepStates(s).map((x) => `${x.step.label}:${x.state}`)

  it('đang xử lý', () => {
    expect(states('dang_xu_ly')).toEqual([
      'Đã gửi:done',
      'Đang xử lý:current',
      'Đã duyệt:todo',
      'Hoàn tất:todo',
    ])
  })

  it('hoàn tất: mọi bước xong', () => {
    expect(stepStates('hoan_tat').every((x) => x.state === 'done')).toBe(true)
  })

  it('từ chối thay bước duyệt, bỏ bước cuối', () => {
    expect(states('tu_choi')).toEqual(['Đã gửi:done', 'Đang xử lý:done', 'Từ chối:rejected'])
  })

  it('mã lạ coi như mới gửi', () => {
    expect(stepStates('khong_ro')[0].state).toBe('current')
  })
})

describe('statusCounts / openCount', () => {
  const d = (ma_trang_thai: string): RequestSummary => ({
    ma_don: ma_trang_thai + Math.random(),
    loai_don: 'x',
    trang_thai: 'x',
    ma_trang_thai,
    tao_boi: 'Sinh viên',
    ngay_tao: '2026-12-01',
  })

  it('đếm', () => {
    const c = statusCounts([d('moi_tao'), d('dang_xu_ly'), d('dang_xu_ly'), d('hoan_tat')])
    expect(c).toEqual({ tat_ca: 4, moi_tao: 1, dang_xu_ly: 2, hoan_tat: 1 })
    expect(openCount(c)).toBe(3)
    expect(openCount(statusCounts([]))).toBe(0)
  })
})
