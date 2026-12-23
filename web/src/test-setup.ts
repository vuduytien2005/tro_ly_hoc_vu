import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom không dựng bố cục nên getClientRects() luôn rỗng; useDialog dùng nó để bỏ qua phần tử ẩn.
Element.prototype.getClientRects = function () {
  return [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList
}

// jsdom không có hai hàm này; trang chat gọi khi cuộn và khi xét độ rộng màn hình.
Element.prototype.scrollIntoView = () => {}
window.matchMedia = (query) =>
  ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }) as unknown as MediaQueryList

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
