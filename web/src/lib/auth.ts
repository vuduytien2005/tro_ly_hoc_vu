// Đọc trạng thái đăng nhập (useAuth). Phần cung cấp trạng thái và chặn route: AuthProvider.tsx

import { createContext, useContext } from 'react'
import type { Role, User } from './types'

export interface AuthState {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider')
  return ctx
}

export function homeFor(role: Role): string {
  return role === 'admin' ? '/admin' : '/chat'
}
