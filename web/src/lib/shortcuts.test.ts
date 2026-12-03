import { describe, expect, it } from 'vitest'
import { matchShortcut, type KeyInput } from './shortcuts'

const key = (k: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  key: k,
  code: k.length === 1 ? `Key${k.toUpperCase()}` : k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  typing: false,
  dialogOpen: false,
  ...extra,
})

describe('matchShortcut', () => {
  it('Ctrl/⌘+K tìm kiếm, kể cả khi đang gõ', () => {
    expect(matchShortcut(key('k', { ctrlKey: true }))).toBe('search')
    expect(matchShortcut(key('K', { metaKey: true, typing: true }))).toBe('search')
    expect(matchShortcut(key('k', { ctrlKey: true, shiftKey: true }))).toBeNull()
  })

  it('Alt+N cuộc trò chuyện mới (theo code: macOS Option+N ra "˜")', () => {
    expect(matchShortcut(key('˜', { altKey: true, code: 'KeyN' }))).toBe('newChat')
    expect(matchShortcut(key('n'))).toBeNull()
  })

  it('"/" và "?" chỉ khi KHÔNG đang gõ chữ', () => {
    expect(matchShortcut(key('/'))).toBe('composer')
    expect(matchShortcut(key('?', { shiftKey: true }))).toBe('help')
    expect(matchShortcut(key('/', { typing: true }))).toBeNull()
    expect(matchShortcut(key('?', { shiftKey: true, typing: true }))).toBeNull()
  })

  it('Esc dừng trả lời (cả trong ô nhập), trừ khi đang có hộp thoại', () => {
    expect(matchShortcut(key('Escape', { typing: true }))).toBe('stop')
    expect(matchShortcut(key('Escape', { dialogOpen: true }))).toBeNull()
  })

  it('đang gõ dấu bằng bộ gõ -> bỏ qua', () => {
    expect(matchShortcut(key('/', { isComposing: true }))).toBeNull()
  })
})
