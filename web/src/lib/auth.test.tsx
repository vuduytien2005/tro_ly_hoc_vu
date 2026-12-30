import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuth } from './auth'
import { AuthProvider } from './AuthProvider'

function LogoutButton() {
  const { logout } = useAuth()
  return <button onClick={logout}>Đăng xuất</button>
}

const client = new QueryClient()

beforeEach(() => {
  client.setQueryData(['conversations'], ['giữ'])
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>
    </QueryClientProvider>,
  )
})
afterEach(() => vi.unstubAllGlobals())

it('mất mạng lúc đăng xuất: báo rõ là CHƯA đăng xuất, vì cookie phiên vẫn còn', async () => {
  const alert = vi.fn()
  vi.stubGlobal('alert', alert)
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('rớt mạng')))
  fireEvent.click(screen.getByText('Đăng xuất'))
  await act(async () => {})
  expect(alert).toHaveBeenCalledWith(expect.stringContaining('Chưa đăng xuất được'))
  expect(client.getQueryData(['conversations'])).toEqual(['giữ'])
})

it('đăng xuất thành công thì xóa dữ liệu đã tải', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 204 })))
  fireEvent.click(screen.getByText('Đăng xuất'))
  await act(async () => {})
  expect(client.getQueryData(['conversations'])).toBeUndefined()
})
