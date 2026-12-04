import { describe, expect, it } from 'vitest'
import {
  applyTimeEdit,
  formatTimeDigits,
  isCompleteSecurityCode,
  isValidDate,
  maskDate,
  maskSecurityCode,
  secondsToTimeDigits,
  timeDigits,
  timeTextToSeconds,
} from '../inputMask'

/** Types `keys` one by one at the end of the field, as the browser would. */
function typeInto(start: string, keys: string): string {
  let text = start
  for (const key of keys) text = applyTimeEdit(text, text + key)
  return text
}

describe('time mask (FIX-M0005-20, FIX-M0005-21)', () => {
  it('fills HH:MM:SS from the right with only digits typed', () => {
    expect(typeInto('', '1')).toBe('00:00:01')
    expect(typeInto('', '130')).toBe('00:01:30')
    expect(typeInto('', '13000')).toBe('01:30:00')
    expect(typeInto('', '995959')).toBe('99:59:59')
  })

  it('refuses anything but digits', () => {
    expect(typeInto('', 'a')).toBe('')
    expect(typeInto('00:01:30', 'x:-. ')).toBe('00:01:30')
    expect(typeInto('', '1a3b0')).toBe('00:01:30')
  })

  it('refuses a seventh digit', () => {
    expect(typeInto('99:59:59', '1')).toBe('99:59:59')
    expect(timeDigits('1234567')).toBeNull()
  })

  it('Backspace takes the last digit off; deleting everything and typing again works the same way', () => {
    // The browser removes the last character of "00:01:30".
    expect(applyTimeEdit('00:01:30', '00:01:3')).toBe('00:00:13')
    expect(applyTimeEdit('00:00:13', '')).toBe('')
    expect(typeInto(applyTimeEdit('01:30:00', ''), '45')).toBe('00:00:45')
  })

  it('takes pasted text in any shape', () => {
    expect(applyTimeEdit('', '1:30')).toBe('00:01:30')
    expect(applyTimeEdit('', '01:30:00')).toBe('01:30:00')
    expect(applyTimeEdit('', ' 2h 05m ')).toBe('00:02:05')
    expect(applyTimeEdit('00:00:10', 'oops')).toBe('')
    expect(applyTimeEdit('00:00:10', '12:34:56:78')).toBe('00:00:10')
  })

  it('reads the range 00:00:00–99:59:59 and flags minutes or seconds over 59', () => {
    expect(timeTextToSeconds('')).toBe(0)
    expect(timeTextToSeconds('00:00:00')).toBe(0)
    expect(timeTextToSeconds('99:59:59')).toBe(359_999)
    expect(timeTextToSeconds('00:01:75')).toBeNull()
    expect(timeTextToSeconds('00:60:00')).toBeNull()
  })

  it('shows stored seconds the same way', () => {
    expect(formatTimeDigits(secondsToTimeDigits(90))).toBe('00:01:30')
    expect(formatTimeDigits(secondsToTimeDigits(359_999))).toBe('99:59:59')
    expect(secondsToTimeDigits(0)).toBe('')
  })
})

describe('security code mask (FIX-M0004-01)', () => {
  it('upper-cases, keeps code characters only and adds the hyphens', () => {
    expect(maskSecurityCode('abc')).toBe('ABC')
    expect(maskSecurityCode('abcd')).toBe('ABC-D')
    expect(maskSecurityCode('abcdefghjkmnpqrst')).toBe('ABC-DEFG-HJKMN-PQRST')
  })

  it('refuses free text such as 11111 and the look-alikes 0/O/1/I', () => {
    expect(maskSecurityCode('11111')).toBe('')
    expect(maskSecurityCode('0O1I')).toBe('')
    expect(maskSecurityCode('a!b@c#')).toBe('ABC')
  })

  it('takes a pasted code with or without hyphens and stops at 17 characters', () => {
    expect(maskSecurityCode('ABC-DEFG-HJKMN-PQRST')).toBe('ABC-DEFG-HJKMN-PQRST')
    expect(maskSecurityCode('abc defg hjkmn pqrst uvw')).toBe('ABC-DEFG-HJKMN-PQRST')
    expect(isCompleteSecurityCode('ABC-DEFG-HJKMN-PQRST')).toBe(true)
    expect(isCompleteSecurityCode('ABC-DEFG')).toBe(false)
  })
})

describe('date mask (FIX-M0007-03)', () => {
  it('shows YYYY-MM-DD with the hyphens added while typing', () => {
    expect(maskDate('2')).toBe('2')
    expect(maskDate('20261')).toBe('2026-1')
    expect(maskDate('202612')).toBe('2026-12')
    expect(maskDate('2026120')).toBe('2026-12-0')
    expect(maskDate('20261204')).toBe('2026-12-04')
  })

  it('drops anything but digits, takes pasted dates in other shapes and stops at eight digits', () => {
    expect(maskDate('abc')).toBe('')
    expect(maskDate('2026/12/04')).toBe('2026-12-04')
    expect(maskDate('2026. 12. 4.')).toBe('2026-12-4')
    expect(maskDate('2026-12-041')).toBe('2026-12-04')
  })

  it('accepts real calendar dates only', () => {
    expect(isValidDate('2026-12-04')).toBe(true)
    expect(isValidDate('2028-02-29')).toBe(true)
    expect(isValidDate('2026-02-29')).toBe(false)
    expect(isValidDate('2026-13-01')).toBe(false)
    expect(isValidDate('2026-12-4')).toBe(false)
    expect(isValidDate('')).toBe(false)
  })
})
