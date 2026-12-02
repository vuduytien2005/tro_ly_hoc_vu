import { describe, expect, it } from 'vitest'
import {
  EMPTY_TN7,
  cancelTask,
  countMessage,
  elapsedSeconds,
  finishTask,
  nextPerson,
  nextTask,
  normalizePerson,
  parseTn7State,
  removeRecord,
  startTask,
  tn7EnabledFromUrl,
  tn7ToCsv,
  type Tn7State,
} from './tn7'

const T0 = 1_000_000

function run(state: Tn7State, task: 'N1' | 'N2', seconds: number, messages: number): Tn7State {
  let s = startTask(state, task, T0)
  for (let i = 0; i < messages; i++) s = countMessage(s)
  return finishTask(s, 'dat', '', T0 + seconds * 1000)
}

describe('mã người tham gia', () => {
  it('chuẩn hóa và tăng', () => {
    expect(normalizePerson(' p3 ')).toBe('P03')
    expect(normalizePerson('P12')).toBe('P12')
    expect(nextPerson('P09')).toBe('P10')
    expect(nextPerson('abc')).toBe('abc')
  })
})

describe('ghi nhiệm vụ', () => {
  it('đếm tin nhắn chỉ khi đang chạy, ghi thời gian làm tròn', () => {
    expect(countMessage(EMPTY_TN7)).toBe(EMPTY_TN7)
    let s = startTask(EMPTY_TN7, 'N2', T0)
    s = countMessage(countMessage(s))
    expect(elapsedSeconds(s.running!, T0 + 61_400)).toBe(61)
    s = finishTask(s, 'dat_co_tro_giup', '  Hỏi "lịch học" ', T0 + 61_600)
    expect(s.running).toBeNull()
    expect(s.records).toEqual([
      {
        ma_nguoi: 'P01',
        nhiem_vu: 'N2',
        ket_qua: 'dat_co_tro_giup',
        thoi_gian_s: 62,
        so_tin_nhan: 2,
        ghi_chu: 'Hỏi "lịch học"',
      },
    ])
  })

  it('thời gian tối thiểu 1 giây; làm lại thay dòng cũ; hủy không ghi', () => {
    let s = run(EMPTY_TN7, 'N1', 0, 0)
    expect(s.records[0].thoi_gian_s).toBe(1)
    s = run(s, 'N1', 30, 3)
    expect(s.records).toHaveLength(1)
    expect(s.records[0].so_tin_nhan).toBe(3)
    const cancelled = cancelTask(startTask(s, 'N2', T0))
    expect(cancelled.records).toHaveLength(1)
    expect(cancelled.running).toBeNull()
  })

  it('nhiệm vụ tiếp theo theo từng người, xóa dòng', () => {
    let s = run(EMPTY_TN7, 'N1', 10, 1)
    expect(nextTask(s)).toBe('N2')
    expect(nextTask({ ...s, person: 'P02' })).toBe('N1')
    s = removeRecord(s, 'P01', 'N1')
    expect(nextTask(s)).toBe('N1')
  })
})

describe('xuất CSV', () => {
  it('đúng cột run_tn7.py đọc, có BOM, sắp theo người rồi nhiệm vụ, bọc ngoặc kép', () => {
    let s = run(EMPTY_TN7, 'N2', 20, 2)
    s = finishTask(startTask({ ...s, person: 'P01' }, 'N1', T0), 'khong_dat', 'nói "xong", sai', T0 + 300_000)
    s = run({ ...s, person: 'P00' }, 'N1', 5, 1)
    const csv = tn7ToCsv(s.records)
    expect(csv.startsWith('﻿ma_nguoi,nhiem_vu,ket_qua,thoi_gian_s,so_tin_nhan,ghi_chu\r\n')).toBe(
      true,
    )
    const rows = csv.slice(1).trim().split('\r\n').slice(1)
    expect(rows.map((r) => r.slice(0, 6))).toEqual(['P00,N1', 'P01,N1', 'P01,N2'])
    expect(rows[1]).toBe('P01,N1,khong_dat,300,0,"nói ""xong"", sai"')
  })
})

describe('lưu trữ', () => {
  it('đọc lại trạng thái, bỏ dòng hỏng, dữ liệu lạ -> trống', () => {
    const s = run(EMPTY_TN7, 'N1', 10, 1)
    expect(parseTn7State(JSON.stringify(s))).toEqual(s)
    const broken = JSON.stringify({ ...s, records: [...s.records, { ma_nguoi: 'P01', nhiem_vu: 'N9' }] })
    expect(parseTn7State(broken).records).toHaveLength(1)
    expect(parseTn7State('không phải json')).toEqual(EMPTY_TN7)
    expect(parseTn7State(null)).toEqual(EMPTY_TN7)
  })

  it('bật/tắt bằng ?tn7=', () => {
    expect(tn7EnabledFromUrl('?tn7=1', false)).toBe(true)
    expect(tn7EnabledFromUrl('?tn7=0', true)).toBe(false)
    expect(tn7EnabledFromUrl('?x=1', true)).toBe(true)
    expect(tn7EnabledFromUrl('', false)).toBe(false)
  })
})
