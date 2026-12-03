// Nháp câu hỏi đang gõ dở, giữ riêng cho từng hội thoại (bổ sung 03/12/2026): chuyển sang hội
// thoại khác hoặc lỡ tải lại trang (F5) thì không mất chữ.
// Lưu ở sessionStorage, KHÔNG dùng localStorage: nháp mất khi đóng tab và bị xóa khi đăng xuất, nên
// máy dùng chung (phòng máy, thư viện) không để lộ câu hỏi của sinh viên trước cho người sau. Khóa
// có mã người dùng để hai tài khoản đăng nhập lần lượt trong cùng một tab không thấy nháp của nhau.

const PREFIX = 'tlhv_nhap:'

/** Phần của Web Storage mà module này dùng (test truyền vào một bản giả). */
export type DraftStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

function browserStore(): DraftStore | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null // trình duyệt chặn bộ nhớ (chế độ riêng tư nghiêm ngặt): bỏ qua tính năng
  }
}

/** Khóa nháp: hội thoại `null` là màn hình "Cuộc trò chuyện mới". */
export function draftKey(userId: number, conversationId: number | null): string {
  return `${PREFIX}${userId}:${conversationId ?? 'moi'}`
}

export function loadDraft(key: string, store: DraftStore | null = browserStore()): string {
  try {
    return store?.getItem(key) ?? ''
  } catch {
    return ''
  }
}

/** Lưu nháp; chỉ toàn khoảng trắng thì xóa luôn (không giữ nháp rỗng). */
export function saveDraft(key: string, text: string, store: DraftStore | null = browserStore()) {
  try {
    if (text.trim()) store?.setItem(key, text)
    else store?.removeItem(key)
  } catch {
    // hết dung lượng / bị chặn: chỉ mất tính năng nháp, không ảnh hưởng việc gõ
  }
}

/** Xóa mọi nháp (khi đăng xuất). */
export function clearDrafts(store: DraftStore | null = browserStore()) {
  if (!store) return
  try {
    const keys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k?.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => store.removeItem(k))
  } catch {
    // bỏ qua
  }
}
