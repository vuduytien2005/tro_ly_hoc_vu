import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useRef } from 'react'
import {
  adminConnectionNotice,
  fetchHealth,
  healthNotice,
  healthPollMs,
  justReconnected,
} from '../../lib/health'
import type { HealthResponse } from '../../lib/health'
import { useOnline } from '../../lib/online'

/**
 * Banner trạng thái hệ thống, đặt ở layout nên hiện trên mọi trang (bổ sung 09/12/2026; trước
 * đó chỉ ở trang chat): đọc /health mỗi 30 giây; mất mạng thì báo ngay. Mất kết nối máy chủ ->
 * đọc lại mỗi 5 giây; nối lại được thì tải lại mọi dữ liệu trên trang (không phải bấm F5).
 * `audience="admin"`: chỉ báo mất kết nối, lời lẽ cho quản trị viên.
 */
export function StatusBanner({ audience = 'student' }: { audience?: 'student' | 'admin' }) {
  const online = useOnline()
  const queryClient = useQueryClient()
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: (query) => healthPollMs(query.state.data),
    retry: false,
  })

  const previous = useRef<HealthResponse | null | undefined>(undefined)
  useEffect(() => {
    if (justReconnected(previous.current, health.data)) {
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'health' })
    }
    previous.current = health.data
  }, [health.data, queryClient])

  if (health.isPending && online) return null
  const notice = (audience === 'admin' ? adminConnectionNotice : healthNotice)(
    health.data ?? null,
    online,
  )
  if (!notice) return null

  const isError = notice.level === 'error'
  const disconnected = online && health.data === null
  const Icon = isError ? CircleAlert : TriangleAlert
  return (
    <div
      role="status"
      className={`flex items-start gap-2 border-b px-4 py-2.5 text-sm ${
        isError ? 'border-err/20 bg-err-bg text-err' : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" />
      <p className="flex-1">
        <span className="font-medium">{notice.title}.</span> {notice.detail}
      </p>
      {disconnected && (
        <button
          type="button"
          onClick={() => void health.refetch()}
          disabled={health.isFetching}
          className="flex shrink-0 items-center gap-1 rounded-md border border-current px-2 py-0.5 text-xs font-medium hover:bg-white/50 disabled:opacity-60"
        >
          <RefreshCw size={13} className={health.isFetching ? 'animate-spin' : ''} />
          Thử ngay
        </button>
      )}
    </div>
  )
}
