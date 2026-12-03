import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { contentOnlyHits, contentSearchQuery } from '../lib/conversations'
import { messageLink } from '../lib/format'
import type { SearchHit } from '../lib/types'

const DEBOUNCE_MS = 300 // chờ em gõ xong mới gọi backend

/**
 * Kết quả tìm trong NỘI DUNG tin nhắn (dưới danh sách khớp tiêu đề ở thanh bên).
 * Backend chỉ tìm trong hội thoại của tài khoản đăng nhập, không phân biệt dấu.
 */
export function MessageSearchResults({
  query,
  shownIds,
  onPick,
}: {
  query: string
  shownIds: Set<number>
  onPick?: () => void
}) {
  const [q, setQ] = useState<string | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(contentSearchQuery(query)), DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [query])
  const pending = contentSearchQuery(query) !== q
  const result = useQuery({
    queryKey: ['message-search', q],
    queryFn: () => api<SearchHit[]>(`/api/conversations/search?q=${encodeURIComponent(q ?? '')}`),
    enabled: q != null,
    staleTime: 30_000,
  })
  if (q == null && !pending) return null
  const hits = contentOnlyHits(result.data ?? [], shownIds)

  return (
    <div className="mb-3" aria-live="polite">
      <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
        Trong nội dung tin nhắn
      </p>
      {pending || result.isFetching ? (
        <p className="px-2 text-sm text-slate-400">Đang tìm…</p>
      ) : result.isError ? (
        <p className="px-2 text-sm text-slate-400">Không tìm được, vui lòng thử lại.</p>
      ) : hits.length === 0 ? (
        <p className="px-2 text-sm text-slate-400">Không có tin nhắn nào khác khớp.</p>
      ) : (
        <ul className="space-y-1">
          {hits.map((h) => (
            <li key={h.hoi_thoai_id}>
              <Link
                to={messageLink(h.hoi_thoai_id, h.tin_nhan_id)}
                onClick={onPick}
                className="block rounded-[10px] px-3 py-2 hover:bg-white/10"
              >
                <span className="block truncate text-sm text-white">{h.tieu_de}</span>
                <span className="line-clamp-2 text-xs text-slate-400">
                  {h.vai_tro === 'user' ? 'Em: ' : 'Trợ lý: '}
                  {h.truoc}
                  <mark className="rounded-sm bg-accent/30 px-0.5 text-white">{h.khop}</mark>
                  {h.sau}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
