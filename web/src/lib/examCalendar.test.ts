import { describe, expect, it } from 'vitest'
import { examFileName, examsToIcs } from './examCalendar'

const exam = {
  ma_lop: 'SE105.01',
  ten_hp: 'Phát triển ứng dụng web',
  ngay_thi: '2027-01-05',
  gio: '07:30',
  phong: 'A1.203',
  hinh_thuc: 'tu_luan',
}
const NOW = new Date('2026-11-26T03:00:00Z')

describe('examsToIcs', () => {
  const ics = examsToIcs([exam], '2026-2027-HK1', NOW)
  const lines = ics.split('\r\n')

  it('tệp iCalendar hợp lệ: CRLF, một VEVENT mỗi lịch thi', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('giờ Việt Nam đổi sang UTC; mặc định 90 phút', () => {
    expect(lines).toContain('DTSTART:20270105T003000Z')
    expect(lines).toContain('DTEND:20270105T020000Z')
    expect(lines).toContain('DTSTAMP:20261126T030000Z')
  })

  it('tiêu đề, phòng, mã lớp, hình thức; UID ổn định để nhập lại không bị trùng', () => {
    expect(lines).toContain('SUMMARY:Thi: Phát triển ứng dụng web')
    expect(lines).toContain('LOCATION:Phòng A1.203')
    expect(ics).toContain('Lớp SE105.01')
    expect(ics).toContain('Tự luận')
    expect(lines).toContain('UID:thi-SE105.01-2027-01-05-0730@tro-ly-hoc-vu')
  })

  it('nhắc trước 1 ngày', () => {
    expect(lines).toContain('BEGIN:VALARM')
    expect(lines).toContain('TRIGGER:-P1D')
  })

  it('thoát ký tự đặc biệt theo RFC 5545 (dấu phẩy, chấm phẩy)', () => {
    const ics = examsToIcs([{ ...exam, ten_hp: 'Toán rời rạc, đại số; tổ hợp' }], 'x', NOW)
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded).toContain(String.raw`SUMMARY:Thi: Toán rời rạc\, đại số\; tổ hợp`)
  })

  it('bỏ qua lịch thi thiếu ngày/giờ hợp lệ', () => {
    const out = examsToIcs([{ ...exam, gio: '' }, exam], 'x', NOW)
    expect(out.split('BEGIN:VEVENT')).toHaveLength(2)
  })
})

describe('examFileName', () => {
  it('theo học kỳ', () => {
    expect(examFileName('2026-2027-HK1')).toBe('lich-thi_2026-2027-HK1.ics')
  })
})

describe('gập dòng dài', () => {
  it('mọi dòng ≤ 75 byte, dòng tiếp nối bắt đầu bằng dấu cách, nối lại ra đúng nội dung', () => {
    const name = 'Phương pháp nghiên cứu khoa học trong công nghệ phần mềm ứng dụng'
    const ics = examsToIcs([{ ...exam, ten_hp: name }], 'x', NOW)
    const enc = new TextEncoder()
    for (const l of ics.split('\r\n')) expect(enc.encode(l).length).toBeLessThanOrEqual(75)
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded).toContain(`SUMMARY:Thi: ${name}`)
  })
})
