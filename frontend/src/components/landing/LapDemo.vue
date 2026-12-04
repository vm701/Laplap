<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { formatDuration } from '@/utils/time'

/**
 * M0001-05: a small, looping "lap being played" demo for the hero. Purely decorative: the results are
 * scripted and the clock runs a little faster than real time (one demo second every 300 ms) — lively, but
 * slow enough that a minute still reads as a minute (FIX-M0001-04).
 */
interface DemoItem {
  label: string
  content: string
  planned: number
  depth: 1 | 2
  /** Scripted outcome: finished in time or not. */
  done: boolean
  /** Fraction of the planned time used before the result is recorded. */
  uses: number
}

const items: DemoItem[] = [
  { label: '1', content: 'Introduce yourself', planned: 30, depth: 1, done: true, uses: 0.8 },
  { label: '2', content: 'Why this role?', planned: 45, depth: 1, done: true, uses: 0.6 },
  { label: '2-1', content: 'A project you led', planned: 20, depth: 2, done: false, uses: 1 },
  { label: '3', content: 'Questions for us', planned: 20, depth: 1, done: true, uses: 0.7 },
]

const TICK_MS = 300
/** A short breath between items, and a longer one on "Lap done" before it starts over. */
const ITEM_PAUSE_TICKS = Math.round(900 / TICK_MS)
const END_PAUSE_TICKS = Math.round(3000 / TICK_MS)
const current = ref(0)
const remaining = ref(items[0]!.planned)
const results = ref<(boolean | null)[]>(items.map(() => null))
const finished = ref(false)
let timer: number | undefined
let pause = 0

const active = computed(() => items[current.value]!)
const progress = computed(() => 1 - remaining.value / active.value.planned)

function reset() {
  current.value = 0
  remaining.value = items[0]!.planned
  results.value = items.map(() => null)
  finished.value = false
}

function tick() {
  if (pause > 0) {
    pause--
    return
  }
  if (finished.value) {
    reset()
    return
  }
  const item = active.value
  remaining.value = Math.max(0, remaining.value - 1)
  const used = item.planned - remaining.value
  if (used >= Math.round(item.planned * item.uses)) {
    results.value[current.value] = item.done
    if (current.value === items.length - 1) {
      finished.value = true
      pause = END_PAUSE_TICKS
      return
    }
    current.value++
    remaining.value = items[current.value]!.planned
    pause = ITEM_PAUSE_TICKS
  }
}

onMounted(() => {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    results.value = [true, true, null, null]
    current.value = 2
    remaining.value = 30
    return
  }
  timer = window.setInterval(tick, TICK_MS)
})
onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <div class="demo" aria-hidden="true">
    <div class="demo-head">
      <span class="dot red" />
      <span class="dot yellow" />
      <span class="dot green" />
      <span class="demo-title">Interview practice</span>
    </div>

    <div class="clock">
      <svg viewBox="0 0 120 120" class="ring">
        <circle cx="60" cy="60" r="52" class="track" />
        <circle
          cx="60"
          cy="60"
          r="52"
          class="bar"
          :style="{ strokeDashoffset: 326.7 * progress }"
        />
      </svg>
      <div class="clock-text">
        <span class="clock-label">{{ finished ? 'Lap done' : active.label }}</span>
        <span class="clock-time">{{ formatDuration(remaining) }}</span>
      </div>
    </div>

    <ol class="items">
      <li
        v-for="(item, i) in items"
        :key="item.label"
        :class="{ current: i === current && !finished, sub: item.depth === 2 }"
      >
        <span class="label">{{ item.label }}</span>
        <span class="content">{{ item.content }}</span>
        <span class="planned">{{ formatDuration(item.planned).slice(3) }}</span>
        <!-- FIX-M0001-04: the slot is always there, so a result appearing never changes the row's height. -->
        <span class="result-slot">
          <Transition name="pop">
            <span v-if="results[i] !== null" class="result" :class="results[i] ? 'ok' : 'no'">
              {{ results[i] ? '✓' : '✕' }}
            </span>
          </Transition>
        </span>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.demo {
  width: 100%;
  max-width: 420px;
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  box-shadow: var(--shadow-lg);
}
.demo-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: var(--space-4);
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.red {
  background: #ff6159;
}
.yellow {
  background: #ffbd2e;
}
.green {
  background: #28c840;
}
.demo-title {
  margin-left: var(--space-2);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-muted);
}
.clock {
  position: relative;
  display: grid;
  place-items: center;
  width: 160px;
  height: 160px;
  margin: 0 auto var(--space-4);
}
.ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
}
.track,
.bar {
  fill: none;
  stroke-width: 8;
}
.track {
  stroke: var(--color-surface-sunken);
}
.bar {
  stroke: var(--color-primary);
  stroke-linecap: round;
  stroke-dasharray: 326.7;
  transition: stroke-dashoffset 300ms linear;
}
.clock-text {
  display: grid;
  justify-items: center;
}
.clock-label {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-muted);
}
.clock-time {
  font-family: var(--font-mono);
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
}
.items {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: grid;
  grid-template-columns: 2.25rem 1fr auto 1.5rem;
  min-height: 40px;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  transition:
    background var(--duration-normal) var(--ease-standard),
    border-color var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-emphasized);
}
li.sub {
  margin-left: var(--space-5);
}
li.current {
  border-color: var(--color-selection-border);
  background: var(--color-selection);
  transform: scale(1.02);
}
.label {
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-muted);
}
.content {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.planned {
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
.result-slot {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
}
.result {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-inverse);
}
.result.ok {
  background: var(--color-success);
}
.result.no {
  background: var(--color-danger);
}
.pop-enter-active {
  transition:
    transform var(--duration-slow) var(--ease-emphasized),
    opacity var(--duration-normal) var(--ease-standard);
}
.pop-enter-from {
  opacity: 0;
  transform: scale(0.3);
}
</style>
