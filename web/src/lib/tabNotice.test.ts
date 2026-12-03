import { describe, expect, it } from 'vitest'
import { noticeTitle, notifyIfHidden, stripNotice } from './tabNotice'

function fakeDoc(hidden: boolean) {
  const listeners = new Set<() => void>()
  return {
    hidden,
    title: 'Trợ lý học vụ',
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    fire() {
      ;[...listeners].forEach((fn) => fn())
    },
    listeners,
  }
}

describe('noticeTitle / stripNotice', () => {
  it('thêm dấu báo, không chồng hai lần, bỏ đi thì về tên gốc', () => {
    const once = noticeTitle('Trợ lý học vụ', 'answer')
    expect(once).toBe('● Trợ lý đã trả lời – Trợ lý học vụ')
    expect(noticeTitle(once, 'confirm')).toBe('● Cần em xác nhận – Trợ lý học vụ')
    expect(stripNotice(once)).toBe('Trợ lý học vụ')
    expect(stripNotice('Trợ lý học vụ')).toBe('Trợ lý học vụ')
  })
})

describe('notifyIfHidden', () => {
  it('đang xem tab thì không đổi tiêu đề', () => {
    const doc = fakeDoc(false)
    notifyIfHidden('answer', doc as unknown as Document)
    expect(doc.title).toBe('Trợ lý học vụ')
  })

  it('ở tab khác -> đổi tiêu đề; quay lại -> trả về và gỡ listener', () => {
    const doc = fakeDoc(true)
    notifyIfHidden('confirm', doc as unknown as Document)
    expect(doc.title).toBe('● Cần em xác nhận – Trợ lý học vụ')
    doc.hidden = false
    doc.fire()
    expect(doc.title).toBe('Trợ lý học vụ')
    expect(doc.listeners.size).toBe(0)
  })
})
