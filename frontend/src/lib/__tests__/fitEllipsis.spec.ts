import { describe, expect, it } from 'vitest'
import { fit } from '@/lib/fitEllipsis'

/** jsdom has no layout: each character is 10px wide, the box 100px. */
function box(width = 100): HTMLElement {
  const el = document.createElement('span')
  Object.defineProperty(el, 'clientWidth', { get: () => width })
  Object.defineProperty(el, 'scrollWidth', { get: () => Array.from(el.textContent ?? '').length * 10 })
  return el
}

describe('fit (notification lap titles)', () => {
  it('leaves a title that fits alone', () => {
    const el = box()
    fit(el, '@short')
    expect(el.textContent).toBe('@short')
  })

  it('cuts a long title to the longest start that fits with "…", filling the box', () => {
    const el = box()
    fit(el, `@${'ㅇㄷ'.repeat(30)}`)
    expect(el.textContent).toBe('@ㅇㄷㅇㄷㅇㄷㅇㄷ…')
    expect(Array.from(el.textContent!).length * 10).toBe(100)
  })

  it('never ends in a space before "…"', () => {
    const el = box()
    fit(el, '@abcdefg  hijklmnop')
    expect(el.textContent).toBe('@abcdefg…')
  })
})
