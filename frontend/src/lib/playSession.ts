/**
 * Play timer logic (M0006, TEST-03). Pure TypeScript: no Vue, no DOM, no timers.
 * Every method takes the current time (`now`, milliseconds from `performance.now()` or `Date.now()`), so
 * the timer is always computed from timestamps and never from counting intervals (M0006-06). A tab that
 * was in the background catches up on the next `tick(now)`.
 *
 * Rules (M0006-04/05/08/09/10, D-04, D-05, D-06):
 * - Items run in pre-order; a parent item is an item with its own time.
 * - A timed item counts down. At 0 it shows 00:00:00 for `GRACE_MS` and then moves on by itself: the item
 *   keeps its result (or none), its actual time is its time limit and it is marked `timedOut`. The grace
 *   second is not added to the actual time and is measured on the play clock, so pausing freezes it too.
 * - ✓ / ✕ records the result and the time so far and moves on; during the grace second the actual time is
 *   the time limit.
 * - An item with 00:00:00 has no limit: it counts up and only moves on with ✓ / ✕ / Next.
 * - Next records the time so far and keeps the item's result (empty unless chosen before).
 * - Prev records the current item like Next, then restarts the previous item from its full time; its
 *   earlier result is kept. Prev on the first item restarts it.
 * - Ending early records the current item like Next; items never reached stay empty.
 */

import { depthOf, numberLabels, type EditorItem } from './itemTree'

export type PlayResult = 'DONE' | 'FAILED' | null
export type PlayStatus = 'FINISHED' | 'ENDED_EARLY'
export type PlayPhase = 'playing' | 'finished'

/** How long 00:00:00 stays on screen before a timed-out item moves on (M0006-05). */
export const GRACE_MS = 1000
/** The timer turns to its warning color when this little time is left (M0006-13). */
export const WARNING_MS = 5000

export interface PlayItem {
  label: string
  depth: 1 | 2
  content: string
  plannedSec: number
  bgColor: string | null
  textColor: string | null
}

export interface ItemRecord {
  /** null = never played. */
  actualMs: number | null
  result: PlayResult
  /** The time limit ran out on this item (shown with ⏱, M0006-11). */
  timedOut: boolean
}

/** One item of the snapshot sent to `POST /api/laps/{id}/plays` (P0001-04). */
export interface PlayedItem {
  depth: 1 | 2
  content: string
  plannedSec: number
  actualSec: number | null
  result: PlayResult
  timedOut: boolean
}

export interface PlayView {
  phase: PlayPhase
  status: PlayStatus | null
  index: number
  total: number
  paused: boolean
  countUp: boolean
  elapsedMs: number
  remainingMs: number
  /** Seconds to show: remaining (rounded up) for a countdown, elapsed for a count-up. */
  displaySec: number
  /** Time is up and the item is about to move on (00:00:00 on screen). */
  inGrace: boolean
  warning: boolean
  /** 0–1 share of the time limit used, or null for a count-up item. */
  progress: number | null
  /** Grows by one every time an item moves on by itself, so the screen can show a transition. */
  autoAdvances: number
}

/** A saved lap's items in play order (pre-order, M0006-04) with their number labels. */
export function toPlayItems(items: readonly EditorItem[]): PlayItem[] {
  const labels = numberLabels(items)
  return items.map((item, i) => ({
    label: labels[i] as string,
    depth: depthOf(item),
    content: item.content,
    plannedSec: item.durationSec,
    bgColor: item.bgColor,
    textColor: item.textColor,
  }))
}

/** Whole seconds of a recorded time, never rounded up (the countdown shows the rest rounded up). */
export function toSeconds(ms: number): number {
  return Math.max(0, Math.floor(ms / 1000))
}

/** Finish screen (M0006-11): choosing the same mark again clears it. */
export function toggleResult(current: PlayResult, chosen: 'DONE' | 'FAILED'): PlayResult {
  return current === chosen ? null : chosen
}

export class PlaySession {
  readonly items: readonly PlayItem[]
  private readonly records: ItemRecord[]
  private index = 0
  private phase: PlayPhase = 'playing'
  private status: PlayStatus | null = null
  private paused = false
  /** Play-clock time of the current item before the running segment. */
  private accumulatedMs = 0
  /** When the running segment began; null while paused or before start. */
  private segmentStart: number | null = null
  private started = false
  private autoAdvances = 0

  constructor(items: readonly PlayItem[]) {
    if (items.length === 0) throw new Error('A play needs at least one item.')
    this.items = items
    this.records = items.map(() => ({ actualMs: null, result: null, timedOut: false }))
  }

  get isStarted(): boolean {
    return this.started
  }

  get isFinished(): boolean {
    return this.phase === 'finished'
  }

  /** Starts the first item (after the 3-2-1 countdown, M0006-02). */
  start(now: number): void {
    if (this.started) return
    this.started = true
    this.segmentStart = now
  }

  /**
   * Moves past every timed item whose time and grace second have run out by `now`. Each next item starts
   * exactly when the previous one ran out, so a background tab loses no time. Returns true if it moved.
   */
  tick(now: number): boolean {
    let moved = false
    while (this.isRunning() && !this.isCountUp()) {
      const limit = this.limitMs()
      if (this.elapsed(now) < limit + GRACE_MS) break
      const ranOutAt = (this.segmentStart as number) + (limit + GRACE_MS - this.accumulatedMs)
      this.record(limit, this.current().result, true)
      this.autoAdvances++
      this.advance(ranOutAt)
      moved = true
    }
    return moved
  }

  /** Play/Pause is one button (M0006-07). */
  togglePause(now: number): void {
    if (!this.started || this.phase !== 'playing') return
    this.tick(now)
    if (this.phase !== 'playing') return
    if (this.paused) {
      this.paused = false
      this.segmentStart = now
    } else {
      this.accumulatedMs = this.elapsed(now)
      this.segmentStart = null
      this.paused = true
    }
  }

  /** ✓ / ✕: records the result and the time, then moves on (M0006-09). */
  mark(result: 'DONE' | 'FAILED', now: number): void {
    if (!this.canAct(now)) return
    this.recordCurrent(now, result)
    this.advance(now)
  }

  /** Next item; this one keeps its earlier result or stays empty (M0006-08). */
  next(now: number): void {
    if (!this.canAct(now)) return
    this.recordCurrent(now, this.current().result)
    this.advance(now)
  }

  /** Previous item, timed again from its full time; its result is kept (M0006-08, D-05). */
  prev(now: number): void {
    if (!this.canAct(now)) return
    if (this.index > 0) {
      this.recordCurrent(now, this.current().result)
      this.index--
    }
    this.restartCurrent(now)
  }

  /** ← during a play (M0006-10): items never reached keep empty times and results. */
  endEarly(now: number): void {
    if (!this.started || this.phase !== 'playing') return
    this.tick(now)
    if (this.phase !== 'playing') return
    this.recordCurrent(now, this.current().result)
    this.phase = 'finished'
    this.status = 'ENDED_EARLY'
    this.segmentStart = null
  }

  /** Finish screen: change the result of any item (M0006-11). */
  setResult(index: number, result: PlayResult): void {
    const record = this.records[index]
    if (record) record.result = result
  }

  recordsView(): readonly Readonly<ItemRecord>[] {
    return this.records.map((r) => ({ ...r }))
  }

  view(now: number): PlayView {
    const finished = this.phase === 'finished'
    const countUp = !finished && this.isCountUp()
    const limit = finished ? 0 : this.limitMs()
    const elapsedMs = finished ? 0 : this.elapsed(now)
    const remainingMs = countUp ? 0 : Math.max(0, limit - elapsedMs)
    const inGrace = !finished && this.started && !countUp && elapsedMs >= limit
    return {
      phase: this.phase,
      status: this.status,
      index: Math.min(this.index, this.items.length - 1),
      total: this.items.length,
      paused: this.paused,
      countUp,
      elapsedMs,
      remainingMs,
      displaySec: countUp ? toSeconds(elapsedMs) : Math.ceil(remainingMs / 1000),
      inGrace,
      warning: !finished && !countUp && this.started && remainingMs <= WARNING_MS,
      progress: countUp || finished ? null : Math.min(1, limit === 0 ? 1 : elapsedMs / limit),
      autoAdvances: this.autoAdvances,
    }
  }

  /** The snapshot to store (P0001-04). */
  toSnapshot(): PlayedItem[] {
    return this.items.map((item, i) => {
      const r = this.records[i] as ItemRecord
      return {
        depth: item.depth,
        content: item.content,
        plannedSec: item.plannedSec,
        actualSec: r.actualMs === null ? null : toSeconds(r.actualMs),
        result: r.result,
        timedOut: r.timedOut,
      }
    })
  }

  // --- internals ---

  private current(): ItemRecord {
    return this.records[this.index] as ItemRecord
  }

  private limitMs(): number {
    return (this.items[this.index] as PlayItem).plannedSec * 1000
  }

  private isCountUp(): boolean {
    return (this.items[this.index] as PlayItem).plannedSec === 0
  }

  private isRunning(): boolean {
    return this.started && this.phase === 'playing' && !this.paused && this.segmentStart !== null
  }

  private elapsed(now: number): number {
    if (this.segmentStart === null) return this.accumulatedMs
    return this.accumulatedMs + Math.max(0, now - this.segmentStart)
  }

  private canAct(now: number): boolean {
    if (!this.started || this.phase !== 'playing') return false
    this.tick(now)
    return this.phase === 'playing'
  }

  /** Records the current item; within the grace second the time is the limit and it counts as timed out. */
  private recordCurrent(now: number, result: PlayResult): void {
    const elapsed = this.elapsed(now)
    const limit = this.limitMs()
    if (!this.isCountUp() && elapsed >= limit) {
      this.record(limit, result, true)
    } else {
      this.record(elapsed, result, false)
    }
  }

  private record(actualMs: number, result: PlayResult, timedOut: boolean): void {
    const r = this.current()
    r.actualMs = actualMs
    r.result = result
    r.timedOut = timedOut
  }

  private advance(at: number): void {
    this.index++
    if (this.index >= this.items.length) {
      this.index = this.items.length - 1
      this.phase = 'finished'
      this.status = 'FINISHED'
      this.segmentStart = null
      this.paused = false
      return
    }
    this.restartCurrent(at)
  }

  private restartCurrent(at: number): void {
    this.accumulatedMs = 0
    this.segmentStart = this.paused ? null : at
  }
}
