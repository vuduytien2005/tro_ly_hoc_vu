import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Drawer, Switch } from './ui'

function Page() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Xem chi tiết</button>
      <button>Nút phía sau</button>
      {open && (
        <Drawer title="Nhật ký số 5" onClose={() => setOpen(false)}>
          <button>Sao chép</button>
          <textarea aria-label="Ghi chú" />
        </Drawer>
      )}
    </>
  )
}

async function openDrawer() {
  const user = userEvent.setup()
  // StrictMode như khi chạy thật: effect chạy hai lần
  render(
    <StrictMode>
      <Page />
    </StrictMode>,
  )
  await user.click(screen.getByRole('button', { name: 'Xem chi tiết' }))
  return user
}

describe('Drawer', () => {
  it('có tên theo tiêu đề và nhận tiêu điểm khi mở', async () => {
    await openDrawer()
    const dialog = screen.getByRole('dialog', { name: 'Nhật ký số 5' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(dialog)
  })

  it('Tab và Shift+Tab đi vòng trong ngăn, không ra trang phía sau', async () => {
    const user = await openDrawer()
    const close = screen.getByRole('button', { name: 'Đóng' })
    const note = screen.getByRole('textbox', { name: 'Ghi chú' })
    await user.tab()
    expect(document.activeElement).toBe(close)
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(note)
    await user.tab()
    expect(document.activeElement).toBe(close)
  })

  it('Esc đóng ngăn và trả tiêu điểm về nút đã mở', async () => {
    const user = await openDrawer()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Xem chi tiết' }))
  })

  it('đang gõ trong ô nhiều dòng thì Esc không đóng (khỏi mất chữ)', async () => {
    const user = await openDrawer()
    await user.type(screen.getByRole('textbox', { name: 'Ghi chú' }), 'abc{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeNull()
  })
})

describe('Switch', () => {
  it('đọc được trạng thái và bật bằng phím cách', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Switch checked={false} onChange={onChange} label="Bật register_course" />)
    const sw = screen.getByRole('switch', { name: 'Bật register_course' })
    expect(sw.getAttribute('aria-checked')).toBe('false')
    sw.focus()
    await user.keyboard(' ')
    expect(onChange).toHaveBeenCalledWith(true)
  })
})
