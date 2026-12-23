import { describe, expect, it } from 'vitest'
import { turnAnnouncement } from './announce'

const done = { asked: true, busy: false, failed: false, cards: 0 }

describe('turnAnnouncement', () => {
  it('báo khi trả lời xong', () => {
    expect(turnAnnouncement(done)).toBe('Trợ lý đã trả lời xong.')
  })
  it('nhắc có thẻ chờ xác nhận', () => {
    expect(turnAnnouncement({ ...done, cards: 1 })).toContain('chờ em xác nhận')
  })
  it('im lặng khi chưa hỏi, đang trả lời hoặc gặp lỗi (lỗi đã có role="alert")', () => {
    expect(turnAnnouncement({ ...done, asked: false })).toBe('')
    expect(turnAnnouncement({ ...done, busy: true })).toBe('')
    expect(turnAnnouncement({ ...done, failed: true })).toBe('')
  })
})
