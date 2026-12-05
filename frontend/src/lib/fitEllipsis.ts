import type { Directive } from 'vue'

/**
 * `v-fit-ellipsis="text"`: shows `text` on one line and, when it does not fit the element's max width, cuts it to
 * the longest start that fits with "…". Unlike CSS `text-overflow`, which leaves the rest of the box empty (up to
 * one wide character), the element then ends right after "…", so what follows it (e.g. a ".") stays attached.
 * The element should be `inline-block`, `white-space: nowrap`, `overflow: hidden` with a `max-width`.
 */
type FitEl = HTMLElement & { _fitText?: string; _fitObserver?: ResizeObserver }

export function fit(el: HTMLElement, text: string) {
  el.textContent = text
  if (el.scrollWidth <= el.clientWidth) return
  const chars = Array.from(text)
  let lo = 0
  let hi = chars.length - 1
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    el.textContent = `${chars.slice(0, mid).join('').trimEnd()}…`
    if (el.scrollWidth <= el.clientWidth) lo = mid
    else hi = mid - 1
  }
  el.textContent = `${chars.slice(0, lo).join('').trimEnd()}…`
}

export const vFitEllipsis: Directive<FitEl, string> = {
  mounted(el, { value }) {
    el._fitText = value
    fit(el, value)
    if (typeof ResizeObserver === 'undefined' || !el.parentElement) return
    let width = el.parentElement.clientWidth
    el._fitObserver = new ResizeObserver(() => {
      const now = el.parentElement?.clientWidth ?? 0
      if (now === width) return
      width = now
      fit(el, el._fitText ?? '')
    })
    el._fitObserver.observe(el.parentElement)
  },
  updated(el, { value }) {
    if (value === el._fitText) return
    el._fitText = value
    fit(el, value)
  },
  unmounted(el) {
    el._fitObserver?.disconnect()
  },
}
