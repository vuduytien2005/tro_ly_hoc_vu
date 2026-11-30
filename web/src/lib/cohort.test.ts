import { describe, expect, it } from 'vitest'
import { academicYear, cohortStartYear, oldCohortWarning } from './cohort'

const NOV_2026 = new Date('2026-11-30T02:00:00Z')
const MAR_2027 = new Date('2027-03-15T02:00:00Z')

describe('cohort', () => {
  it('đọc năm nhập học từ mã khóa', () => {
    expect(cohortStartYear('K23')).toBe(2023)
    expect(cohortStartYear(' k26 ')).toBe(2026)
    expect(cohortStartYear('2023')).toBeNull()
  })
  it('năm học hiện tại theo giờ Việt Nam', () => {
    expect(academicYear(NOV_2026)).toBe(2026)
    expect(academicYear(MAR_2027)).toBe(2026)
  })
  it('cảnh báo khóa cũ, không cảnh báo khóa năm nhất', () => {
    expect(oldCohortWarning('K23', NOV_2026)).toMatch(/học kỳ thứ 7/)
    expect(oldCohortWarning('K26', NOV_2026)).toBeNull()
    expect(oldCohortWarning('K26', MAR_2027)).toBeNull()
    expect(oldCohortWarning('', NOV_2026)).toBeNull()
  })
})
