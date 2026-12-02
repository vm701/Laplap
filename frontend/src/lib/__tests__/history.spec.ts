import { describe, expect, it } from 'vitest'
import { createHistory } from '../history'

describe('createHistory (M0005-19)', () => {
  it('undoes and redoes snapshots', () => {
    const h = createHistory<number>()
    h.record(1)
    h.record(2)
    expect(h.undo(3)).toBe(2)
    expect(h.undo(2)).toBe(1)
    expect(h.undo(1)).toBeNull()
    expect(h.redo(1)).toBe(2)
    expect(h.redo(2)).toBe(3)
    expect(h.canRedo).toBe(false)
  })

  it('merges edits of the same group within the merge window', () => {
    let t = 0
    const h = createHistory<string>({ now: () => t, mergeMs: 1000 })
    h.record('', 'content:a')
    t = 200
    h.record('H', 'content:a')
    t = 400
    h.record('He', 'content:a')
    expect(h.undo('Hey')).toBe('')
    expect(h.canUndo).toBe(false)
  })

  it('a new change clears the redo stack and the limit drops the oldest', () => {
    const h = createHistory<number>({ limit: 2 })
    h.record(1)
    h.record(2)
    h.record(3)
    expect(h.undo(4)).toBe(3)
    h.record(10)
    expect(h.canRedo).toBe(false)
    expect(h.undo(11)).toBe(10)
    expect(h.undo(10)).toBe(2)
    expect(h.undo(2)).toBeNull()
  })
})
