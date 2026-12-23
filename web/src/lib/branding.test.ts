import { describe, expect, it } from 'vitest'
import { givenName, initials, pageTitle } from './branding'

describe('pageTitle', () => {
  it('trang sinh viên', () => {
    expect(pageTitle('/hoc-tap')).toBe('Học tập của em')
    expect(pageTitle('/thu-tuc/')).toBe('Thủ tục của em')
    expect(pageTitle('/chat')).toBe('Cuộc trò chuyện mới')
  })

  it('cuộc trò chuyện đang mở dùng tiêu đề của nó', () => {
    expect(pageTitle('/chat/12', 'Hỏi về học phí')).toBe('Hỏi về học phí')
    expect(pageTitle('/chat/12')).toBe('Cuộc trò chuyện')
    expect(pageTitle('/chat/12', '   ')).toBe('Cuộc trò chuyện')
  })

  it('trang quản trị', () => {
    expect(pageTitle('/admin/mcp')).toBe('MCP & quyền')
    expect(pageTitle('/admin/don-tu/5')).toBe('Đơn từ')
    expect(pageTitle('/admin/la')).toBe('Quản trị')
  })
})

describe('initials / givenName', () => {
  it('lấy theo tên (từ cuối)', () => {
    expect(initials('Nguyễn Văn An')).toBe('A')
    expect(initials('  trần thị ánh ')).toBe('Á')
    expect(givenName('Nguyễn Văn An')).toBe('An')
  })

  it('thiếu tên', () => {
    expect(initials(undefined)).toBe('?')
    expect(initials('')).toBe('?')
    expect(givenName(null)).toBeNull()
  })
})
