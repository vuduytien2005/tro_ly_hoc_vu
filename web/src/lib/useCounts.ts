// Số bản ghi theo từng giá trị lọc: API danh sách không trả số đếm nên mỗi giá trị hỏi một trang
// 1 dòng và đọc `tong` (cùng cách với chip trang Nhật ký). '' = tất cả.
import { useQueries } from '@tanstack/react-query'
import { toQuery } from './admin'
import { api } from './api'

/** `queryKey` nên bắt đầu bằng khóa của danh sách để được làm mới cùng lúc. */
export function useCounts(
  queryKey: readonly unknown[],
  path: string,
  param: string,
  values: readonly string[],
  others: Record<string, string> = {},
): Record<string, number | undefined> {
  const results = useQueries({
    queries: values.map((value) => ({
      queryKey: [...queryKey, 'dem', param, value, others],
      queryFn: () =>
        api<{ tong: number }>(`${path}${toQuery({ ...others, [param]: value, page_size: 1 })}`),
      staleTime: 10_000,
      retry: false,
    })),
  })
  return Object.fromEntries(values.map((v, i) => [v, results[i].data?.tong]))
}
