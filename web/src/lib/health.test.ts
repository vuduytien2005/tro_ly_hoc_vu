import { describe, expect, it } from 'vitest'
import {
  HEALTH_POLL_MS,
  HEALTH_RECONNECT_POLL_MS,
  OFFLINE_NOTICE,
  adminConnectionNotice,
  healthNotice,
  healthPollMs,
  justReconnected,
  isRetryable,
  serverLabel,
  type HealthResponse,
} from './health'

const ok: HealthResponse = {
  trang_thai: 'ok',
  mcp_server: { dao_tao: 'ok', ctsv: 'ok', tai_chinh: 'ok', quy_che: 'ok' },
  gian_doan: [],
  llm_da_cau_hinh: true,
  llm_co_khoa: true,
}

describe('healthNotice', () => {
  it('không có banner khi mọi thứ bình thường', () => {
    expect(healthNotice(ok)).toBeNull()
  })

  it('mất mạng -> báo mất mạng, đứng trước mọi thông báo khác', () => {
    expect(healthNotice(ok, false)).toBe(OFFLINE_NOTICE)
    expect(healthNotice(null, false)).toBe(OFFLINE_NOTICE) // không đổ lỗi cho máy chủ
    expect(healthNotice(null, true)?.title).toBe('Mất kết nối máy chủ trợ lý')
  })

  it('không gọi được /health -> mất kết nối máy chủ', () => {
    expect(healthNotice(null)).toMatchObject({
      level: 'error',
      title: 'Mất kết nối máy chủ trợ lý',
    })
  })

  it('mất kết nối -> đọc /health dày hơn (5 giây), bình thường 30 giây', () => {
    expect(healthPollMs(null)).toBe(HEALTH_RECONNECT_POLL_MS)
    expect(healthPollMs(ok)).toBe(HEALTH_POLL_MS)
    expect(healthPollMs(undefined)).toBe(HEALTH_POLL_MS) // chưa đọc lần nào
  })

  it('chỉ coi là "vừa nối lại" khi lần trước mất kết nối và lần này có dữ liệu', () => {
    expect(justReconnected(null, ok)).toBe(true)
    expect(justReconnected(undefined, ok)).toBe(false) // lần đọc đầu tiên
    expect(justReconnected(ok, ok)).toBe(false)
    expect(justReconnected(null, null)).toBe(false)
    expect(justReconnected(ok, null)).toBe(false)
  })

  it('trang quản trị: chỉ báo mất mạng / mất kết nối, không xưng "em"', () => {
    expect(adminConnectionNotice(ok)).toBeNull()
    // Server gián đoạn / thiếu khóa: trang Tổng quan đã hiện chi tiết -> không lặp lại ở banner
    expect(adminConnectionNotice({ ...ok, gian_doan: ['quy_che'] })).toBeNull()
    expect(adminConnectionNotice({ ...ok, llm_co_khoa: false })).toBeNull()
    expect(adminConnectionNotice(null)?.title).toBe('Mất kết nối máy chủ trợ lý')
    expect(adminConnectionNotice(ok, false)?.title).toBe('Thiết bị đang mất mạng')
    expect(adminConnectionNotice(null)?.detail).not.toMatch(/\bem\b/)
  })

  it('thiếu mô hình hoặc khóa API -> trợ lý chưa sẵn sàng', () => {
    expect(healthNotice({ ...ok, llm_co_khoa: false })?.title).toBe('Trợ lý chưa sẵn sàng')
    expect(healthNotice({ ...ok, llm_da_cau_hinh: false })?.level).toBe('error')
    expect(healthNotice({ ...ok, llm_co_khoa: null })).toBeNull() // nhà cung cấp không xác định
  })

  it('MCP server gián đoạn -> nêu tên nhóm chức năng', () => {
    const notice = healthNotice({ ...ok, gian_doan: ['tai_chinh', 'quy_che'] })
    expect(notice?.level).toBe('warn')
    expect(notice?.detail).toContain('Học phí')
    expect(notice?.detail).toContain('Tra cứu quy chế')
  })

  it('tên server lạ giữ nguyên', () => {
    expect(serverLabel('khac')).toBe('khac')
  })
})

describe('isRetryable', () => {
  it('lỗi mô hình / hệ thống / mạng thì cho thử lại, lỗi quyền thì không', () => {
    expect(isRetryable('LOI_MO_HINH_NGON_NGU')).toBe(true)
    expect(isRetryable('MAT_KET_NOI')).toBe(true)
    expect(isRetryable('GUI_QUA_NHANH', 429)).toBe(true) // gửi quá nhanh: đợi rồi thử lại
    expect(isRetryable('HTTP_502', 502)).toBe(true)
    expect(isRetryable('KHONG_DU_QUYEN', 403)).toBe(false)
  })
})
