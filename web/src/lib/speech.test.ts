import { describe, expect, it } from 'vitest'
import { joinResults, mergeTranscript, speechErrorMessage } from './speech'

describe('mergeTranscript', () => {
  it('ô trống -> chỉ phần vừa nói', () => {
    expect(mergeTranscript('', ' điểm rèn luyện ', 2000)).toBe('điểm rèn luyện')
  })

  it('nối sau phần đã gõ bằng một dấu cách', () => {
    expect(mergeTranscript('Cho em hỏi ', 'lịch thi', 2000)).toBe('Cho em hỏi lịch thi')
  })

  it('chưa nói gì -> giữ nguyên chữ đã gõ', () => {
    expect(mergeTranscript('Cho em hỏi ', '  ', 2000)).toBe('Cho em hỏi ')
  })

  it('cắt theo giới hạn ký tự', () => {
    expect(mergeTranscript('abc', 'defgh', 6)).toBe('abc de')
  })
})

describe('joinResults', () => {
  it('ghép các đoạn theo thứ tự', () => {
    expect(joinResults([{ 0: { transcript: 'học phí' } }, { 0: { transcript: ' kỳ này' } }])).toBe(
      'học phí kỳ này',
    )
  })
})

describe('speechErrorMessage', () => {
  it('tự bấm dừng thì không báo lỗi', () => {
    expect(speechErrorMessage('aborted')).toBeNull()
  })

  it('bị chặn micro -> hướng dẫn cho phép', () => {
    expect(speechErrorMessage('not-allowed')).toContain('micro')
  })

  it('mã lạ -> câu chung', () => {
    expect(speechErrorMessage('xyz')).toContain('thử lại')
  })
})
