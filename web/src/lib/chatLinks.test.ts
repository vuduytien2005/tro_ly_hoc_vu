import { describe, expect, it } from 'vitest'
import {
  elapsedLabel,
  linkRequestCodes,
  requestCodeFromHref,
  requestDetailPath,
  statusTone,
} from './chatLinks'

describe('linkRequestCodes', () => {
  it('bọc mã đơn, kể cả trong chữ đậm', () => {
    expect(linkRequestCodes('Đơn **DT-2026-0208** bị từ chối')).toBe(
      'Đơn **[DT-2026-0208](#don:DT-2026-0208)** bị từ chối',
    )
    expect(linkRequestCodes('DT-2026-0001 và DT-2026-0209')).toBe(
      '[DT-2026-0001](#don:DT-2026-0001) và [DT-2026-0209](#don:DT-2026-0209)',
    )
  })

  it('không đụng đoạn code và liên kết sẵn có; chạy hai lần không đổi', () => {
    expect(linkRequestCodes('mã `DT-2026-0001`')).toBe('mã `DT-2026-0001`')
    const once = linkRequestCodes('Xem DT-2026-0001')
    expect(linkRequestCodes(once)).toBe(once)
  })

  it('văn bản không có mã giữ nguyên', () => {
    expect(linkRequestCodes('Học phí kỳ này')).toBe('Học phí kỳ này')
  })
})

describe('requestCodeFromHref / requestDetailPath', () => {
  it('đọc mã từ href', () => {
    expect(requestCodeFromHref('#don:DT-2026-0208')).toBe('DT-2026-0208')
    expect(requestCodeFromHref('#don:xyz')).toBeNull()
    expect(requestCodeFromHref('https://a.vn')).toBeNull()
    expect(requestCodeFromHref(undefined)).toBeNull()
  })

  it('đường dẫn trang Thủ tục', () => {
    expect(requestDetailPath('DT-2026-0208')).toBe('/thu-tuc?don=DT-2026-0208')
  })
})

describe('statusTone', () => {
  it('nhận nhãn trạng thái, không phân biệt hoa thường', () => {
    expect(statusTone('Hoàn tất')).toBe('ok')
    expect(statusTone(' Bị từ chối ')).toBe('err')
    expect(statusTone('Đang xử lý')).toBe('warn')
    expect(statusTone('Trạng thái:')).toBeNull()
  })
})

describe('elapsedLabel', () => {
  it('giây và phút', () => {
    expect(elapsedLabel(0)).toBe('0 giây')
    expect(elapsedLabel(12_400)).toBe('12 giây')
    expect(elapsedLabel(65_000)).toBe('1 phút 05 giây')
  })
})
