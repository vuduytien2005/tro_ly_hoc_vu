import { describe, expect, it } from 'vitest'
import { printableMessages, printTitle, shortExcerpt, sourceLine } from './printConversation'
import type { Citation, Message } from './types'

const cite = (over: Partial<Citation> = {}): Citation => ({
  so: 1,
  doan_id: 1,
  van_ban_id: 3,
  van_ban: 'Quy chế đào tạo',
  phien_ban: '2021',
  dieu: 'Điều 9',
  khoan: 'Khoản 2',
  trang: 4,
  trich_doan: null,
  ...over,
})

describe('sourceLine', () => {
  it('ghi văn bản, phiên bản và vị trí', () => {
    expect(sourceLine(cite())).toBe('Quy chế đào tạo (2021) — Điều 9, Khoản 2, trang 4')
  })
  it('kho hỏi đáp ghi "cán bộ trả lời", không vị trí thì bỏ gạch', () => {
    const c = cite({
      loai: 'hoi_dap',
      van_ban: 'Hỏi đáp cán bộ',
      dieu: null,
      khoan: null,
      trang: null,
    })
    expect(sourceLine(c)).toBe('Hỏi đáp cán bộ (cán bộ trả lời)')
  })
})

describe('shortExcerpt', () => {
  it('gộp khoảng trắng, cắt ở ranh giới từ', () => {
    expect(shortExcerpt('a\n\n  b')).toBe('a b')
    expect(shortExcerpt('một hai ba bốn năm', 12)).toBe('một hai ba…')
    expect(shortExcerpt(null)).toBeNull()
  })
})

describe('printTitle', () => {
  it('bỏ ký tự cấm trong tên tệp, ghi ngày theo giờ Việt Nam', () => {
    const at = new Date('2026-12-07T18:30:00Z') // 01:30 ngày 08/12 giờ VN
    expect(printTitle('Học lại: môn F?', at)).toBe('Hoi-thoai_Học lại môn F_2026-12-08')
    expect(printTitle('Điểm A\\B/C', at)).toBe('Hoi-thoai_Điểm A B C_2026-12-08')
    expect(printTitle(undefined, at)).toBe('Hoi-thoai_tro-ly-hoc-vu_2026-12-08')
  })
})

describe('printableMessages', () => {
  it('bỏ tin nhắn rỗng', () => {
    const m = (id: number, noi_dung: string): Message => ({
      id,
      vai_tro: 'assistant',
      noi_dung,
      trich_dan: null,
      danh_gia: null,
      created_at: '2026-12-07T10:00:00+07:00',
    })
    expect(printableMessages([m(1, 'Chào em'), m(2, '  ')]).map((x) => x.id)).toEqual([1])
  })
})
