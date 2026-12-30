import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MissingCourse } from '../../lib/sections'
import { BulkOpenDrawer } from './SectionsBulkDrawer'

const course: MissingCourse = {
  ma_hp: 'IT002', ten_hp: 'Môn IT002', tin_chi: 3, hoc_ky_goi_y: 2, bat_buoc: true,
  so_sv_can: 2, sinh_vien_mau: [], la_tien_quyet_cua: [], so_de_nghi: 0, de_nghi: [],
  goi_y_ma_lop: 'IT002.01',
}
let room: string
let calls: number

beforeEach(() => {
  room = 'A1'
  calls = 0
  vi.stubGlobal('fetch', async () => {
    calls++
    const slot = {
      thu: 2, tiet_bat_dau: 1, tiet_ket_thuc: 3, phong: room, lich: `Thứ 2, phòng ${room}`,
      so_sv_trung_lich: 0, so_sv_co_the_trung: 0,
    }
    return new Response(JSON.stringify({ goi_y: [slot] }))
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('Mở lớp hàng loạt', () => {
  it('điền sẵn gợi ý một lần; dữ liệu tải lại không ghi đè chỗ admin đang sửa', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <BulkOpenDrawer courses={[course]} maHocKy="2026-2027-HK2" onClose={() => {}} />
      </QueryClientProvider>,
    )
    const phong = (await screen.findByLabelText('Phòng IT002')) as HTMLInputElement
    const teacher = screen.getByLabelText('Giảng viên IT002') as HTMLInputElement
    expect(phong.value).toBe('A1')
    fireEvent.change(teacher, { target: { value: 'ThS. B' } })

    room = 'B9'
    await act(() => client.invalidateQueries({ queryKey: ['admin', 'sections'] }))
    await waitFor(() => expect(calls).toBe(2))
    expect(teacher.value).toBe('ThS. B')
    expect(phong.value).toBe('A1')
  })
})
