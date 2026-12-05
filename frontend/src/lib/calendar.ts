/**
 * FIX2-13: the month grid of the app's own date picker (English, whatever the browser or OS language).
 * Dates are local calendar days written `YYYY-MM-DD`.
 */
export const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

export interface CalendarDay {
  /** `YYYY-MM-DD` */
  date: string
  day: number
  /** Part of the shown month (not a leading or trailing day of the neighbours). */
  inMonth: boolean
}

const pad = (n: number) => String(n).padStart(2, '0')

export function toDateText(year: number, month: number, day: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}`
}

/** Today in the browser's time zone. */
export function todayText(now = new Date()): string {
  return toDateText(now.getFullYear(), now.getMonth(), now.getDate())
}

/** "December 2026" (`month` is 0–11). */
export function monthTitle(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`
}

/** Always 6 weeks (42 days), Sunday first, so the picker never changes height between months. */
export function monthGrid(year: number, month: number): CalendarDay[] {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  const days: CalendarDay[] = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    days.push({ date: toDateText(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: d.getMonth() === month })
  }
  return days
}

/** `{ year, month }` moved by `delta` months. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}

/** Outside `[min, max]` (either may be empty). `YYYY-MM-DD` compares as text. */
export function outOfRange(date: string, min?: string, max?: string): boolean {
  return (!!min && date < min) || (!!max && date > max)
}
