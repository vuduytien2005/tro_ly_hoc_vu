/**
 * Trang "Thủ tục của em" (nâng cấp 22/12/2026): các bước xử lý đơn, đếm đơn theo trạng thái,
 * loại đơn -> biểu tượng, và lối tắt "làm thủ tục mới" (mở chat với câu soạn sẵn — thao tác thật
 * vẫn qua trợ lý và thẻ xác nhận, trang này không tự tạo đơn).
 */
import type { RequestSummary } from './types'

export type RequestKind = 'xac_nhan' | 'bao_luu' | 'phuc_khao' | 'hoi_dap' | 'khac'

/** Mã loại đơn (ma_loai_don) hoặc tên hiển thị (loai_don ở danh sách) -> nhóm. */
export function requestKind(codeOrLabel: string | undefined): RequestKind {
  const s = (codeOrLabel ?? '').toLowerCase()
  if (s === 'giay_xac_nhan_sv' || s.includes('xác nhận')) return 'xac_nhan'
  if (s === 'bao_luu' || s.includes('bảo lưu')) return 'bao_luu'
  if (s === 'phuc_khao' || s.includes('phúc khảo')) return 'phuc_khao'
  if (s === 'hoi_dap' || s.includes('câu hỏi') || s.includes('hỏi đáp')) return 'hoi_dap'
  return 'khac'
}

export interface Step {
  code: string
  label: string
}

/** Đường đi thường gặp của một đơn. "Từ chối" thay bước cuối khi bị từ chối. */
export const STEPS: Step[] = [
  { code: 'moi_tao', label: 'Đã gửi' },
  { code: 'dang_xu_ly', label: 'Đang xử lý' },
  { code: 'da_duyet', label: 'Đã duyệt' },
  { code: 'hoan_tat', label: 'Hoàn tất' },
]

export type StepState = 'done' | 'current' | 'todo' | 'rejected'

/**
 * Trạng thái từng bước cho mã trạng thái hiện tại. Bị từ chối: các bước trước "Đã duyệt" coi như
 * xong, bước "Đã duyệt" thành "Từ chối", bước cuối bỏ. Hoàn tất: mọi bước xong (kể cả đơn đi thẳng
 * từ mới tạo -> hoàn tất, vd câu hỏi gửi cán bộ).
 */
export function stepStates(status: string): { step: Step; state: StepState }[] {
  if (status === 'tu_choi') {
    return [
      { step: STEPS[0], state: 'done' },
      { step: STEPS[1], state: 'done' },
      { step: { code: 'tu_choi', label: 'Từ chối' }, state: 'rejected' },
    ]
  }
  const idx = STEPS.findIndex((s) => s.code === status)
  const current = idx < 0 ? 0 : idx
  return STEPS.map((step, i) => ({
    step,
    state: status === 'hoan_tat' || i < current ? 'done' : i === current ? 'current' : 'todo',
  }))
}

/** Số đơn theo mã trạng thái (+ 'tat_ca'), từ danh sách không lọc. */
export function statusCounts(list: RequestSummary[]): Record<string, number> {
  const out: Record<string, number> = { tat_ca: list.length }
  for (const d of list) out[d.ma_trang_thai] = (out[d.ma_trang_thai] ?? 0) + 1
  return out
}

/** Đơn còn chờ nhà trường (chưa có kết quả cuối). */
export function openCount(counts: Record<string, number>): number {
  return (counts.moi_tao ?? 0) + (counts.dang_xu_ly ?? 0)
}

export const QUICK_ACTIONS: {
  kind: RequestKind
  title: string
  description: string
  prompt: string
}[] = [
  {
    kind: 'xac_nhan',
    title: 'Giấy xác nhận sinh viên',
    description: 'Bổ sung hồ sơ, xin học bổng, vay vốn…',
    prompt: 'Em muốn xin giấy xác nhận sinh viên.',
  },
  {
    kind: 'bao_luu',
    title: 'Đơn bảo lưu',
    description: 'Tạm dừng học vì sức khỏe, việc riêng…',
    prompt: 'Em muốn làm đơn bảo lưu kết quả học tập.',
  },
  {
    kind: 'phuc_khao',
    title: 'Đơn phúc khảo',
    description: 'Đề nghị chấm lại bài thi một học phần',
    prompt: 'Em muốn làm đơn phúc khảo điểm thi.',
  },
  {
    kind: 'hoi_dap',
    title: 'Hỏi cán bộ phòng ban',
    description: 'Câu hỏi trợ lý chưa trả lời được',
    prompt: 'Em muốn gửi câu hỏi cho cán bộ phòng ban phụ trách.',
  },
]
