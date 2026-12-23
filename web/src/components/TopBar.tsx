import { Menu } from 'lucide-react'
import { EMBLEM_SRC, SCHOOL_NAME, initials } from '../lib/branding'

/**
 * Thanh tiêu đề trên cùng vùng nội dung (sinh viên và quản trị): nút mở menu (màn hình nhỏ),
 * tên trang, tên trường, avatar người dùng. Ẩn khi in.
 */
export function TopBar({
  title,
  userName,
  userDetail,
  onOpenMenu,
}: {
  title: string
  userName?: string
  userDetail?: string
  onOpenMenu: () => void
}) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-white px-3 shadow-[0_1px_2px_rgb(11_94_58/0.06)] sm:px-5 print:hidden">
      <button
        onClick={onOpenMenu}
        aria-label="Mở menu"
        className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] hover:bg-page md:hidden"
      >
        <Menu size={22} />
      </button>
      <img src={EMBLEM_SRC} alt="" className="h-8 w-8 shrink-0 md:hidden" />
      <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-navy" title={title}>
        {title}
      </h2>
      <span className="hidden whitespace-nowrap text-xs font-medium uppercase tracking-wide text-primary lg:inline">
        {SCHOOL_NAME}
      </span>
      {userName && (
        <div className="flex shrink-0 items-center gap-2 lg:border-l lg:border-line lg:pl-3">
          <div className="hidden text-right sm:block">
            <p className="max-w-40 truncate text-sm font-medium leading-tight text-slate-800">
              {userName}
            </p>
            {userDetail && (
              <p className="max-w-40 truncate text-xs leading-tight text-slate-500">{userDetail}</p>
            )}
          </div>
          <div
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-[#fff] ring-2 ring-primary/20"
            aria-hidden="true"
          >
            {initials(userName)}
          </div>
        </div>
      )}
    </header>
  )
}
