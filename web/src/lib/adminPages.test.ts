import { describe, expect, it } from 'vitest'
import { ADMIN_PAGES, adminPageFor } from './adminPages'
import { pageTitle } from './branding'

describe('adminPageFor', () => {
  it('khớp đường dẫn và đường dẫn con', () => {
    expect(adminPageFor('/admin/mcp')?.label).toBe('MCP & quyền')
    expect(adminPageFor('/admin/don-tu/5')?.label).toBe('Đơn từ')
    expect(adminPageFor('/admin/mcp-khac')).toBeUndefined()
    expect(adminPageFor('/chat')).toBeUndefined()
  })

  it('mỗi trang có mô tả, đường dẫn không trùng, tên khớp thanh tiêu đề', () => {
    expect(new Set(ADMIN_PAGES.map((p) => p.to)).size).toBe(ADMIN_PAGES.length)
    for (const p of ADMIN_PAGES) {
      expect(p.description.length).toBeGreaterThan(10)
      expect(pageTitle(p.to)).toBe(p.label)
    }
  })
})
