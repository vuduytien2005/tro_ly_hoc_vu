// Trang "MCP & quyền" (nâng cấp 23/12/2026): số liệu và bộ lọc công cụ trên mọi MCP server.
import type { McpServerItem, Tool } from './adminTypes'
import { normalizeSearch } from './conversations'

export type ToolFilter = '' | 'bat' | 'tat' | 'xac_nhan' | 'can_duyet'

export const TOOL_FILTERS: { value: ToolFilter; label: string; hint: string }[] = [
  { value: '', label: 'Tất cả', hint: 'Mọi công cụ' },
  { value: 'bat', label: 'Đang bật', hint: 'Được gửi cho mô hình AI' },
  { value: 'tat', label: 'Đang tắt', hint: 'Không gửi cho mô hình AI' },
  { value: 'xac_nhan', label: 'Cần xác nhận', hint: 'Sinh viên phải bấm "Xác nhận" mới chạy' },
  { value: 'can_duyet', label: 'Cần duyệt', hint: 'Mới thêm hoặc server đã đổi mô tả' },
]

/** Công cụ còn dùng được: server đang bật, kết nối được và vẫn cung cấp công cụ. */
export function isOffered(server: McpServerItem, tool: Tool): boolean {
  return server.bat && tool.bat && tool.co_tren_server
}

export function matchesFilter(tool: Tool, filter: ToolFilter): boolean {
  switch (filter) {
    case 'bat':
      return tool.bat
    case 'tat':
      return !tool.bat
    case 'xac_nhan':
      return tool.can_xac_nhan
    case 'can_duyet':
      return tool.duyet !== 'da_duyet'
    default:
      return true
  }
}

export interface ToolStats {
  servers: number
  connected: number
  tools: number
  offered: number
  confirm: number
  review: number
}

export function toolStats(servers: McpServerItem[]): ToolStats {
  const pairs = servers.flatMap((s) => s.cong_cu.map((t) => ({ s, t })))
  return {
    servers: servers.length,
    connected: servers.filter((s) => s.trang_thai === 'ok').length,
    tools: pairs.length,
    offered: pairs.filter(({ s, t }) => isOffered(s, t)).length,
    confirm: pairs.filter(({ t }) => t.can_xac_nhan).length,
    review: pairs.filter(({ t }) => t.duyet !== 'da_duyet').length,
  }
}

/** Lọc công cụ trong từng server; server không còn công cụ nào khớp thì bỏ (trừ khi không lọc). */
export function filterServers(
  servers: McpServerItem[],
  filter: ToolFilter,
  query: string,
): McpServerItem[] {
  const q = normalizeSearch(query)
  if (!filter && !q) return servers
  return servers
    .map((s) => ({
      ...s,
      cong_cu: s.cong_cu.filter(
        (t) =>
          matchesFilter(t, filter) &&
          (!q || normalizeSearch(`${t.ten} ${t.title ?? ''} ${t.mo_ta} ${s.ten}`).includes(q)),
      ),
    }))
    .filter((s) => s.cong_cu.length > 0)
}
