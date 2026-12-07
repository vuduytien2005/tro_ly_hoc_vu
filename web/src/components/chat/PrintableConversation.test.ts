import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Message, User } from '../../lib/types'
import { PrintableConversation } from './PrintableConversation'

const user: User = {
  id: 1,
  email: 'sv@example.edu.vn',
  ho_ten: 'Nguyễn Văn A',
  vai_tro: 'sinh_vien',
  ma_sv: '22111001',
  ma_khoa: 'K22',
}

const messages: Message[] = [
  {
    id: 1,
    vai_tro: 'user',
    noi_dung: 'Bị điểm F thì sao ạ?',
    trich_dan: null,
    danh_gia: null,
    created_at: '2026-12-07T09:00:00+07:00',
  },
  {
    id: 2,
    vai_tro: 'assistant',
    noi_dung: 'Em phải **đăng ký học lại** [1].',
    trich_dan: [
      {
        so: 1,
        doan_id: 5,
        van_ban_id: 3,
        van_ban: 'Quy chế đào tạo',
        phien_ban: '2021',
        dieu: 'Điều 9',
        khoan: null,
        trang: 4,
        trich_doan: 'Sinh viên   bị điểm F phải\nđăng ký học lại.',
      },
    ],
    danh_gia: null,
    created_at: '2026-12-07T09:00:05+07:00',
  },
  {
    ...({} as Message),
    id: 3,
    vai_tro: 'assistant',
    noi_dung: ' ',
    trich_dan: null,
    created_at: '',
  },
]

describe('PrintableConversation', () => {
  const html = renderToStaticMarkup(
    createElement(PrintableConversation, {
      title: 'Học lại môn F',
      user,
      messages,
      printedAt: new Date('2026-12-07T03:00:00Z'),
    }),
  )

  it('chỉ hiện khi in, có tiêu đề và thông tin sinh viên', () => {
    expect(html).toContain('hidden')
    expect(html).toContain('print:block')
    expect(html).toContain('Học lại môn F')
    expect(html).toContain('Nguyễn Văn A (22111001) · Khóa K22')
  })

  it('có câu hỏi, câu trả lời dạng markdown và nguồn kèm trích đoạn', () => {
    expect(html).toContain('Sinh viên hỏi')
    expect(html).toContain('<strong>đăng ký học lại</strong>')
    expect(html).toContain('[1] Quy chế đào tạo (2021) — Điều 9, trang 4')
    expect(html).toContain('“Sinh viên bị điểm F phải đăng ký học lại.”')
    expect(html).toContain('chỉ mang tính tham khảo')
  })

  it('bỏ tin nhắn rỗng', () => {
    expect(html.match(/Trợ lý trả lời/g)).toHaveLength(1)
  })
})
