import { describe, expect, it } from 'vitest'
import {
  courseSeats,
  formForCourse,
  noSeatWarning,
  requestedCourses,
  sectionToExtend,
} from './classRequests'
import type { Course, Section } from './sections'

const SE202: Course = { ma_hp: 'SE202', ten_hp: 'Điện toán đám mây', tin_chi: 3 }
const known = [SE202, { ma_hp: 'IT004', ten_hp: 'Cơ sở dữ liệu', tin_chi: 3 }]
const ask = (cau_hoi: string, phong_ban = 'dao_tao', loai_don = 'hoi_dap') =>
  requestedCourses({ loai_don, noi_dung: { cau_hoi, phong_ban } }, known).map((c) => c.ma_hp)
const section = (over: Partial<Section>): Section => ({
  ma_lop: 'SE202.01',
  ma_hp: 'SE202',
  ten_hp: 'Điện toán đám mây',
  tin_chi: 3,
  hoc_ky: '2026-2027-HK2',
  giang_vien: 'ThS. A',
  thu: 4,
  tiet_bat_dau: 1,
  tiet_ket_thuc: 3,
  phong: 'A2.110',
  lich: 'Thứ 4, tiết 1-3, phòng A2.110',
  si_so_toi_da: 2,
  da_dang_ky: 2,
  con_trong: 0,
  ...over,
})

describe('requestedCourses', () => {
  it('nhận ra câu thật trợ lý đã gửi', () => {
    expect(
      ask('Em muốn hỏi Phòng Đào tạo về việc mở lớp cho học phần SE202 (Điện toán đám mây) (3 tín chỉ)'),
    ).toEqual(['SE202'])
    expect(ask('Đề nghị mở thêm lớp se202 cho K22')).toEqual(['SE202'])
  })
  it('nhận ra đơn xin thêm chỗ (câu thật DT-2026-0204)', () => {
    expect(
      ask(
        'Em xin đăng ký học phần SE202 (Điện toán đám mây), mã lớp SE202.01 hiện đã hết chỗ. Em xin Phòng Đào tạo hỗ trợ cho phép em được đăng ký vào lớp này hoặc mở thêm chỗ vì em cần hoàn thành chương trình tốt nghiệp.',
      ),
    ).toEqual(['SE202'])
    expect(ask('Đề nghị tăng chỉ tiêu lớp SE202.01')).toEqual(['SE202'])
    expect(ask('Xin thêm slot môn SE202')).toEqual(['SE202'])
  })
  it('đơn chỉ ghi tên môn; tên ngắn nằm trong tên dài thì lấy tên dài', () => {
    expect(ask('Em xin mở thêm lớp Điện toán đám mây, lớp cũ đầy rồi ạ')).toEqual(['SE202'])
    const more = [...known, { ma_hp: 'IT104', ten_hp: 'Cơ sở dữ liệu nâng cao', tin_chi: 3 }]
    const noi_dung = { cau_hoi: 'Xin mở lớp cơ sở dữ liệu nâng cao.', phong_ban: 'dao_tao' }
    const got = requestedCourses({ loai_don: 'hoi_dap', noi_dung }, more)
    expect(got.map((c) => c.ma_hp)).toEqual(['IT104'])
  })
  it('không phải đơn xin mở lớp thì bỏ qua', () => {
    expect(ask('Môn SE202 học mấy tín chỉ?')).toEqual([])
    expect(ask('Xin mở lớp SE999')).toEqual([])
    expect(ask('Xin mở lớp SE202', 'ctsv')).toEqual([])
    expect(ask('Xin mở lớp SE202', 'dao_tao', 'phuc_khao')).toEqual([])
  })
})

it('chỉ cảnh báo khi môn không còn chỗ ở lớp nào', () => {
  const full = section({})
  const free = section({ ma_lop: 'SE202.02', da_dang_ky: 0, con_trong: 2 })
  expect(noSeatWarning([courseSeats(SE202, [full])])).toContain('SE202 vẫn hết chỗ')
  expect(noSeatWarning([courseSeats(SE202, [])])).toContain('SE202 vẫn chưa có lớp')
  expect(noSeatWarning([courseSeats(SE202, [full, free])])).toBeNull()
  expect(noSeatWarning([])).toBeNull()
})

it('chỉ gợi ý thêm chỗ khi biết chắc lớp nào', () => {
  const a = section({})
  const b = section({ ma_lop: 'SE202.02' })
  expect(sectionToExtend([courseSeats(SE202, [a])], 'mở lớp SE202')?.ma_lop).toBe('SE202.01')
  expect(sectionToExtend([courseSeats(SE202, [a, b])], 'lớp SE202.02 hết chỗ')?.ma_lop).toBe('SE202.02')
  expect(sectionToExtend([courseSeats(SE202, [a, b])], 'mở lớp SE202')).toBeNull()
  expect(sectionToExtend([courseSeats(SE202, [])], 'mở lớp SE202')).toBeNull()
  expect(sectionToExtend([courseSeats(SE202, [section({ con_trong: 1 })])], '')).toBeNull()
})

it('mã lớp mới là số kế tiếp', () => {
  expect(formForCourse(courseSeats(SE202, [section({}), section({ ma_lop: 'SE202.03' })])).ma_lop).toBe('SE202.04')
  expect(formForCourse(courseSeats(SE202, [])).ma_lop).toBe('SE202.01')
})
