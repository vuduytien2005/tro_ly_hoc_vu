import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import ProceduresPage from './ProceduresPage'

vi.mock('../lib/auth', () => ({ useAuth: () => ({ user: { id: 1, ma_sv: 'SV21001' } }) }))

const row = {
  ma_don: 'DT-1',
  loai_don: 'Câu hỏi gửi cán bộ',
  trang_thai: 'hoàn tất',
  ma_trang_thai: 'hoan_tat',
  tao_boi: 'Trợ lý AI',
  ngay_tao: '2026-11-20',
}
const detail = {
  ...row,
  ma_loai_don: 'hoi_dap',
  noi_dung: { cau_hoi: 'Xin thêm chỗ' },
  ghi_chu_xu_ly: 'Đã thêm chỗ',
  cap_nhat_luc: '2026-11-20T09:00:00+07:00',
  thong_bao: '',
}

function Chat() {
  return <p>chat: {(useLocation().state as { prefill: string }).prefill}</p>
}

function open(lop_da_mo?: string) {
  vi.stubGlobal('fetch', async (url: string) =>
    new Response(
      JSON.stringify(
        String(url).includes('/requests/')
          ? detail
          : { don: [{ ...row, ...(lop_da_mo ? { lop_da_mo } : {}) }], thong_bao: '' },
      ),
      { headers: { 'Content-Type': 'application/json' } },
    ),
  )
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/thu-tuc?don=DT-1']}>
        <Routes>
          <Route path="/thu-tuc" element={<ProceduresPage />} />
          <Route path="/chat" element={<Chat />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
afterEach(() => vi.unstubAllGlobals())

it('lớp đã có chỗ: bấm nút là sang chat với câu nhờ đăng ký soạn sẵn', async () => {
  open('SE202.01')
  fireEvent.click(await screen.findByText('DT-1'))
  fireEvent.click(await screen.findByRole('button', { name: /Nhờ trợ lý đăng ký lớp SE202\.01/ }))
  expect(await screen.findByText('chat: Đăng ký giúp em lớp SE202.01.')).toBeTruthy()
})

it('không có lớp chờ đăng ký thì không hiện nút', async () => {
  open()
  fireEvent.click(await screen.findByText('DT-1'))
  expect(await screen.findByText('Đã thêm chỗ')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Nhờ trợ lý đăng ký/ })).toBeNull()
})
