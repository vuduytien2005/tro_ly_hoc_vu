import { describe, expect, it } from 'vitest'
import {
  EMPTY_FORM,
  applySlot,
  createBody,
  formFromMissing,
  formFromSection,
  occupancy,
  patchBody,
  scheduleLocked,
  sectionFormProblem,
  slotNote,
  usesSlot,
  type Section,
  sectionStats,
} from './sections'

const SECTION: Section = {
  ma_lop: 'IT004.02',
  ma_hp: 'IT004',
  ten_hp: 'Cơ sở dữ liệu',
  tin_chi: 4,
  hoc_ky: '2026-2027-HK2',
  giang_vien: 'TS. Lê Thanh Hà',
  thu: 3,
  tiet_bat_dau: 1,
  tiet_ket_thuc: 3,
  phong: 'B2.101',
  lich: 'Thứ 3, tiết 1-3, phòng B2.101',
  si_so_toi_da: 60,
  da_dang_ky: 12,
  con_trong: 48,
}

const valid = {
  ...EMPTY_FORM,
  ma_lop: 'se101.02',
  ma_hp: 'SE101',
  giang_vien: 'ThS. A',
  phong: 'a1.101',
}

describe('sectionFormProblem', () => {
  it('chấp nhận form hợp lệ', () => {
    expect(sectionFormProblem(valid)).toBeNull()
  })
  it('báo lỗi nhập hiển nhiên', () => {
    expect(sectionFormProblem({ ...valid, ma_lop: 'SE 101' })).toMatch(/mã lớp/)
    expect(sectionFormProblem({ ...valid, ma_hp: '' })).toMatch(/học phần/)
    expect(sectionFormProblem({ ...valid, giang_vien: ' ' })).toMatch(/giảng viên/)
    expect(sectionFormProblem({ ...valid, si_so_toi_da: '0' })).toMatch(/Sĩ số/)
    expect(sectionFormProblem({ ...valid, si_so_toi_da: 'abc' })).toMatch(/Sĩ số/)
    expect(sectionFormProblem({ ...valid, tiet_bat_dau: '5', tiet_ket_thuc: '3' })).toMatch(
      /nhỏ hơn/,
    )
    expect(sectionFormProblem({ ...valid, tiet_ket_thuc: '16' })).toMatch(/Tiết học/)
  })
  it('không hạ sĩ số dưới số đã đăng ký', () => {
    expect(sectionFormProblem({ ...valid, si_so_toi_da: '10' }, 12)).toMatch(/12 sinh viên/)
    expect(sectionFormProblem({ ...valid, si_so_toi_da: '12' }, 12)).toBeNull()
  })
})

describe('createBody / patchBody', () => {
  it('chuẩn hóa mã lớp, phòng và đổi số', () => {
    expect(createBody(valid, '2026-2027-HK2')).toEqual({
      ma_lop: 'SE101.02',
      ma_hp: 'SE101',
      ma_hoc_ky: '2026-2027-HK2',
      giang_vien: 'ThS. A',
      si_so_toi_da: 50,
      thu: 2,
      tiet_bat_dau: 1,
      tiet_ket_thuc: 3,
      phong: 'A1.101',
    })
  })
  it('chỉ gửi trường đã đổi', () => {
    const initial = formFromSection(SECTION)
    expect(patchBody(initial, initial)).toEqual({})
    expect(
      patchBody(initial, {
        ...initial,
        si_so_toi_da: '70',
        phong: 'b2.102',
        ma_lop: 'X',
      }),
    ).toEqual({
      si_so_toi_da: 70,
      phong: 'B2.102',
    })
  })
})

describe('scheduleLocked', () => {
  const initial = formFromSection(SECTION)
  it('lớp đã có đăng ký không đổi thứ / tiết', () => {
    expect(scheduleLocked(initial, { ...initial, thu: '4' }, 12)).toBe(true)
    expect(scheduleLocked(initial, { ...initial, giang_vien: 'TS. B' }, 12)).toBe(false)
    expect(scheduleLocked(initial, { ...initial, thu: '4' }, 0)).toBe(false)
  })
})

describe('formFromMissing / occupancy', () => {
  it('điền sẵn mã lớp gợi ý và học phần', () => {
    const f = formFromMissing({
      ma_hp: 'IT002',
      ten_hp: 'Lập trình hướng đối tượng',
      tin_chi: 4,
      hoc_ky_goi_y: 2,
      bat_buoc: true,
      so_sv_can: 4,
      sinh_vien_mau: ['SV26001'],
      la_tien_quyet_cua: ['IT003'],
      so_de_nghi: 0,
      de_nghi: [],
      goi_y_ma_lop: 'IT002.03',
    })
    expect([f.ma_lop, f.ma_hp, f.giang_vien]).toEqual(['IT002.03', 'IT002', ''])
  })
  it('mức đầy của lớp', () => {
    expect(occupancy({ da_dang_ky: 60, si_so_toi_da: 60 })).toBe('day')
    expect(occupancy({ da_dang_ky: 54, si_so_toi_da: 60 })).toBe('gan_day')
    expect(occupancy({ da_dang_ky: 10, si_so_toi_da: 60 })).toBe('con')
  })
})

describe('gợi ý lịch trống', () => {
  const g = {
    thu: 4,
    tiet_bat_dau: 7,
    tiet_ket_thuc: 9,
    phong: 'B3.205',
    lich: 'Thứ 4, tiết 7-9, phòng B3.205',
    so_sv_trung_lich: 0,
    so_sv_co_the_trung: 0,
  }
  it('điền thứ / tiết / phòng, giữ trường khác', () => {
    const f = applySlot({ ...EMPTY_FORM, giang_vien: 'TS. A' }, g)
    expect([f.thu, f.tiet_bat_dau, f.tiet_ket_thuc, f.phong, f.giang_vien]).toEqual([
      '4',
      '7',
      '9',
      'B3.205',
      'TS. A',
    ])
    expect(usesSlot(f, g)).toBe(true)
    expect(usesSlot({ ...f, phong: 'b3.206' }, g)).toBe(false)
  })
  it('mô tả mức trùng lịch', () => {
    expect(slotNote(g, 4)).toMatch(/Không trùng lịch 4/)
    expect(slotNote({ ...g, so_sv_trung_lich: 2 }, 4)).toMatch(/^2 sinh viên/)
    expect(slotNote({ ...g, so_sv_co_the_trung: 1 }, 4)).toMatch(/Có thể trùng với 1/)
    expect(slotNote(g, 0)).toMatch(/chưa có sinh viên/)
  })
})

describe('sectionStats', () => {
  it('đếm chỗ và mức đầy', () => {
    const s = (da_dang_ky: number, si_so_toi_da: number) => ({ da_dang_ky, si_so_toi_da })
    expect(sectionStats([s(40, 40), s(36, 40), s(0, 50)])).toEqual({
      total: 3,
      registered: 76,
      seats: 130,
      by: { day: 1, gan_day: 1, con: 1 },
    })
  })
})
