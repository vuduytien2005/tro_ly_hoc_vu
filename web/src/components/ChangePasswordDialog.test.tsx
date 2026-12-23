import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ChangePasswordDialog from './ChangePasswordDialog'

afterEach(() => vi.unstubAllGlobals())

describe('ChangePasswordDialog', () => {
  it('mở ra là gõ được ngay vào ô mật khẩu hiện tại', () => {
    render(
      <StrictMode>
        <ChangePasswordDialog onClose={() => {}} />
      </StrictMode>,
    )
    expect(document.activeElement).toBe(screen.getByLabelText('Mật khẩu hiện tại'))
  })

  it('nhập lại không khớp thì báo lỗi, không gửi lên backend', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<ChangePasswordDialog onClose={() => {}} />)
    await user.type(screen.getByLabelText('Mật khẩu hiện tại'), 'MatKhauCu1')
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'MatKhauMoi1')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu mới'), 'KhacHoanToan1')
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }))
    expect(screen.getByRole('alert').textContent).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
