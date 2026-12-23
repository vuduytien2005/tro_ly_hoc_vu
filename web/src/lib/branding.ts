/** Nhận diện trường (tông xanh lá – trắng, 22/12/2026) và tiêu đề thanh trên cùng. */

import { adminPageFor } from './adminPages'

export const SCHOOL_NAME = 'Trường Đại học Tài nguyên và Môi trường Hà Nội'
export const SCHOOL_SHORT = 'ĐH TN&MT Hà Nội'
export const EMBLEM_SRC = '/logo-hunre-emblem.png'
export const BANNER_SRC = '/logo-hunre.png'

const STUDENT_TITLES: Record<string, string> = {
  '/hoc-tap': 'Học tập của em',
  '/thu-tuc': 'Thủ tục của em',
}

/**
 * Tiêu đề thanh trên cùng theo đường dẫn. Trang chat: tiêu đề cuộc trò chuyện đang mở
 * (nếu biết), không thì "Cuộc trò chuyện mới".
 */
export function pageTitle(pathname: string, conversationTitle?: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path.startsWith('/admin')) {
    return adminPageFor(path)?.label ?? 'Quản trị'
  }
  if (STUDENT_TITLES[path]) return STUDENT_TITLES[path]
  if (/^\/chat\/\d+$/.test(path)) return conversationTitle?.trim() || 'Cuộc trò chuyện'
  return 'Cuộc trò chuyện mới'
}

/** Chữ cái trên avatar: chữ đầu của tên (từ cuối họ tên, kiểu Việt Nam), viết hoa. */
export function initials(fullName: string | null | undefined): string {
  const last = fullName?.trim().split(/\s+/).pop()
  return last ? last[0].toLocaleUpperCase('vi') : '?'
}

/** Tên gọi trong lời chào: tên (từ cuối họ tên). */
export function givenName(fullName: string | null | undefined): string | null {
  return fullName?.trim().split(/\s+/).pop() || null
}
