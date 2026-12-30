import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../lib/AuthProvider'
import type { Message, MessagesResponse, PendingAction } from '../lib/types'
import ChatPage from './ChatPage'

// Cả trang chat trên trình duyệt giả lập, backend thay bằng fetch giả: các tình huống mạng chậm,
// rớt mạng, bấm nhanh hai lần mà test hàm thuần không thấy được.

type Reply = Response | Promise<Response>
let routes: Record<string, () => Reply>
let calls: string[]
let client: QueryClient

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const sse = (...events: [string, unknown][]) =>
  new Response(events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(''))

function deferred() {
  let resolve!: (r: Response) => void
  const promise = new Promise<Response>((r) => (resolve = r))
  return { promise, resolve }
}

const message = (id: number, vai_tro: Message['vai_tro'], noi_dung: string): Message => ({
  id,
  vai_tro,
  noi_dung,
  trich_dan: null,
  danh_gia: null,
  created_at: '2026-12-23T09:00:00+07:00',
})
const messages = (tin_nhan: Message[], cards: PendingAction[] = []): MessagesResponse => ({
  tin_nhan,
  hanh_dong_cho_xac_nhan: cards,
})
const card = (over: Partial<PendingAction> = {}): PendingAction => ({
  ma: 'the-1',
  ten_cong_cu: 'register_course',
  mo_ta: 'Đăng ký lớp IT004.02',
  het_han_luc: new Date(Date.now() + 600_000).toISOString(),
  ...over,
})

function open(path: string) {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:id" element={<ChatPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function ask(text: string) {
  fireEvent.change(screen.getByLabelText('Nội dung tin nhắn'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  calls = []
  routes = {}
  vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${path}`
    calls.push(key)
    return Promise.resolve(routes[key]?.() ?? json({ detail: 'không có', code: 'X' }, 404))
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('ChatPage khi mạng chậm hoặc rớt', () => {
  it('bấm đúp câu gợi ý chỉ tạo một cuộc trò chuyện', async () => {
    routes['POST /api/conversations'] = () => deferred().promise
    open('/chat')
    const suggestion = screen.getAllByRole('button').find((b) => b.className.includes('min-h-12'))!
    fireEvent.click(suggestion)
    fireEvent.click(suggestion)
    await act(async () => {})
    expect(calls.filter((c) => c === 'POST /api/conversations')).toHaveLength(1)
  })

  it('hỏi tiếp ngay khi câu trước vừa xong: câu đang trả lời không biến mất', async () => {
    const reload = deferred()
    const second = deferred()
    const gets = [() => json(messages([])), () => reload.promise]
    const posts = [() => sse(['token', { text: 'Trả lời một' }]), () => second.promise]
    routes['GET /api/conversations/5/messages'] = () => (gets.shift() ?? (() => reload.promise))()
    routes['POST /api/conversations/5/messages'] = () => posts.shift()!()
    open('/chat/5')
    await waitFor(() => expect(calls).toContain('GET /api/conversations/5/messages'))
    ask('Câu một')
    await screen.findByText('Trả lời một')
    await screen.findByText(/vừa xong/)
    ask('Câu hai')
    await act(async () => {
      reload.resolve(json(messages([message(1, 'user', 'Câu một'), message(2, 'assistant', 'Trả lời một')])))
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(screen.getByText('Câu hai')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Dừng trả lời' })).toBeTruthy()
  })

  it('tải lại tin nhắn thất bại thì vẫn giữ cuộc trò chuyện đang hiện', async () => {
    const gets = [() => json(messages([message(1, 'user', 'Câu cũ'), message(2, 'assistant', 'Trả lời cũ')]))]
    routes['GET /api/conversations/5/messages'] = () => (gets.shift() ?? (() => json({}, 503)))()
    open('/chat/5')
    await screen.findAllByText('Trả lời cũ')
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['messages', 5] })
      await new Promise((r) => setTimeout(r, 30)) // chờ trang vẽ lại theo trạng thái lỗi
    })
    expect(client.getQueryState(['messages', 5])?.status).toBe('error')
    expect(screen.queryAllByText('Trả lời cũ')).not.toHaveLength(0)
  })

  it('cuộc trò chuyện không còn thì báo không tìm thấy', async () => {
    open('/chat/5')
    expect(await screen.findByText('Không tìm thấy cuộc trò chuyện.')).toBeTruthy()
  })
})

describe('Thẻ xác nhận trên trang chat', () => {
  beforeEach(() => {
    routes['GET /api/conversations/5/messages'] = () =>
      json(messages([message(1, 'user', 'Đăng ký giúp em')], [card()]))
  })

  it('rớt mạng lúc bấm Xác nhận: báo lỗi và bấm lại được', async () => {
    routes['POST /api/actions/the-1/confirm'] = () => Promise.reject(new TypeError('rớt mạng'))
    open('/chat/5')
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }))
    expect(await screen.findByText(/Không kết nối được máy chủ trợ lý/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Xác nhận' })).toBeTruthy()
  })

  it('rớt mạng lúc bấm Hủy: bấm lại được', async () => {
    routes['POST /api/actions/the-1/cancel'] = () => Promise.reject(new TypeError('rớt mạng'))
    open('/chat/5')
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy' }))
    expect(await screen.findByText(/Không hủy được/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeTruthy()
  })

  it('thẻ đã xử lý ở nơi khác (409): báo lỗi, không cho bấm lại', async () => {
    routes['POST /api/actions/the-1/confirm'] = () =>
      json({ detail: 'Thao tác này đã xác nhận trước đó.', code: 'HANH_DONG_DA_XU_LY' }, 409)
    open('/chat/5')
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }))
    expect(await screen.findByText(/đã xác nhận trước đó/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Xác nhận' })).toBeNull()
  })

  it('gửi biểu mẫu bổ sung xong thì trang Thủ tục đọc lại dữ liệu', async () => {
    routes['GET /api/conversations/5/messages'] = () =>
      json(
        messages([message(1, 'user', 'Bảo lưu')], [
          card({ bo_sung: { thong_diep: 'Điền liên hệ', schema: { type: 'object', properties: {} } } }),
        ]),
      )
    routes['POST /api/actions/the-1/input'] = () => sse(['done', { tin_nhan_id: 9 }])
    client.setQueryData(['my-requests', ''], { don: [] })
    open('/chat/5')
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi thông tin' }))
    await waitFor(() =>
      expect(client.getQueryState(['my-requests', ''])?.isInvalidated).toBe(true),
    )
  })
})
