import { describe, expect, it } from 'vitest'
import {
  citationLocation,
  citationNumber,
  editableQuestionId,
  formatRemaining,
  isNearBottom,
  messageLink,
  targetMessageId,
  linkCitations,
  unansweredQuestion,
} from './format'
import type { Citation, Message } from './types'

const cite = (so: number): Citation => ({
  so,
  doan_id: so,
  van_ban_id: 1,
  van_ban: 'Quy chế đào tạo',
  phien_ban: '2022',
  dieu: 'Điều 12',
  khoan: 'Khoản 2',
  trang: 5,
  trich_doan: '...',
})

describe('linkCitations', () => {
  it('chỉ đổi các [n] có trong danh sách nguồn', () => {
    expect(linkCitations('Phải học lại [1], xem thêm [3].', [cite(1)])).toBe(
      'Phải học lại [\\[1\\]](#cite-1), xem thêm [3].',
    )
  })

  it('giữ nguyên liên kết markdown [n](url) và văn bản khi không có nguồn', () => {
    expect(linkCitations('[1](http://x)', [cite(1)])).toBe('[1](http://x)')
    expect(linkCitations('Theo [1]', [])).toBe('Theo [1]')
    expect(linkCitations('Theo [1]', null)).toBe('Theo [1]')
  })

  it('tách trích dẫn gộp [1, 2]', () => {
    expect(linkCitations('Phải học lại [1, 2].', [cite(1), cite(2)])).toBe(
      'Phải học lại [\\[1\\]](#cite-1)[\\[2\\]](#cite-2).',
    )
  })

  it('đọc lại số trích dẫn từ href', () => {
    expect(citationNumber('#cite-12')).toBe(12)
    expect(citationNumber('https://a.b')).toBeNull()
    expect(citationNumber(undefined)).toBeNull()
  })

  it('ghép vị trí Điều, Khoản, trang', () => {
    expect(citationLocation(cite(1))).toBe('Điều 12, Khoản 2, trang 5')
    expect(citationLocation({ ...cite(1), khoan: null, trang: null })).toBe('Điều 12')
  })
})

describe('formatRemaining', () => {
  it('định dạng mm:ss, làm tròn lên, không âm', () => {
    expect(formatRemaining(581_000)).toBe('09:41')
    expect(formatRemaining(600_000)).toBe('10:00')
    expect(formatRemaining(400)).toBe('00:01')
    expect(formatRemaining(-5000)).toBe('00:00')
  })
})

describe('unansweredQuestion', () => {
  let n = 0
  const msg = (vai_tro: Message['vai_tro'], noi_dung: string): Message => ({
    id: ++n,
    vai_tro,
    noi_dung,
    trich_dan: null,
    danh_gia: null,
    created_at: '2026-11-25T16:32:00+07:00',
  })

  it('câu hỏi cuối chưa có trả lời (lượt bị lỗi, vd mô hình hết hạn mức) -> trả về câu hỏi', () => {
    expect(
      unansweredQuestion([msg('user', 'Chào'), msg('assistant', 'Chào em'), msg('user', 'GPA?')]),
    ).toBe('GPA?')
    // tin trợ lý rỗng (chỉ gọi công cụ rồi đứt) không tính là đã trả lời
    expect(unansweredQuestion([msg('user', 'Lịch thi'), msg('assistant', '  ')])).toBe('Lịch thi')
  })

  it('đã trả lời, rỗng, hoặc tin Xác nhận / Hủy (không gửi lại được) -> null', () => {
    expect(unansweredQuestion([])).toBeNull()
    expect(unansweredQuestion([msg('user', 'Hỏi'), msg('assistant', 'Đáp')])).toBeNull()
    expect(unansweredQuestion([msg('user', 'Xác nhận: Nộp đơn')])).toBeNull()
    expect(unansweredQuestion([msg('user', 'Hủy: Nộp đơn')])).toBeNull()
  })
})

describe('editableQuestionId', () => {
  const msg = (id: number, vai_tro: Message['vai_tro'], noi_dung: string): Message => ({
    id,
    vai_tro,
    noi_dung,
    trich_dan: null,
    danh_gia: null,
    created_at: '2026-12-03T09:00:00+07:00',
  })

  it('câu hỏi cuối của sinh viên (kể cả chưa có trả lời) -> id của nó', () => {
    const history = [msg(1, 'user', 'A'), msg(2, 'assistant', 'a'), msg(3, 'user', 'B')]
    expect(editableQuestionId(history, 0)).toBe(3)
    expect(editableQuestionId([...history, msg(4, 'assistant', 'b')], 0)).toBe(3)
  })

  it('còn thẻ chờ xác nhận, tin Xác nhận / Hủy, hoặc chưa có câu hỏi -> null', () => {
    expect(
      editableQuestionId([msg(1, 'user', 'Đăng ký'), msg(2, 'assistant', 'Thẻ')], 1),
    ).toBeNull()
    expect(editableQuestionId([msg(1, 'user', 'Xác nhận: Nộp đơn')], 0)).toBeNull()
    expect(editableQuestionId([msg(1, 'user', 'Hủy: Nộp đơn')], 0)).toBeNull()
    expect(editableQuestionId([], 0)).toBeNull()
  })
})

describe('targetMessageId / messageLink', () => {
  it('đọc ?tin=<id> hợp lệ; thiếu, sai, số 0, số âm -> null', () => {
    expect(targetMessageId(messageLink(5, 42).split('?')[1])).toBe(42)
    expect(targetMessageId('?tin=42&x=1')).toBe(42)
    for (const bad of [
      '',
      '?tin=',
      '?tin=abc',
      '?tin=0',
      '?tin=-3',
      '?tin=1.5',
      '?tin=99999999999999999',
    ])
      expect(targetMessageId(bad)).toBeNull()
  })
})

describe('isNearBottom', () => {
  it('cách đáy dưới ngưỡng (mặc định 80px) -> đang ở cuối, tiếp tục tự cuộn', () => {
    expect(isNearBottom({ scrollTop: 920, clientHeight: 500, scrollHeight: 1480 })).toBe(true)
    expect(isNearBottom({ scrollTop: 0, clientHeight: 500, scrollHeight: 500 })).toBe(true)
  })

  it('đã cuộn lên đọc lại -> không tự cuộn (hiện nút "Cuộn xuống cuối")', () => {
    expect(isNearBottom({ scrollTop: 200, clientHeight: 500, scrollHeight: 1480 })).toBe(false)
  })
})
