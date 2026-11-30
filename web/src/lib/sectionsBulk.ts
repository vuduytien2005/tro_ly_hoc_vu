// Mở lớp hàng loạt (bổ sung 30/11/2026): chọn nhiều "Môn thiếu lớp", hệ thống lấy gợi ý lịch
// trống cho từng môn rồi chọn sao cho các lớp TRONG CÙNG ĐỢT không trùng phòng, và ưu tiên khác giờ
// nhau (cùng một sinh viên thường cần nhiều môn trong đợt). Mỗi gợi ý của qlsv chỉ biết các lớp đã
// có, không biết các lớp khác của đợt -> phải lọc ở đây. Lúc lưu, qlsv vẫn kiểm tra lại trùng phòng.
import { EMPTY_FORM, type MissingCourse, type SectionForm, type SlotSuggestion } from './sections'

export type BulkStatus = 'cho' | 'dang_mo' | 'da_mo' | 'loi'

export interface BulkRow {
  course: MissingCourse
  options: SlotSuggestion[]
  form: SectionForm
  status: BulkStatus
  message?: string
}

const overlaps = (a: SlotSuggestion, b: SlotSuggestion) =>
  a.thu === b.thu && a.tiet_bat_dau <= b.tiet_ket_thuc && b.tiet_bat_dau <= a.tiet_ket_thuc

/**
 * Với mỗi môn (theo thứ tự), chọn gợi ý đầu tiên (đã xếp ít trùng lịch SV trước) không trùng phòng
 * và không trùng giờ với lựa chọn của các môn trước; không có thì nhận trùng giờ nhưng khác phòng;
 * vẫn không có thì null (nhập tay).
 */
export function pickBatchSlots(lists: SlotSuggestion[][]): (SlotSuggestion | null)[] {
  const chosen: SlotSuggestion[] = []
  return lists.map((options) => {
    const roomFree = options.filter(
      (o) => !chosen.some((c) => c.phong === o.phong && overlaps(c, o)),
    )
    const pick = roomFree.find((o) => !chosen.some((c) => overlaps(c, o))) ?? roomFree[0] ?? null
    if (pick) chosen.push(pick)
    return pick
  })
}

export function bulkRows(courses: MissingCourse[], lists: SlotSuggestion[][]): BulkRow[] {
  const picks = pickBatchSlots(lists)
  return courses.map((course, i) => {
    const pick = picks[i]
    return {
      course,
      options: lists[i] ?? [],
      status: 'cho',
      form: {
        ...EMPTY_FORM,
        ma_lop: course.goi_y_ma_lop,
        ma_hp: course.ma_hp,
        ...(pick
          ? {
              thu: String(pick.thu),
              tiet_bat_dau: String(pick.tiet_bat_dau),
              tiet_ket_thuc: String(pick.tiet_ket_thuc),
              phong: pick.phong,
            }
          : {}),
      },
    }
  })
}

/** Lớp trong đợt trùng phòng + giờ với lớp khác của đợt (sau khi admin sửa tay). */
export function batchRoomClashes(forms: SectionForm[]): Set<number> {
  const out = new Set<number>()
  const slot = (f: SectionForm) => ({
    thu: +f.thu,
    tiet_bat_dau: +f.tiet_bat_dau,
    tiet_ket_thuc: +f.tiet_ket_thuc,
    phong: f.phong.trim().toUpperCase(),
  })
  forms.forEach((a, i) =>
    forms.forEach((b, j) => {
      if (i < j && slot(a).phong && slot(a).phong === slot(b).phong) {
        const sa = slot(a) as SlotSuggestion
        const sb = slot(b) as SlotSuggestion
        if (overlaps(sa, sb)) {
          out.add(i)
          out.add(j)
        }
      }
    }),
  )
  return out
}
