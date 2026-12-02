/** Color helpers for item colors (M0005-14). */

/** Card colors used when an item has no color of its own (matches tokens.css surface / text). */
export const DEFAULT_BG = '#FFFFFF'
export const DEFAULT_TEXT = '#14151C'

/** Preset palette of the color picker: soft backgrounds first, then strong colors that work as text. */
export const PRESET_COLORS = [
  '#FFFFFF', '#F1F2F6', '#FDECEC', '#FFF1E0', '#FFF8D6', '#E6F7EC',
  '#E3F2FF', '#EEF0FF', '#F6EAFE', '#14151C', '#6E7287', '#E5484D',
  '#F08C00', '#C99A00', '#16A36A', '#1C7ED6', '#5B5BF6', '#AE3EC9',
] as const

export function normalizeHex(value: string): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim())
  return match ? `#${match[1]!.toUpperCase()}` : null
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const channel = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

/** WCAG contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** M0005-14 (SHOULD): below 3:1 large text becomes hard to read, on screen and in Play. */
export function isLowContrast(bg: string | null, text: string | null): boolean {
  return contrastRatio(bg ?? DEFAULT_BG, text ?? DEFAULT_TEXT) < 3
}
