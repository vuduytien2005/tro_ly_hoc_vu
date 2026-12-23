import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Composer } from './Composer'

const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Nội dung tin nhắn' })

describe('Composer', () => {
  it('Enter gửi và xóa ô nhập', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    render(<Composer disabled={false} onSend={onSend} />)
    await user.type(box(), '  Lịch thi của em?  {Enter}')
    expect(onSend).toHaveBeenCalledExactlyOnceWith('Lịch thi của em?')
    expect(box().value).toBe('')
  })

  it('Shift+Enter xuống dòng, không gửi', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    render(<Composer disabled={false} onSend={onSend} />)
    await user.type(box(), 'dòng 1{Shift>}{Enter}{/Shift}dòng 2')
    expect(onSend).not.toHaveBeenCalled()
    expect(box().value).toBe('dòng 1\ndòng 2')
  })

  it('đang gõ dấu tiếng Việt bằng bộ gõ thì Enter không gửi', () => {
    const onSend = vi.fn()
    render(<Composer disabled={false} onSend={onSend} />)
    fireEvent.change(box(), { target: { value: 'học phí' } })
    const enter = createEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    fireEvent(box(), enter)
    expect(onSend).not.toHaveBeenCalled()
  })

  it('câu soạn sẵn chỉ điền vào ô, không tự gửi', () => {
    const onSend = vi.fn()
    const { rerender } = render(<Composer disabled={false} onSend={onSend} draft={null} />)
    rerender(
      <Composer disabled={false} onSend={onSend} draft={{ text: 'Đăng ký thêm SE105.02', n: 1 }} />,
    )
    expect(box().value).toBe('Đăng ký thêm SE105.02')
    expect(onSend).not.toHaveBeenCalled()
  })

  it('mất mạng thì chưa gửi, chữ vẫn còn', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    render(<Composer disabled={false} onSend={onSend} sendBlocked="Đang mất mạng" />)
    await user.type(box(), 'Học phí của em{Enter}')
    expect(onSend).not.toHaveBeenCalled()
    expect(box().value).toBe('Học phí của em')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Gửi' }).disabled).toBe(true)
  })

  it('trợ lý đang trả lời thì nút Gửi đổi thành nút Dừng', async () => {
    const user = userEvent.setup()
    const onStop = vi.fn()
    render(<Composer disabled onSend={() => {}} onStop={onStop} />)
    expect(screen.queryByRole('button', { name: 'Gửi' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Dừng trả lời' }))
    expect(onStop).toHaveBeenCalledTimes(1)
  })

  it('đổi hội thoại thì hiện lại đúng nháp của hội thoại đó', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Composer disabled={false} onSend={() => {}} draftKey="a" />)
    await user.type(box(), 'nháp A')
    rerender(<Composer disabled={false} onSend={() => {}} draftKey="b" />)
    expect(box().value).toBe('')
    rerender(<Composer disabled={false} onSend={() => {}} draftKey="a" />)
    expect(box().value).toBe('nháp A')
  })
})
