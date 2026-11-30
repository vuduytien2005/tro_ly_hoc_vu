import { describe, expect, it } from 'vitest'
import { EMPTY_FORM, type MissingCourse, type SlotSuggestion } from './sections'
import { batchRoomClashes, bulkRows, pickBatchSlots } from './sectionsBulk'
import { rosterToCsv, sectionsToCsv } from './sectionsCsv'

const slot = (thu: number, bd: number, phong: string): SlotSuggestion => ({
  thu,
  tiet_bat_dau: bd,
  tiet_ket_thuc: bd + 2,
  phong,
  lich: `Thứ ${thu}, tiết ${bd}-${bd + 2}, phòng ${phong}`,
  so_sv_trung_lich: 0,
  so_sv_co_the_trung: 0,
})

const course = (ma: string): MissingCourse => ({
  ma_hp: ma,
  ten_hp: `Môn ${ma}`,
  tin_chi: 3,
  hoc_ky_goi_y: 2,
  bat_buoc: true,
  so_sv_can: 2,
  sinh_vien_mau: ['SV1'],
  la_tien_quyet_cua: [],
  so_de_nghi: 0,
  de_nghi: [],
  goi_y_ma_lop: `${ma}.01`,
})

describe('pickBatchSlots', () => {
  it('các môn cùng đợt khác giờ nhau nếu có thể', () => {
    const a = [slot(2, 1, 'A1'), slot(2, 4, 'A1')]
    const b = [slot(2, 1, 'B1'), slot(3, 1, 'B1')] // 2/1 khác phòng nhưng trùng giờ với môn a
    expect(pickBatchSlots([a, b])).toEqual([a[0], b[1]])
  })
  it('hết giờ khác thì nhận trùng giờ nhưng khác phòng; trùng phòng thì bỏ', () => {
    const a = [slot(2, 1, 'A1')]
    expect(pickBatchSlots([a, [slot(2, 1, 'B1')]])).toEqual([a[0], slot(2, 1, 'B1')])
    expect(pickBatchSlots([a, [slot(2, 1, 'A1')]])).toEqual([a[0], null])
    expect(pickBatchSlots([[], a])).toEqual([null, a[0]])
  })
})

describe('bulkRows / batchRoomClashes', () => {
  it('điền sẵn mã lớp gợi ý, môn và lịch đã chọn', () => {
    const [r1, r2] = bulkRows([course('IT002'), course('SE102')], [[slot(4, 7, 'C1')], []])
    expect([r1.form.ma_lop, r1.form.thu, r1.form.tiet_bat_dau, r1.form.phong]).toEqual([
      'IT002.01',
      '4',
      '7',
      'C1',
    ])
    expect(r1.status).toBe('cho')
    expect([r2.form.ma_hp, r2.form.phong]).toEqual(['SE102', '']) // không có gợi ý: nhập tay
  })
  it('phát hiện trùng phòng trong đợt sau khi sửa tay', () => {
    const f = { ...EMPTY_FORM, thu: '2', tiet_bat_dau: '1', tiet_ket_thuc: '3', phong: 'a1' }
    expect(
      batchRoomClashes([f, { ...f, phong: 'A1', tiet_bat_dau: '3' }, { ...f, phong: 'B1' }]),
    ).toEqual(new Set([0, 1]))
    expect(batchRoomClashes([f, { ...f, thu: '3' }]).size).toBe(0)
  })
})

describe('CSV lớp học phần', () => {
  const section = {
    ma_lop: 'IT004.02',
    ma_hp: 'IT004',
    ten_hp: 'Cơ sở dữ liệu, nâng cao',
    tin_chi: 3,
    hoc_ky: '2026-2027-HK2',
    giang_vien: 'TS. Lê Thanh Hà',
    thu: 3,
    tiet_bat_dau: 1,
    tiet_ket_thuc: 3,
    phong: 'B2.101',
    lich: 'Thứ 3, tiết 1-3, phòng B2.101',
    si_so_toi_da: 60,
    da_dang_ky: 2,
    con_trong: 58,
  }
  it('danh sách lớp: BOM, CRLF, ô có dấu phẩy được bọc nháy', () => {
    const csv = sectionsToCsv([section])
    expect(csv.startsWith('﻿Mã lớp,')).toBe(true)
    expect(csv).toContain('\r\nIT004.02,IT004,"Cơ sở dữ liệu, nâng cao",3,')
    expect(csv.endsWith('\r\n')).toBe(true)
  })
  it('danh sách sinh viên của lớp, giờ Việt Nam', () => {
    const csv = rosterToCsv({
      lop: section,
      sinh_vien: [
        {
          ma_sv: 'SV22001',
          ho_ten: 'Nguyễn Văn An',
          lop: 'KTPM2022',
          khoa: 'K22',
          thoi_gian_dang_ky: '2026-11-16T01:30:00Z',
        },
      ],
    })
    expect(csv).toContain('Sĩ số,1/60')
    expect(csv).toContain('1,SV22001,Nguyễn Văn An,KTPM2022,K22,')
    expect(csv).toMatch(/08:30/)
  })
})
