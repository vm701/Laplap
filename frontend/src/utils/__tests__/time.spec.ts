import { afterEach, describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatMonthDay,
  localDateKey,
  localDateRangeToUtc,
  MAX_DURATION_SEC,
  parseDuration,
} from '../time'

const originalTz = process.env.TZ

afterEach(() => {
  process.env.TZ = originalTz
})

describe('display formatting (TZ-03, TZ-05)', () => {
  const instant = '2026-11-29T01:00:00.000Z'

  it('shows the same instant in the viewer time zone', () => {
    expect(formatDateTime(instant, 'Asia/Seoul')).toBe('Nov 29, 2026 10:00 AM')
    expect(formatDateTime(instant, 'America/Los_Angeles')).toBe('Nov 28, 2026 5:00 PM')
    expect(formatDateTime(instant, 'UTC')).toBe('Nov 29, 2026 1:00 AM')
  })

  it('formats dates and month-day labels', () => {
    expect(formatDate(instant, 'Asia/Seoul')).toBe('Nov 29, 2026')
    expect(formatMonthDay(instant, 'America/New_York')).toBe('Nov 28')
  })

  it('groups by local calendar date (TZ-04)', () => {
    expect(localDateKey('2026-11-28T15:30:00.000Z', 'Asia/Seoul')).toBe('2026-11-29')
    expect(localDateKey('2026-11-28T15:30:00.000Z', 'UTC')).toBe('2026-11-28')
  })
})

describe('localDateRangeToUtc (TZ-04)', () => {
  it('converts a Seoul local day to a UTC half-open range', () => {
    process.env.TZ = 'Asia/Seoul'
    expect(localDateRangeToUtc('2026-11-29', '2026-11-29')).toEqual({
      from: '2026-11-28T15:00:00.000Z',
      to: '2026-11-29T15:00:00.000Z',
    })
  })

  it('handles a daylight-saving change in New York', () => {
    process.env.TZ = 'America/New_York'
    // DST ends on 2026-11-01: that local day is 25 hours long.
    expect(localDateRangeToUtc('2026-11-01', '2026-11-01')).toEqual({
      from: '2026-11-01T04:00:00.000Z',
      to: '2026-11-02T05:00:00.000Z',
    })
  })

  it('allows open-ended ranges', () => {
    process.env.TZ = 'UTC'
    expect(localDateRangeToUtc('2026-01-31', null)).toEqual({ from: '2026-01-31T00:00:00.000Z' })
    expect(localDateRangeToUtc(undefined, '2026-12-31')).toEqual({ to: '2027-01-01T00:00:00.000Z' })
    expect(localDateRangeToUtc()).toEqual({})
  })

  it('rejects malformed dates', () => {
    expect(() => localDateRangeToUtc('2026/11/29')).toThrow()
  })
})

describe('durations (5.5, TZ-05)', () => {
  it('formats seconds as HH:MM:SS', () => {
    expect(formatDuration(0)).toBe('00:00:00')
    expect(formatDuration(598)).toBe('00:09:58')
    expect(formatDuration(3661)).toBe('01:01:01')
    expect(formatDuration(MAX_DURATION_SEC)).toBe('99:59:59')
    expect(formatDuration(-5)).toBe('00:00:00')
    expect(formatDuration(59.9)).toBe('00:00:59')
  })

  it('parses valid time limits', () => {
    expect(parseDuration('00:00:00')).toBe(0)
    expect(parseDuration('00:10:00')).toBe(600)
    expect(parseDuration(' 99:59:59 ')).toBe(MAX_DURATION_SEC)
  })

  it.each(['', '1:00:00', '00:60:00', '00:00:60', '100:00:00', 'aa:bb:cc', '00:00', '-01:00:00'])(
    'rejects %j',
    (text) => {
      expect(parseDuration(text)).toBeNull()
    },
  )
})

describe('parseDurationInput (M0005-13)', () => {
  it('accepts HH:MM:SS and shorter forms', async () => {
    const { parseDurationInput } = await import('../time')
    expect(parseDurationInput('01:02:03')).toBe(3723)
    expect(parseDurationInput('1:30')).toBe(90)
    expect(parseDurationInput('45')).toBe(45)
    expect(parseDurationInput(' 99:59:59 ')).toBe(359999)
    expect(parseDurationInput('00:00:00')).toBe(0)
  })
  it('rejects values out of range or malformed', async () => {
    const { parseDurationInput } = await import('../time')
    for (const bad of ['', '1:60', '75:00', '100:00:00', 'abc', '1::2', '-1', '1:2:3:4', '90'])
      expect(parseDurationInput(bad), bad).toBeNull()
  })
})
