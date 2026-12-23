import { describe, expect, it } from 'vitest'
import type { McpServerItem, Tool } from './adminTypes'
import { filterServers, toolStats } from './mcpTools'

const tool = (over: Partial<Tool>): Tool => ({
  id: 1,
  ten: 'get_x',
  mo_ta: '',
  muc_rui_ro: 'doc',
  can_xac_nhan: false,
  bat: true,
  co_tren_server: true,
  title: null,
  mo_ta_day_du: null,
  tham_so: null,
  chi_doc_theo_server: null,
  duyet: 'da_duyet',
  ...over,
})
const server = (over: Partial<McpServerItem>): McpServerItem => ({
  id: 1,
  ten: 'dao_tao',
  mo_ta: '',
  dia_chi: '',
  bat: true,
  trang_thai: 'ok',
  cong_cu: [],
  cong_cu_bi_bo_qua: [],
  ...over,
})

const servers = [
  server({
    cong_cu: [
      tool({ id: 1, ten: 'get_transcript', mo_ta: 'Xem bảng điểm' }),
      tool({ id: 2, ten: 'register_course', mo_ta: 'Đăng ký học phần', can_xac_nhan: true }),
    ],
  }),
  server({
    id: 2,
    ten: 'thu_vien',
    trang_thai: 'mất kết nối',
    cong_cu: [
      tool({ id: 3, ten: 'renew_book', bat: false, can_xac_nhan: true, duyet: 'moi' }),
      tool({ id: 4, ten: 'search_books', co_tren_server: false }),
    ],
  }),
]

describe('toolStats', () => {
  it('chỉ tính là "gửi cho AI" khi bật và server còn cung cấp', () => {
    expect(toolStats(servers)).toEqual({
      servers: 2,
      connected: 1,
      tools: 4,
      offered: 2,
      confirm: 2,
      review: 1,
    })
  })
})

describe('filterServers', () => {
  const names = (list: McpServerItem[]) => list.flatMap((s) => s.cong_cu.map((t) => t.ten))
  it('lọc theo trạng thái, bỏ server không còn công cụ', () => {
    expect(names(filterServers(servers, 'can_duyet', ''))).toEqual(['renew_book'])
    expect(filterServers(servers, 'can_duyet', '')).toHaveLength(1)
    expect(names(filterServers(servers, 'xac_nhan', ''))).toEqual(['register_course', 'renew_book'])
  })
  it('tìm không dấu, kể cả theo tên server', () => {
    expect(names(filterServers(servers, '', 'dang ky'))).toEqual(['register_course'])
    expect(names(filterServers(servers, '', 'thu_vien'))).toHaveLength(2)
  })
  it('không lọc thì giữ cả server chưa có công cụ', () => {
    expect(filterServers([server({})], '', ' ')).toHaveLength(1)
  })
})
