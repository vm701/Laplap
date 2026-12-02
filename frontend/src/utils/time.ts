/**
 * Time helpers (REQUIREMENTS 5.2).
 * - The server always speaks ISO-8601 UTC (TZ-02).
 * - Everything shown to the user is in the browser's time zone (TZ-03).
 * - Date-based filters use the user's local dates, converted to a UTC range (TZ-04).
 */

const LOCALE = 'en-US'

function partsOf(date: Date, options: Intl.DateTimeFormatOptions, timeZone?: string) {
  const parts = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  return get
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

/** `Nov 29, 2026 10:00 AM` (TZ-05). */
export function formatDateTime(value: string | Date, timeZone?: string): string {
  const get = partsOf(
    toDate(value),
    {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    },
    timeZone,
  )
  return `${get('month')} ${get('day')}, ${get('year')} ${get('hour')}:${get('minute')} ${get('dayPeriod')}`
}

/** `Nov 29, 2026`. */
/** `10:05 AM` in the browser time zone (TZ-01). */
export function formatTime(value: string | Date): string {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(toDate(value))
}

export function formatDate(value: string | Date, timeZone?: string): string {
  const get = partsOf(toDate(value), { year: 'numeric', month: 'short', day: 'numeric' }, timeZone)
  return `${get('month')} ${get('day')}, ${get('year')}`
}

/** `Nov 29` — sidebar date group label (SB-04). */
export function formatMonthDay(value: string | Date, timeZone?: string): string {
  const get = partsOf(toDate(value), { month: 'short', day: 'numeric' }, timeZone)
  return `${get('month')} ${get('day')}`
}

/** Local calendar date `YYYY-MM-DD` of an instant, used to group lists by local day (TZ-04). */
export function localDateKey(value: string | Date, timeZone?: string): string {
  const get = partsOf(
    toDate(value),
    { year: 'numeric', month: '2-digit', day: '2-digit' },
    timeZone,
  )
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Today's local date as `YYYY-MM-DD`. */
export function todayKey(now: Date = new Date()): string {
  return localDateKey(now)
}

/** ISO-8601 UTC string with milliseconds, e.g. `2026-11-29T01:00:00.000Z` (TZ-02). */
export function toIsoUtc(date: Date): string {
  return date.toISOString()
}

function parseYmd(ymd: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!match) throw new Error(`Invalid date: ${ymd}`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/**
 * Converts an inclusive range of local dates into a half-open UTC range `[from, to)` for the API
 * (TZ-04). Uses the browser's time zone, so daylight-saving days are handled by the platform.
 *
 *   localDateRangeToUtc('2026-11-29', '2026-11-29') in Asia/Seoul
 *   → { from: '2026-11-28T15:00:00.000Z', to: '2026-11-29T15:00:00.000Z' }
 */
export function localDateRangeToUtc(
  fromYmd?: string | null,
  toYmd?: string | null,
): { from?: string; to?: string } {
  const result: { from?: string; to?: string } = {}
  if (fromYmd) {
    const [y, m, d] = parseYmd(fromYmd)
    result.from = toIsoUtc(new Date(y, m - 1, d))
  }
  if (toYmd) {
    const [y, m, d] = parseYmd(toYmd)
    result.to = toIsoUtc(new Date(y, m - 1, d + 1))
  }
  return result
}

/** Upper bound of an item's time limit: 99:59:59 (5.5). */
export const MAX_DURATION_SEC = 99 * 3600 + 59 * 60 + 59

/** Seconds → `HH:MM:SS` (TZ-05). Negative values are clamped to 0. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const seconds = s % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

/** `HH:MM:SS` → seconds, or null if the text is not a valid time limit (00:00:00–99:59:59). */
export function parseDuration(text: string): number | null {
  const match = /^(\d{2}):([0-5]\d):([0-5]\d)$/.exec(text.trim())
  if (!match) return null
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

/**
 * Lenient time-limit input for the editor (M0005-13): `HH:MM:SS`, `H:MM:SS`, `MM:SS` or `SS`, with
 * minutes and seconds below 60 and at most 99:59:59. Returns seconds, or null when invalid.
 *
 *   parseDurationInput('1:30') → 90     parseDurationInput('01:02:03') → 3723
 */
export function parseDurationInput(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,2}(:\d{1,2}){0,2}$/.test(trimmed)) return null
  const parts = trimmed.split(':').map(Number)
  while (parts.length < 3) parts.unshift(0)
  const [h, m, s] = parts as [number, number, number]
  if (m > 59 || s > 59) return null
  const total = h * 3600 + m * 60 + s
  return total <= MAX_DURATION_SEC ? total : null
}
