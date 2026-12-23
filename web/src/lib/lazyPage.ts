// Tải trang theo nhu cầu, tải sẵn lúc rảnh, và tự lấy bản mới khi web được đóng gói lại (23/12/2026).
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

type PageModule = { default: ComponentType }
export type LazyPage = LazyExoticComponent<ComponentType> & { preload: () => Promise<unknown> }

/** Như `lazy`, thêm `preload()` để tải sẵn. Trình duyệt chỉ tải mỗi tệp một lần. */
export function lazyPage(load: () => Promise<PageModule>): LazyPage {
  return Object.assign(lazy(load), { preload: load })
}

let background = false // đang tải ngầm: lỗi thì im lặng, không tải lại trang khi người dùng đang gõ

/** Tải lần lượt từng trang sau `delay` ms, không tranh băng thông với trang đang mở. Trả hàm hủy. */
export function preloadWhenIdle(
  pages: { preload: () => Promise<unknown> }[],
  delay = 1500,
): () => void {
  let stopped = false
  const timer = setTimeout(async () => {
    for (const page of pages) {
      if (stopped) return
      // Tải sẵn hỏng (mất mạng) thì thôi: lúc bấm vào trang sẽ tải lại và báo lỗi như thường
      background = true
      await page.preload().catch(() => {})
      background = false
    }
  }, delay)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

const RELOAD_KEY = 'tlhv_tai_lai_ban_moi'

const webAlive = () =>
  fetch('/', { method: 'HEAD', cache: 'no-store' }).then(
    (r) => r.ok,
    () => false,
  )

/**
 * Mở trang mà tệp của nó không tải được: máy chủ web vẫn sống nghĩa là web vừa được đóng gói lại ->
 * tải lại để lấy bản mới. Mất mạng thì KHÔNG tải lại (sẽ ra trang trắng của trình duyệt), khung báo
 * lỗi của ErrorBoundary vẫn hiện. Không lặp trong 30 giây.
 */
export async function reloadForNewBuild(
  now = Date.now(),
  reload: () => void = () => window.location.reload(),
  alive: () => Promise<boolean> = webAlive,
): Promise<boolean> {
  if (background || !(await alive())) return false
  if (now - Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) < 30_000) return false
  sessionStorage.setItem(RELOAD_KEY, String(now))
  reload()
  return true
}
