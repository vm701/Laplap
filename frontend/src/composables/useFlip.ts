/**
 * FLIP animation for list reorders (M0005-16): remember where elements are, change the DOM, then animate
 * each element from its old position to the new one with a transform only (no layout work per frame).
 */
export interface Flip {
  /** Call right before the change. */
  capture(): void
  /** Call after the DOM has been updated (e.g. after `await nextTick()`). */
  play(): void
}

export function useFlip(
  container: () => HTMLElement | null,
  selector = '[data-flip-key]',
  durationMs = 220,
): Flip {
  let first = new Map<string, DOMRect>()

  function elements(): HTMLElement[] {
    const root = container()
    return root ? Array.from(root.querySelectorAll<HTMLElement>(selector)) : []
  }

  return {
    capture() {
      first = new Map(elements().map((el) => [el.dataset.flipKey!, el.getBoundingClientRect()]))
    },
    play() {
      if (first.size === 0) return
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const moved: HTMLElement[] = []
      // Read all positions first, then write: one layout pass for the whole list.
      const deltas = elements().map((el) => {
        const before = first.get(el.dataset.flipKey!)
        const after = el.getBoundingClientRect()
        return { el, dx: before ? before.left - after.left : 0, dy: before ? before.top - after.top : 0 }
      })
      first = new Map()
      if (reduced) return
      for (const { el, dx, dy } of deltas) {
        if (dx === 0 && dy === 0) continue
        el.style.transition = 'none'
        el.style.transform = `translate(${dx}px, ${dy}px)`
        moved.push(el)
      }
      if (moved.length === 0) return
      requestAnimationFrame(() => {
        for (const el of moved) {
          el.style.transition = `transform ${durationMs}ms cubic-bezier(0.2, 0, 0, 1)`
          el.style.transform = ''
        }
        setTimeout(() => moved.forEach((el) => (el.style.transition = '')), durationMs + 50)
      })
    },
  }
}
