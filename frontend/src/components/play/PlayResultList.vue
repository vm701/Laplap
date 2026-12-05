<script setup lang="ts">
/**
 * Played items with their actual and planned times and ✓ / ✕ (M0006-11, P0001-03). Shared by the Finish
 * screen (editable) and the play history modal (read only). Sub-items are indented; on long content the
 * time and the result line up with the last line of the row.
 */
import AppIcon from '@/components/ui/AppIcon.vue'
import type { PlayResult } from '@/lib/playSession'
import { formatDuration } from '@/utils/time'

export interface ResultRow {
  label: string
  depth: 1 | 2
  content: string
  plannedSec: number
  actualSec: number | null
  result: PlayResult
  timedOut: boolean
}

const props = defineProps<{
  rows: readonly ResultRow[]
  editable?: boolean
  /** FIX2-09: after an early end, items never reached (no time) cannot get a result and look blocked. */
  lockUnreached?: boolean
}>()
const emit = defineEmits<{ toggle: [index: number, result: 'DONE' | 'FAILED'] }>()

function actual(row: ResultRow) {
  return row.actualSec === null ? '--:--:--' : formatDuration(row.actualSec)
}

function planned(row: ResultRow) {
  return row.plannedSec === 0 ? 'no limit' : formatDuration(row.plannedSec)
}

function over(row: ResultRow) {
  return row.actualSec !== null && row.plannedSec > 0 && row.actualSec > row.plannedSec
}

function resultLabel(result: PlayResult) {
  return result === 'DONE' ? 'Done' : result === 'FAILED' ? 'Not done' : 'No result'
}

function locked(row: ResultRow) {
  return !!props.lockUnreached && row.actualSec === null
}

function toggle(index: number, result: 'DONE' | 'FAILED') {
  const row = props.rows[index]
  if (props.editable && row && !locked(row)) emit('toggle', index, result)
}
</script>

<template>
  <ol class="results">
    <li
      v-for="(row, index) in rows"
      :key="index"
      class="row"
      :class="{ sub: row.depth === 2, skipped: row.actualSec === null, unreached: editable && locked(row) }"
      :title="editable && locked(row) ? 'Not reached in this play' : undefined"
    >
      <span class="label">{{ row.label }}.</span>
      <span class="content">{{ row.content || 'Untitled item' }}</span>
      <span class="time" :class="{ over: over(row) }">
        <span v-if="row.timedOut" class="timed-out" role="img" aria-label="Time ran out" title="Time ran out">
          <AppIcon name="timer" :size="14" />
        </span>
        <span class="actual">{{ actual(row) }}</span>
        <span class="planned">/ {{ planned(row) }}</span>
      </span>
      <span v-if="editable" class="marks" role="group" :aria-label="`Result of ${row.label}`">
        <button
          type="button"
          class="mark done"
          :class="{ active: row.result === 'DONE' }"
          :aria-pressed="row.result === 'DONE'"
          aria-label="Done"
          :disabled="locked(row)"
          @click="toggle(index, 'DONE')"
        >
          <AppIcon name="check" :size="16" />
        </button>
        <button
          type="button"
          class="mark failed"
          :class="{ active: row.result === 'FAILED' }"
          :aria-pressed="row.result === 'FAILED'"
          aria-label="Not done"
          :disabled="locked(row)"
          @click="toggle(index, 'FAILED')"
        >
          <AppIcon name="close" :size="16" />
        </button>
      </span>
      <span
        v-else
        class="result"
        :class="row.result?.toLowerCase() ?? 'empty'"
        role="img"
        :aria-label="resultLabel(row.result)"
      >
        <AppIcon v-if="row.result === 'DONE'" name="check" :size="14" />
        <AppIcon v-else-if="row.result === 'FAILED'" name="close" :size="14" />
        <template v-else>–</template>
      </span>
    </li>
  </ol>
</template>

<style scoped>
.results {
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: grid;
  grid-template-columns: 2.75rem 1fr auto auto;
  align-items: end;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-2);
  border-bottom: 1px solid var(--color-border);
}
.row:last-child {
  border-bottom: none;
}
.row.sub {
  padding-left: var(--space-8);
}
.row.skipped .content,
.row.skipped .label {
  color: var(--color-text-muted);
}
.label {
  align-self: start;
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
  color: var(--color-text-muted);
}
.content {
  align-self: start;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.time.over .actual {
  color: var(--color-danger);
}
.planned {
  color: var(--color-text-muted);
}
.timed-out {
  display: inline-flex;
  color: var(--color-warning);
}
.marks {
  display: inline-flex;
  gap: var(--space-1);
}
.mark {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text-muted);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-standard),
    color var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-emphasized);
}
.mark:hover:not(:disabled) {
  border-color: var(--color-border-strong);
}
/* FIX2-09: not reached in an ended-early play — faded, and its ✓ ✕ blocked. */
.row.unreached {
  opacity: 0.55;
}
.mark:disabled {
  background: var(--color-surface-sunken);
  cursor: not-allowed;
}
.mark:active {
  transform: scale(0.9);
}
.mark.done.active {
  border-color: var(--color-success);
  background: var(--color-success);
  color: var(--color-text-inverse);
}
.mark.failed.active {
  border-color: var(--color-danger);
  background: var(--color-danger);
  color: var(--color-text-inverse);
}
.result {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-full);
  font-weight: var(--font-weight-semibold);
}
.result.done {
  background: var(--color-success-soft);
  color: var(--color-success);
}
.result.failed {
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.result.empty {
  color: var(--color-text-muted);
}
@media (max-width: 640px) {
  .row {
    grid-template-columns: 2.25rem 1fr auto;
  }
  .row .time {
    grid-column: 2;
    grid-row: 2;
  }
  .row.sub {
    padding-left: var(--space-5);
  }
}
</style>
