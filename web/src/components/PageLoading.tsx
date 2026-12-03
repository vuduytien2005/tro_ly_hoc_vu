/** Hiện trong lúc tải phần mã của một trang (trang tải riêng bằng React.lazy). */
export function PageLoading() {
  return (
    <div role="status" className="flex h-full min-h-40 items-center justify-center text-slate-500">
      Đang tải…
    </div>
  )
}
