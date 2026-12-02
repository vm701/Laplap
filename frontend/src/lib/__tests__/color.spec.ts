import { describe, expect, it } from 'vitest'
import { contrastRatio, isLowContrast, normalizeHex } from '../color'

describe('color helpers (M0005-14)', () => {
  it('normalizes hex colors', () => {
    expect(normalizeHex('abcdef')).toBe('#ABCDEF')
    expect(normalizeHex(' #00ff00 ')).toBe('#00FF00')
    expect(normalizeHex('#fff')).toBeNull()
    expect(normalizeHex('red')).toBeNull()
  })
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0)
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5)
  })
  it('flags hard-to-read combinations, defaults included', () => {
    expect(isLowContrast(null, null)).toBe(false)
    expect(isLowContrast('#FFFFFF', '#FFF8D6')).toBe(true)
    expect(isLowContrast('#14151C', null)).toBe(true)
    expect(isLowContrast('#14151C', '#FFFFFF')).toBe(false)
  })
})
