import { afterEach, describe, expect, it, vi } from 'vitest'
import { preloadWhenIdle, reloadForNewBuild } from './lazyPage'

afterEach(() => vi.useRealTimers())

describe('preloadWhenIdle', () => {
  it('chờ rồi tải lần lượt; một trang lỗi không chặn trang sau', async () => {
    vi.useFakeTimers()
    const a = { preload: vi.fn().mockRejectedValue(new Error('mất mạng')) }
    const b = { preload: vi.fn().mockResolvedValue(null) }
    preloadWhenIdle([a, b], 1000)
    expect(a.preload).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(a.preload).toHaveBeenCalledOnce()
    expect(b.preload).toHaveBeenCalledOnce()
  })
  it('hủy trước hạn thì không tải', async () => {
    vi.useFakeTimers()
    const a = { preload: vi.fn().mockResolvedValue(null) }
    preloadWhenIdle([a], 1000)()
    await vi.advanceTimersByTimeAsync(2000)
    expect(a.preload).not.toHaveBeenCalled()
  })
})

it('tải lại một lần, không lặp trong 30 giây; mất mạng hoặc đang tải ngầm thì không', async () => {
  const reload = vi.fn()
  const up = () => Promise.resolve(true)
  expect(await reloadForNewBuild(900_000, reload, () => Promise.resolve(false))).toBe(false)
  let inBackground: boolean | null = null
  preloadWhenIdle([{ preload: async () => (inBackground = await reloadForNewBuild(900_000, reload, up)) }], 0)
  await vi.waitFor(() => expect(inBackground).toBe(false))
  expect(reload).not.toHaveBeenCalled()
  expect(await reloadForNewBuild(1_000_000, reload, up)).toBe(true)
  expect(await reloadForNewBuild(1_010_000, reload, up)).toBe(false)
  expect(await reloadForNewBuild(1_040_000, reload, up)).toBe(true)
  expect(reload).toHaveBeenCalledTimes(2)
})
