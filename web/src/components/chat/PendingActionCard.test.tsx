import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PendingAction } from '../../lib/types'
import { PendingActionCard, type CardState } from './PendingActionCard'

const NOW = new Date('2026-12-23T09:00:00+07:00')

const action: PendingAction = {
  ma: 'the-1',
  ten_cong_cu: 'register_course',
  mo_ta: 'Đăng ký lớp IT004.02 — Cơ sở dữ liệu',
  het_han_luc: '2026-12-23T09:10:00+07:00',
}

function show(over: Partial<PendingAction> = {}, state: CardState = 'cho', error?: string) {
  const handlers = { onConfirm: vi.fn(), onCancel: vi.fn(), onSubmitInput: vi.fn() }
  render(
    <PendingActionCard action={{ ...action, ...over }} state={state} error={error} {...handlers} />,
  )
  return handlers
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('PendingActionCard (quy tắc 2: chỉ thực hiện khi sinh viên bấm Xác nhận)', () => {
  it('hiện thẻ thôi thì chưa thực hiện gì', () => {
    const h = show()
    expect(screen.getByText(action.mo_ta)).toBeTruthy()
    expect(h.onConfirm).not.toHaveBeenCalled()
    expect(h.onCancel).not.toHaveBeenCalled()
  })

  it('mỗi nút gọi đúng việc của nó', () => {
    const h = show()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(h.onCancel).toHaveBeenCalledTimes(1)
    expect(h.onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }))
    expect(h.onConfirm).toHaveBeenCalledTimes(1)
  })

  it('quá 10 phút thì mất nút Xác nhận', () => {
    show()
    act(() => vi.advanceTimersByTime(10 * 60_000 + 1000))
    expect(screen.queryByRole('button', { name: 'Xác nhận' })).toBeNull()
    expect(screen.getByText(/Đã hết hạn/)).toBeTruthy()
  })

  it.each(['dang_xu_ly', 'da_xac_nhan', 'da_huy'] as const)(
    'trạng thái %s không bấm xác nhận lại được',
    (state) => {
      show({}, state)
      expect(screen.queryByRole('button')).toBeNull()
    },
  )

  it('trợ lý tự đề xuất thì có cảnh báo', () => {
    show({ canh_bao: { ma: ['chua_yeu_cau'], thong_diep: 'Trợ lý tự đề xuất thao tác này' } })
    expect(screen.getByRole('alert').textContent).toContain('Trợ lý tự đề xuất')
  })

  it('biểu mẫu bổ sung: thiếu ô bắt buộc thì không gửi và báo lỗi gắn với ô', () => {
    const h = show({
      bo_sung: {
        thong_diep: 'Nhà trường cần số điện thoại liên hệ',
        schema: {
          type: 'object',
          properties: { so_dien_thoai: { type: 'string', title: 'Số điện thoại' } },
          required: ['so_dien_thoai'],
        },
      },
    })
    expect(screen.queryByRole('button', { name: 'Xác nhận' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi thông tin' }))
    expect(h.onSubmitInput).not.toHaveBeenCalled()
    const input = screen.getByLabelText(/Số điện thoại/)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const ids = input.getAttribute('aria-describedby')!.split(' ')
    expect(ids.some((id) => document.getElementById(id)?.className.includes('text-err'))).toBe(true)

    fireEvent.change(input, { target: { value: '0912345678' } })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi thông tin' }))
    expect(h.onSubmitInput).toHaveBeenCalledWith({ so_dien_thoai: '0912345678' })
  })
})
