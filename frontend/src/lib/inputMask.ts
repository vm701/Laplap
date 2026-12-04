/**
 * Input masks (FIX-M0005-20, FIX-M0005-21, FIX-M0004-01): pure functions, so the rules are unit-tested apart
 * from the components that use them.
 */

// --- Time limit: HH:MM:SS, 00:00:00–99:59:59 -------------------------------------------------------------

/** At most six digits: HHMMSS. */
const TIME_DIGITS = 6

/**
 * The digits that count in what the field now holds: everything that is not a digit is dropped, and so are
 * leading zeros (the mask fills from the right, like a microwave timer: typing 1, 3, 0 gives 00:01:30).
 * Null when there would be more than six — the keystroke is refused.
 */
export function timeDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '')
  return digits.length > TIME_DIGITS ? null : digits
}

/** `HH:MM:SS` for the digits; an empty string for none (the field shows its placeholder). */
export function formatTimeDigits(digits: string): string {
  if (digits === '') return ''
  const six = digits.padStart(TIME_DIGITS, '0')
  return `${six.slice(0, 2)}:${six.slice(2, 4)}:${six.slice(4, 6)}`
}

/** Seconds for what the field shows; empty is 0. Null when minutes or seconds are over 59. */
export function timeTextToSeconds(text: string): number | null {
  if (text === '') return 0
  const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(text)
  if (!match) return null
  const [h, m, s] = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (m > 59 || s > 59) return null
  return h * 3600 + m * 60 + s
}

/** The digits that show `seconds` (0 → none). */
export function secondsToTimeDigits(seconds: number): string {
  const clamped = Math.max(0, Math.min(359_999, Math.floor(seconds)))
  const h = Math.floor(clamped / 3600)
  const m = Math.floor((clamped % 3600) / 60)
  const s = clamped % 60
  const six = `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}${String(s).padStart(2, '0')}`
  return six.replace(/^0+/, '')
}

/**
 * One edit of the time field: `previous` is what it showed, `raw` what the browser made of the edit (typed,
 * pasted, deleted). Returns what it should show now — the previous text when the edit is refused.
 */
export function applyTimeEdit(previous: string, raw: string): string {
  const digits = timeDigits(raw)
  return digits === null ? previous : formatTimeDigits(digits)
}

// --- Security code: XXX-XXXX-XXXXX-XXXXX -------------------------------------------------------------------

/** Letters and digits a code is made of (no 0/O/1/I, M0003-04). */
export const SECURITY_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_GROUPS = [3, 4, 5, 5]
const CODE_LENGTH = 17
/** `XXX-XXXX-XXXXX-XXXXX` */
export const SECURITY_CODE_MAX_LENGTH = CODE_LENGTH + CODE_GROUPS.length - 1

/**
 * What the security code field shows for typed or pasted text: upper case, only characters a code can hold,
 * at most 17 of them, with the hyphens put in as the groups fill up (`ABC-DEF…`).
 */
export function maskSecurityCode(raw: string): string {
  const chars = [...raw.toUpperCase()]
    .filter((c) => SECURITY_CODE_ALPHABET.includes(c))
    .slice(0, CODE_LENGTH)
  const groups: string[] = []
  let pos = 0
  for (const size of CODE_GROUPS) {
    if (pos >= chars.length) break
    groups.push(chars.slice(pos, pos + size).join(''))
    pos += size
  }
  return groups.join('-')
}

/** True for a complete code. */
export function isCompleteSecurityCode(text: string): boolean {
  return /^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(text)
}

// --- Date: YYYY-MM-DD (FIX-M0007-03) -----------------------------------------------------------------------

/** What a date field shows for typed or pasted text: digits only, hyphens added after the year and month. */
export function maskDate(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 4) return d
  if (d.length <= 6) return `${d.slice(0, 4)}-${d.slice(4)}`
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`
}

/** True for a real calendar date written as YYYY-MM-DD (no 2026-02-30). */
export function isValidDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (y < 1000 || mo < 1 || mo > 12 || d < 1) return false
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate()
}
