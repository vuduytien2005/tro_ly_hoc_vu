// Xuất CSV trang Lớp học phần (bổ sung 30/11/2026): danh sách lớp của học kỳ và danh sách sinh
// viên của một lớp. Cùng định dạng với CSV Thống kê / Nhật ký: BOM UTF-8 (Excel đọc đúng tiếng
// Việt), CRLF, chống công thức Excel (csvCell).
import type { Section, SectionRoster } from './sections'
import { csvCell } from './statsCsv'

const BOM = '﻿'
const VN_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
})

type Cell = string | number | null | undefined

function toCsv(rows: Cell[][]): string {
  return BOM + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function sectionsToCsv(sections: Section[]): string {
  return toCsv([
    [
      'Mã lớp',
      'Mã HP',
      'Tên học phần',
      'Tín chỉ',
      'Học kỳ',
      'Giảng viên',
      'Lịch học',
      'Đã đăng ký',
      'Sĩ số tối đa',
      'Còn trống',
    ],
    ...sections.map((s) => [
      s.ma_lop,
      s.ma_hp,
      s.ten_hp,
      s.tin_chi,
      s.hoc_ky,
      s.giang_vien,
      s.lich,
      s.da_dang_ky,
      s.si_so_toi_da,
      s.con_trong,
    ]),
  ])
}

export function rosterToCsv(roster: SectionRoster): string {
  const l = roster.lop
  return toCsv([
    ['Lớp', l.ma_lop],
    ['Học phần', `${l.ma_hp} - ${l.ten_hp}`],
    ['Giảng viên', l.giang_vien],
    ['Lịch học', l.lich],
    ['Sĩ số', `${roster.sinh_vien.length}/${l.si_so_toi_da}`],
    [],
    ['STT', 'Mã SV', 'Họ tên', 'Lớp', 'Khóa', 'Đăng ký lúc'],
    ...roster.sinh_vien.map((sv, i) => [
      i + 1,
      sv.ma_sv,
      sv.ho_ten,
      sv.lop,
      sv.khoa,
      VN_TIME.format(new Date(sv.thoi_gian_dang_ky)),
    ]),
  ])
}

export const sectionsFileName = (maHocKy: string) => `lop-hoc-phan_${maHocKy}.csv`
export const rosterFileName = (maLop: string) => `danh-sach-sv_${maLop}.csv`
