import { Moon, Sun } from 'lucide-react'
import { nextTheme, useTheme } from '../lib/theme'

/** Nút đổi giao diện sáng / tối (đặt ở thanh bên, nền xanh đậm). */
export function ThemeButton() {
  const [theme, setTheme] = useTheme()
  const label = theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'
  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme(theme))}
      aria-label={label}
      title={label}
      className="flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-white/10"
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
