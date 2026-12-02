import { describe, expect, it } from 'vitest'
import {
  GRACE_MS,
  PlaySession,
  toPlayItems,
  toggleResult,
  type PlayItem,
} from '@/lib/playSession'
import { createItem } from '@/lib/itemTree'

function item(plannedSec: number, label = '1', depth: 1 | 2 = 1): PlayItem {
  return { label, depth, content: `item ${label}`, plannedSec, bgColor: null, textColor: null }
}

/** Three items: 10 s, 5 s, 20 s. Started at t = 0. */
function session(...secs: number[]): PlaySession {
  const s = new PlaySession(secs.map((sec, i) => item(sec, String(i + 1))))
  s.start(0)
  return s
}

describe('toPlayItems (M0006-04)', () => {
  it('keeps pre-order and numbers items like the editor', () => {
    const a = createItem({ content: 'A', durationSec: 60 })
    const b = createItem({ content: 'B', durationSec: 0 })
    const b1 = createItem({ content: 'B1', durationSec: 30, parentKey: b.key, bgColor: '#112233' })
    const c = createItem({ content: 'C', durationSec: 5 })
    const items = toPlayItems([a, b, b1, c])
    expect(items.map((i) => i.label)).toEqual(['1', '2', '2-1', '3'])
    expect(items.map((i) => i.depth)).toEqual([1, 1, 2, 1])
    expect(items[2]).toMatchObject({ content: 'B1', plannedSec: 30, bgColor: '#112233' })
  })
})

describe('PlaySession countdown (M0006-05, M0006-06)', () => {
  it('counts down from the start time, rounding the remaining seconds up', () => {
    const s = session(10)
    expect(s.view(0)).toMatchObject({ displaySec: 10, index: 0, total: 1, warning: false })
    expect(s.view(1).displaySec).toBe(10)
    expect(s.view(1000).displaySec).toBe(9)
    expect(s.view(4999).displaySec).toBe(6)
    expect(s.view(5000)).toMatchObject({ displaySec: 5, warning: true })
    expect(s.view(10_000)).toMatchObject({ displaySec: 0, inGrace: true, progress: 1 })
  })

  it('shows 00:00:00 for one second, then moves on by itself without adding the second', () => {
    const s = session(10, 5)
    expect(s.tick(10_999)).toBe(false)
    expect(s.view(10_999).index).toBe(0)
    expect(s.tick(11_000)).toBe(true)
    const v = s.view(11_000)
    expect(v).toMatchObject({ index: 1, displaySec: 5, autoAdvances: 1, inGrace: false })
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 10, result: null, timedOut: true })
  })

  it('catches up on several items after a background tab, without drift', () => {
    const s = session(10, 5, 20)
    // 10 s + 1 s grace, 5 s + 1 s grace → third item started at 17 s.
    s.tick(20_000)
    const v = s.view(20_000)
    expect(v.index).toBe(2)
    expect(v.elapsedMs).toBe(3000)
    expect(v.autoAdvances).toBe(2)
    expect(s.toSnapshot().map((i) => i.timedOut)).toEqual([true, true, false])
  })

  it('finishes after the last item times out (M0006-05)', () => {
    const s = session(2)
    s.tick(3000)
    expect(s.isFinished).toBe(true)
    expect(s.view(3000)).toMatchObject({ phase: 'finished', status: 'FINISHED' })
  })

  it('keeps an earlier result when an item times out', () => {
    const s = session(10, 10)
    s.mark('DONE', 2000) // item 1 done at 2 s
    s.prev(3000) // back to item 1, restarted at 3 s
    s.tick(3000 + 11_000)
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 10, result: 'DONE', timedOut: true })
  })
})

describe('PlaySession pause (M0006-07)', () => {
  it('stops the clock while paused, including the grace second', () => {
    const s = session(10, 10)
    s.togglePause(4000)
    expect(s.view(60_000)).toMatchObject({ paused: true, displaySec: 6 })
    s.togglePause(60_000)
    expect(s.view(61_000).displaySec).toBe(5)
    // Reach 0 at 66 s, pause inside the grace second.
    s.togglePause(66_500)
    s.tick(100_000)
    expect(s.view(100_000)).toMatchObject({ index: 0, inGrace: true })
    s.togglePause(100_000)
    s.tick(100_499)
    expect(s.view(100_499).index).toBe(0)
    s.tick(100_500)
    expect(s.view(100_500).index).toBe(1)
  })
})

describe('PlaySession marks and moves (M0006-08, M0006-09)', () => {
  it('✓ / ✕ record the result and the time so far, then move on', () => {
    const s = session(10, 10, 10)
    s.mark('DONE', 7_400)
    s.mark('FAILED', 7_400 + 12_000 - GRACE_MS - 500) // within item 2's limit (10.5 s)
    const snap = s.toSnapshot()
    expect(snap[0]).toMatchObject({ actualSec: 7, result: 'DONE', timedOut: false })
    expect(snap[1]).toMatchObject({ actualSec: 10, result: 'FAILED', timedOut: true })
    expect(s.view(30_000).index).toBe(2)
  })

  it('a mark during the grace second records the time limit, not the extra time', () => {
    const s = session(10, 10)
    s.mark('DONE', 10_600)
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 10, result: 'DONE', timedOut: true })
    expect(s.view(10_600)).toMatchObject({ index: 1, elapsedMs: 0 })
  })

  it('Next leaves the result empty and records the time so far', () => {
    const s = session(10, 10)
    s.next(3_200)
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 3, result: null, timedOut: false })
  })

  it('Prev restarts the previous item from its full time and keeps its result', () => {
    const s = session(10, 10)
    s.mark('FAILED', 4_000)
    s.prev(6_000)
    expect(s.view(6_000)).toMatchObject({ index: 0, displaySec: 10 })
    expect(s.toSnapshot()[0]!.result).toBe('FAILED')
    // Timed again: the last measured time is the one kept.
    s.next(8_500)
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 2, result: 'FAILED' })
    // Pressing again changes the result.
    s.prev(9_000)
    s.mark('DONE', 10_000)
    expect(s.toSnapshot()[0]!.result).toBe('DONE')
  })

  it('Prev on the first item restarts it', () => {
    const s = session(10)
    s.prev(4_000)
    expect(s.view(4_000)).toMatchObject({ index: 0, displaySec: 10 })
  })

  it('Next on the last item finishes the play', () => {
    const s = session(10)
    s.next(1_000)
    expect(s.view(1_000)).toMatchObject({ phase: 'finished', status: 'FINISHED' })
  })

  it('ignores input before the start and after the end', () => {
    const s = new PlaySession([item(10)])
    s.mark('DONE', 100)
    expect(s.toSnapshot()[0]!.actualSec).toBeNull()
    s.start(0)
    s.mark('DONE', 1_000)
    s.mark('FAILED', 2_000)
    expect(s.toSnapshot()[0]!.result).toBe('DONE')
  })
})

describe('PlaySession count-up items (00:00:00)', () => {
  it('counts up and never moves on by itself', () => {
    const s = session(0, 10)
    s.tick(3_600_000)
    expect(s.view(3_600_000)).toMatchObject({
      index: 0,
      countUp: true,
      displaySec: 3600,
      progress: null,
      warning: false,
      inGrace: false,
    })
    s.mark('DONE', 3_600_000)
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 3600, timedOut: false })
  })
})

describe('PlaySession ending early (M0006-10)', () => {
  it('records the current item and leaves unplayed items empty', () => {
    const s = session(10, 10, 10)
    s.mark('DONE', 5_000)
    s.endEarly(9_000)
    expect(s.view(9_000)).toMatchObject({ phase: 'finished', status: 'ENDED_EARLY' })
    expect(s.toSnapshot()).toEqual([
      { depth: 1, content: 'item 1', plannedSec: 10, actualSec: 5, result: 'DONE', timedOut: false },
      { depth: 1, content: 'item 2', plannedSec: 10, actualSec: 4, result: null, timedOut: false },
      { depth: 1, content: 'item 3', plannedSec: 10, actualSec: null, result: null, timedOut: false },
    ])
  })
})

describe('Finish screen results (M0006-11)', () => {
  it('choosing the same mark again clears it', () => {
    expect(toggleResult(null, 'DONE')).toBe('DONE')
    expect(toggleResult('DONE', 'DONE')).toBeNull()
    expect(toggleResult('DONE', 'FAILED')).toBe('FAILED')
  })

  it('setResult changes a stored result but never the time', () => {
    const s = session(10)
    s.next(4_000)
    s.setResult(0, 'FAILED')
    expect(s.toSnapshot()[0]).toMatchObject({ actualSec: 4, result: 'FAILED' })
  })
})
