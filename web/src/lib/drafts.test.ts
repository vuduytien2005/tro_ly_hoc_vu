import { describe, expect, it } from 'vitest'
import { clearDrafts, draftKey, loadDraft, saveDraft, type DraftStore } from './drafts'

function fakeStore(): DraftStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
}

describe('draftKey', () => {
  it('tách theo người dùng và hội thoại; null là hội thoại mới', () => {
    expect(draftKey(1, 5)).not.toBe(draftKey(2, 5))
    expect(draftKey(1, 5)).not.toBe(draftKey(1, 6))
    expect(draftKey(1, null)).toBe('tlhv_nhap:1:moi')
  })
})

describe('saveDraft / loadDraft', () => {
  it('lưu rồi đọc lại; chữ rỗng thì xóa', () => {
    const s = fakeStore()
    const k = draftKey(1, 5)
    saveDraft(k, 'Em muốn hỏi về học lại', s)
    expect(loadDraft(k, s)).toBe('Em muốn hỏi về học lại')
    saveDraft(k, '   ', s)
    expect(s.data.has(k)).toBe(false)
    expect(loadDraft(k, s)).toBe('')
  })

  it('không có bộ nhớ hoặc bộ nhớ báo lỗi thì không làm hỏng việc gõ', () => {
    expect(loadDraft('x', null)).toBe('')
    const broken = {
      ...fakeStore(),
      setItem: () => {
        throw new Error('QuotaExceeded')
      },
    }
    expect(() => saveDraft('x', 'abc', broken)).not.toThrow()
  })
})

describe('clearDrafts', () => {
  it('chỉ xóa nháp, giữ khóa khác', () => {
    const s = fakeStore()
    saveDraft(draftKey(1, 5), 'a', s)
    saveDraft(draftKey(2, null), 'b', s)
    s.setItem('khac', 'giu')
    clearDrafts(s)
    expect([...s.data.keys()]).toEqual(['khac'])
  })
})
