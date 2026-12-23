import { describe, expect, it } from 'vitest'
import type { RagHit } from './adminTypes'
import { appearances, highlight, hitSource, rankWidth, rrfFormula } from './retrieval'

const hit = (over: Partial<RagHit>): RagHit => ({
  so: 1,
  doan_id: 1,
  van_ban_id: 1,
  van_ban: '',
  phien_ban: '',
  chuong: null,
  dieu: null,
  khoan: null,
  trang: null,
  noi_dung: '',
  diem: 0,
  hang_vector: null,
  hang_tu_khoa: null,
  diem_rerank: null,
  ...over,
})
const marked = (text: string, ...q: string[]) =>
  highlight(text, q)
    .filter((s) => s.hit)
    .map((s) => s.text)

describe('rrfFormula', () => {
  it('ghi công thức khi cộng ra đúng điểm hệ thống', () => {
    const h = hit({ hang_vector: 1, hang_tu_khoa: 3, diem: 1 / 61 + 1 / 63 })
    expect(rrfFormula(h)).toBe('1/(60+1) + 1/(60+3) = 0,0323')
    expect(rrfFormula(hit({ hang_tu_khoa: 2, diem: 1 / 62 }))).toBe('1/(60+2) = 0,0161')
  })
  it('điểm có phần khác (viết lại câu hỏi, rerank) -> không ghi', () => {
    expect(rrfFormula(hit({ hang_vector: 1, hang_tu_khoa: 1, diem: 0.06 }))).toBeNull()
    expect(rrfFormula(hit({ hang_vector: 1, diem: 1 / 61, diem_rerank: 0.9 }))).toBeNull()
  })
})

describe('hạng và nguồn', () => {
  it('hạng 1 đầy thanh, không có hạng thì trống', () => {
    expect(rankWidth(1)).toBe(100)
    expect(rankWidth(null)).toBe(0)
    expect(rankWidth(99)).toBe(5)
  })
  it('nhánh nào tìm ra', () => {
    expect(hitSource({ hang_vector: 1, hang_tu_khoa: 2 })).toBe('ca_hai')
    expect(hitSource({ hang_vector: null, hang_tu_khoa: 2 })).toBe('tu_khoa')
  })
})

describe('highlight', () => {
  it('tô cụm từ liền nhau, không phân biệt dấu, gộp cụm chồng nhau', () => {
    expect(marked('Sinh viên đăng ký học phần tại trường', 'dang ky hoc phan')).toEqual([
      'đăng ký học phần',
    ])
  })
  it('không tô âm tiết lẻ, không vắt qua dấu câu', () => {
    expect(marked('Học tập tốt', 'học lại')).toEqual([])
    expect(marked('được học. Lại nói', 'học lại')).toEqual([])
  })
  it('ghép lại đúng văn bản gốc', () => {
    const text = 'Điều 5. Học lại học phần (điểm F)\nKhoản 1.'
    expect(
      highlight(text, ['học lại', null])
        .map((s) => s.text)
        .join(''),
    ).toBe(text)
  })
})

describe('appearances', () => {
  it('đếm số cấu hình tìm ra đoạn', () => {
    const m = appearances([[{ doan_id: 1 }, { doan_id: 2 }], [{ doan_id: 2 }]])
    expect(m.get(1)).toBe(1)
    expect(m.get(2)).toBe(2)
  })
})
