import { describe, expect, it } from 'vitest'
import type { DocumentItem } from './adminTypes'
import {
  acceptedFile,
  baseName,
  cohortTimeline,
  countBy,
  fileKind,
  filterDocs,
  fold,
  libraryStats,
} from './documentLibrary'

let nextId = 1
const doc = (over: Partial<DocumentItem>): DocumentItem => ({
  id: nextId++,
  ten: 'Văn bản',
  loai: 'quy_che',
  phien_ban: '2023',
  ap_dung_tu_khoa: null,
  ap_dung_den_khoa: null,
  ngay_hieu_luc: null,
  ten_tep: 'a.pdf',
  trang_thai: 'da_lap_chi_muc',
  chien_luoc_chunk: 'theo_dieu',
  so_doan: 10,
  loi: null,
  created_at: '',
  updated_at: '',
  ...over,
})

describe('libraryStats / countBy', () => {
  it('đếm văn bản, đoạn, đang xử lý, lỗi', () => {
    const docs = [doc({ so_doan: 5 }), doc({ trang_thai: 'loi', so_doan: 0 }), doc({ trang_thai: 'dang_xu_ly' })]
    expect(libraryStats(docs)).toEqual({ total: 3, chunks: 15, processing: 1, errors: 1 })
    expect(countBy(docs, 'trang_thai')).toEqual({ da_lap_chi_muc: 1, loi: 1, dang_xu_ly: 1 })
  })
})

describe('fold / filterDocs', () => {
  it('tìm không dấu, theo loại và trạng thái', () => {
    expect(fold('Quy chế Đào tạo')).toBe('quy che dao tao')
    const a = doc({ ten: 'Quy chế đào tạo', loai: 'quy_che' })
    const b = doc({ ten: 'Hướng dẫn học phí', loai: 'huong_dan', ten_tep: 'hoc_phi.txt' })
    expect(filterDocs([a, b], { q: 'dao tao', type: '', status: '' })).toEqual([a])
    expect(filterDocs([a, b], { q: 'hoc_phi', type: '', status: '' })).toEqual([b])
    expect(filterDocs([a, b], { q: '', type: 'huong_dan', status: '' })).toEqual([b])
    expect(filterDocs([a, b], { q: '', type: '', status: 'loi' })).toEqual([])
  })
})

describe('fileKind / acceptedFile', () => {
  it('theo đuôi tệp; hỏi đáp riêng', () => {
    expect(fileKind({ loai: 'quy_che', ten_tep: 'x.PDF' })).toBe('pdf')
    expect(fileKind({ loai: 'quy_che', ten_tep: 'x.docx' })).toBe('docx')
    expect(fileKind({ loai: 'huong_dan', ten_tep: 'x.txt' })).toBe('txt')
    expect(fileKind({ loai: 'hoi_dap', ten_tep: '' })).toBe('qa')
    expect(acceptedFile('a.Docx')).toBe(true)
    expect(acceptedFile('a.xlsx')).toBe(false)
  })
})

describe('cohortTimeline', () => {
  it('trục khóa có lề một khóa, bỏ kho hỏi đáp', () => {
    const t = cohortTimeline([
      doc({ ap_dung_den_khoa: 21 }),
      doc({ ap_dung_tu_khoa: 22 }),
      doc({ loai: 'hoi_dap' }),
    ])
    expect(t.cohorts).toEqual([20, 21, 22, 23, 24, 25])
    expect(t.rows).toHaveLength(2)
    const [old, cur] = t.rows
    expect(old).toMatchObject({ start: 0, end: 1, openStart: true, openEnd: false })
    expect(cur).toMatchObject({ start: 2, end: 5, openStart: false, openEnd: true })
  })

  it('hai phiên bản cùng tên gốc: nối tiếp không chồng lấn, giao nhau thì chồng lấn', () => {
    expect(baseName('Quy chế đào tạo (giả lập) 2021')).toBe('quy che dao tao')
    const ok = cohortTimeline([
      doc({ ten: 'Quy chế đào tạo (giả lập)', ap_dung_den_khoa: 21 }),
      doc({ ten: 'Quy chế đào tạo (giả lập)', ap_dung_tu_khoa: 22 }),
    ])
    expect(ok.rows.every((r) => !r.overlap)).toBe(true)
    const bad = cohortTimeline([
      doc({ ten: 'Quy chế đào tạo', ap_dung_den_khoa: 22 }),
      doc({ ten: 'Quy chế đào tạo', ap_dung_tu_khoa: 22 }),
      doc({ ten: 'Hướng dẫn khác', ap_dung_tu_khoa: 22 }),
    ])
    expect(bad.rows.filter((r) => r.overlap)).toHaveLength(2)
  })
})
