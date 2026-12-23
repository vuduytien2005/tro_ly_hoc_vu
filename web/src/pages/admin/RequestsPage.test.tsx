import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StaffRequest } from '../../lib/adminTypes'
import { ReviewDrawer } from './RequestsPage'

const request: StaffRequest = {
  ma_don: 'DT-2026-0203',
  loai_don: 'hoi_dap',
  noi_dung: { cau_hoi: 'Em xin mở lớp cho học phần SE202', phong_ban: 'dao_tao' },
  trang_thai: 'moi_tao',
  ghi_chu_xu_ly: null,
  tao_boi: 'tro_ly_ai',
  created_at: '2026-11-20T09:00:00+07:00',
  updated_at: '2026-11-20T09:00:00+07:00',
  ma_sv: 'SV21001',
  ho_ten: 'Lê Thị C',
}
const full = {
  ma_lop: 'SE202.01', ma_hp: 'SE202', ten_hp: 'Điện toán đám mây', tin_chi: 3,
  hoc_ky: '2026-2027-HK2', giang_vien: 'ThS. A', thu: 4, tiet_bat_dau: 1, tiet_ket_thuc: 3,
  phong: 'A2.110', lich: 'Thứ 4, tiết 1-3', si_so_toi_da: 2, da_dang_ky: 2, con_trong: 0,
}
let sections: (typeof full)[]
let failSection: boolean
let sent: { key: string; body: Record<string, unknown> }[]

function open(over: Partial<StaffRequest> = {}) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ReviewDrawer request={{ ...request, ...over }} onClose={() => {}} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const note = () => screen.getByLabelText(/Nội dung trả lời/) as HTMLTextAreaElement

beforeEach(() => {
  sections = [full]
  sent = []
  failSection = false
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : {}
    if (method !== 'GET') sent.push({ key: `${method} ${path}`, body })
    const reply = (data: unknown) => new Response(JSON.stringify(data))
    if (path === '/api/admin/sections/courses')
      return reply([{ ma_hp: 'SE202', ten_hp: 'Điện toán đám mây', tin_chi: 3 }])
    if (path === '/api/admin/sections' && method === 'GET')
      return reply({ hoc_ky: { ma_hoc_ky: '2026-2027-HK2', ten: 'HK2' }, tong: 1, lop: sections })
    if (path === '/api/admin/sections')
      return reply({ ...full, ...body, da_dang_ky: 0, con_trong: 50, de_nghi_da_tra_loi: [request.ma_don] })
    if (path === '/api/admin/sections/SE202.01') {
      if (failSection)
        return new Response(JSON.stringify({ detail: 'Lớp đang bị khóa', code: 'X' }), { status: 409 })
      sections = [{ ...full, si_so_toi_da: 5, con_trong: 3 }]
      return reply(sections[0])
    }
    if (path.startsWith('/api/admin/requests?'))
      return reply({ don: [{ ...request, trang_thai: 'hoan_tat', ghi_chu_xu_ly: 'Đã mở lớp SE202.02' }] })
    return reply({ ...request, ...body })
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('Đơn xin mở lớp', () => {
  it('lớp đầy: "Thêm 1 chỗ và trả lời" thêm chỗ trước, rồi mới gửi lời nhắn', async () => {
    open({ noi_dung: { cau_hoi: 'Lớp SE202.01 đã hết chỗ, em xin mở thêm chỗ', phong_ban: 'dao_tao' } })
    await screen.findByText(/2\/2 \(đã đầy\)/)
    fireEvent.change(note(), { target: { value: 'Đồng ý mở thêm slot' } })
    fireEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm 1 chỗ vào SE202.01 và trả lời' }))
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[0]).toEqual({
      key: 'PATCH /api/admin/sections/SE202.01',
      body: { si_so_toi_da: 3 },
    })
    expect(sent[1].body.trang_thai).toBe('hoan_tat')
    expect(sent[1].body.lop_da_mo).toBe('SE202.01')
    expect(sent[1].body.ghi_chu_xu_ly).toMatch(/^Đồng ý mở thêm slot\n.*SE202\.01/)
  })

  it('thêm chỗ thất bại thì KHÔNG gửi lời nhắn', async () => {
    failSection = true
    open()
    await screen.findByText(/2\/2 \(đã đầy\)/)
    fireEvent.change(note(), { target: { value: 'Đồng ý' } })
    fireEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
    fireEvent.click(screen.getByRole('button', { name: /Thêm 1 chỗ/ }))
    expect(await screen.findByText('Lớp đang bị khóa')).toBeTruthy()
    expect(sent.map((s) => s.key)).toEqual(['PATCH /api/admin/sections/SE202.01'])
  })

  it('lớp còn đầy: bấm Trả lời thì hỏi lại, chưa gửi; chọn "Chỉ trả lời" mới gửi', async () => {
    open()
    await screen.findByText(/2\/2 \(đã đầy\)/)
    fireEvent.change(note(), { target: { value: 'Mở lớp' } })
    fireEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
    expect(screen.getByText(/SE202 vẫn hết chỗ/)).toBeTruthy()
    expect(sent).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Chỉ trả lời, không thêm chỗ' }))
    await waitFor(() => expect(sent[0]?.key).toBe('PATCH /api/admin/requests/DT-2026-0203'))
    expect(sent[0].body).not.toHaveProperty('lop_da_mo')
  })

  it('thêm chỗ: chỉ sửa sĩ số, giữ chữ đang gõ, soạn sẵn lời nhắn rồi trả lời không bị cản', async () => {
    open()
    const add = await screen.findByRole('button', { name: 'Thêm chỗ lớp SE202.01' })
    fireEvent.change(note(), { target: { value: 'Chào em.' } })
    fireEvent.click(add)
    fireEvent.change(screen.getByLabelText('Sĩ số tối đa'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xong' }))
    expect(sent).toEqual([{ key: 'PATCH /api/admin/sections/SE202.01', body: { si_so_toi_da: 5 } }])
    expect(note().value).toMatch(/^Chào em\.\n.*SE202\.01.*còn 3 chỗ/)
    await screen.findByText(/2\/5 \(còn 3 chỗ\)/)
    fireEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
    await waitFor(() => expect(sent[1]?.body.trang_thai).toBe('hoan_tat'))
    expect(sent[1].body.lop_da_mo).toBe('SE202.01')
  })

  it('mở lớp mới: điền sẵn mã lớp kế tiếp, đơn được trả lời tự động', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Mở lớp mới môn SE202' }))
    expect((screen.getByLabelText('Mã lớp') as HTMLInputElement).value).toBe('SE202.02')
    fireEvent.change(screen.getByLabelText('Giảng viên'), { target: { value: 'ThS. B' } })
    fireEvent.change(screen.getByLabelText('Phòng'), { target: { value: 'b2.101' } })
    fireEvent.click(screen.getByRole('button', { name: 'Mở lớp' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xong' }))
    expect(sent[0].body).toMatchObject({ ma_lop: 'SE202.02', ma_hoc_ky: '2026-2027-HK2' })
    expect(await screen.findByText('Đã mở lớp SE202.02')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Trả lời' })).toBeNull()
  })

  it('đơn đã trả lời vẫn mở lớp / thêm chỗ được', async () => {
    open({ trang_thai: 'hoan_tat', ghi_chu_xu_ly: 'Mở lớp' })
    expect(await screen.findByRole('button', { name: 'Thêm chỗ lớp SE202.01' })).toBeTruthy()
  })

  it('câu hỏi khác không hiện khung mở lớp và trả lời bình thường', async () => {
    open({ noi_dung: { cau_hoi: 'Khi nào có điểm?', phong_ban: 'dao_tao' } })
    await new Promise((r) => setTimeout(r, 30)) // chờ danh mục học phần tải xong
    expect(screen.queryByText(/Đơn này xin mở lớp/)).toBeNull()
    fireEvent.change(note(), { target: { value: 'Tuần sau.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Trả lời' }))
    await waitFor(() => expect(sent).toHaveLength(1))
  })
})
