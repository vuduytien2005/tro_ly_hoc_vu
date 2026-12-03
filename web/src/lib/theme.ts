// Giao diện sáng / tối. Lựa chọn lưu ở localStorage; chưa chọn thì theo hệ điều hành.
// Màu tối định nghĩa trong index.css (khối `html.dark`), ở đây chỉ bật/tắt class `dark` trên <html>.
// index.html có đoạn script nhỏ đặt class trước khi React chạy để khỏi nháy trắng.
import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

export const THEME_KEY = 'tlhv_giao_dien'

/** Giá trị đã lưu hợp lệ thì dùng, không thì theo hệ điều hành. */
export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored
  return prefersDark ? 'dark' : 'light'
}

export function nextTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark'
}

function systemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  )
}

function readTheme(): Theme {
  return resolveTheme(localStorage.getItem(THEME_KEY), systemPrefersDark())
}

const listeners = new Set<() => void>()

function apply(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

export function setTheme(theme: Theme): void {
  localStorage.setItem(THEME_KEY, theme)
  apply(theme)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Chưa tự chọn -> đổi theo hệ điều hành ngay khi người dùng đổi cài đặt máy
  const media = window.matchMedia?.('(prefers-color-scheme: dark)')
  const onSystem = () => {
    if (localStorage.getItem(THEME_KEY) === null) {
      apply(readTheme())
      listener()
    }
  }
  media?.addEventListener('change', onSystem)
  return () => {
    listeners.delete(listener)
    media?.removeEventListener('change', onSystem)
  }
}

/** Giao diện hiện tại; mọi component dùng hook này cùng cập nhật khi đổi. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as Theme)
  return [theme, setTheme]
}
