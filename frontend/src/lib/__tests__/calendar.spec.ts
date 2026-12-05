import { describe, expect, it } from 'vitest'
import { monthGrid, monthTitle, outOfRange, shiftMonth, todayText, WEEKDAYS } from '../calendar'

describe('calendar (FIX2-13)', () => {
  it('names months and weekdays in English', () => {
    expect(monthTitle(2026, 11)).toBe('December 2026')
    expect(WEEKDAYS.join(' ')).toBe('Su Mo Tu We Th Fr Sa')
  })

  it('shows six Sunday-first weeks with the neighbours greyed', () => {
    const days = monthGrid(2026, 11) // December 2026 starts on a Tuesday
    expect(days).toHaveLength(42)
    expect(days[0]).toEqual({ date: '2026-11-29', day: 29, inMonth: false })
    expect(days[2]).toEqual({ date: '2026-12-01', day: 1, inMonth: true })
    expect(days.filter((d) => d.inMonth)).toHaveLength(31)
  })

  it('moves across years and checks the range', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 })
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 })
    expect(outOfRange('2026-12-01', '2026-12-02')).toBe(true)
    expect(outOfRange('2026-12-03', '2026-12-02', '2026-12-03')).toBe(false)
    expect(todayText(new Date(2026, 1, 3))).toBe('2026-02-03')
  })
})
