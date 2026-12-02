/**
 * Undo / redo stack of editor snapshots (M0005-19). Snapshots are immutable values, so storing them is
 * cheap. Consecutive edits with the same `group` (e.g. typing in one field) within `mergeMs` are merged
 * into one step, so undo does not go back one character at a time.
 */
export interface History<T> {
  /** Records `before` as an undo point for the change that is about to happen. */
  record(before: T, group?: string): void
  undo(current: T): T | null
  redo(current: T): T | null
  clear(): void
  readonly canUndo: boolean
  readonly canRedo: boolean
}

export function createHistory<T>(
  options: { limit?: number; mergeMs?: number; now?: () => number } = {},
): History<T> {
  const limit = options.limit ?? 100
  const mergeMs = options.mergeMs ?? 1000
  const now = options.now ?? (() => Date.now())
  const past: T[] = []
  let future: T[] = []
  let lastGroup: string | undefined
  let lastAt = 0

  return {
    record(before, group) {
      const t = now()
      future = []
      if (group !== undefined && group === lastGroup && t - lastAt < mergeMs) {
        lastAt = t
        return
      }
      past.push(before)
      if (past.length > limit) past.shift()
      lastGroup = group
      lastAt = t
    },
    undo(current) {
      const previous = past.pop()
      if (previous === undefined) return null
      future.push(current)
      lastGroup = undefined
      return previous
    },
    redo(current) {
      const next = future.pop()
      if (next === undefined) return null
      past.push(current)
      lastGroup = undefined
      return next
    },
    clear() {
      past.length = 0
      future = []
      lastGroup = undefined
    },
    get canUndo() {
      return past.length > 0
    },
    get canRedo() {
      return future.length > 0
    },
  }
}
