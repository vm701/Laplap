<script setup lang="ts">
/**
 * P0001 play history of one lap: newest first in local time (P0001-01), status and ✓ · ✕ · – summary
 * (P0001-02), an accordion with every played item as recorded (P0001-03, P0001-04), delete after a
 * confirmation (P0001-05), empty state and infinite scroll (P0001-06).
 */
import { onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import PlayResultList from '@/components/play/PlayResultList.vue'
import { playsApi, type PlayHistory } from '@/api/plays'
import { useDialog } from '@/composables/useDialog'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { ApiError } from '@/utils/api'
import { formatDateTime, formatDuration } from '@/utils/time'

const props = defineProps<{ lapId: number }>()
const emit = defineEmits<{ lapMissing: [] }>()

const dialog = useDialog()
const open = ref<Set<number>>(new Set())
/** FIX-P0001-01: rows stay rendered after the first opening, so closing can animate them away. */
const rendered = ref<Set<number>>(new Set())
const deleting = ref<number | null>(null)

const list = useInfiniteList<PlayHistory>(async (cursor, signal) => {
  try {
    return await playsApi.list(props.lapId, cursor, signal)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) emit('lapMissing')
    throw e
  }
})

function toggle(id: number) {
  const next = new Set(open.value)
  if (next.has(id)) next.delete(id)
  else {
    next.add(id)
    if (!rendered.value.has(id)) rendered.value = new Set(rendered.value).add(id)
  }
  open.value = next
}

function totalActual(play: PlayHistory) {
  return play.items.reduce((sum, i) => sum + (i.actualSec ?? 0), 0)
}

async function remove(play: PlayHistory) {
  const ok = await dialog.confirm(`Delete the play from ${formatDateTime(play.startedAt)}?`, {
    title: 'Delete this play?',
    confirmText: 'Delete',
    danger: true,
  })
  if (!ok) return
  deleting.value = play.id
  try {
    await playsApi.remove(play.id)
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) {
      dialog.toast(e instanceof Error ? e.message : 'Could not delete this play.', { variant: 'error' })
      return
    }
  } finally {
    deleting.value = null
  }
  list.items.value = list.items.value.filter((p) => p.id !== play.id)
  triggerRef(list.items)
  dialog.toast('Play deleted.', { variant: 'success' })
}

onMounted(() => void list.reset())
</script>

<template>
  <div class="history" aria-live="polite">
    <template v-if="!list.loadedOnce.value && list.loading.value">
      <div v-for="n in 4" :key="n" class="skeleton" />
    </template>

    <div v-else-if="list.loadedOnce.value && list.items.value.length === 0 && !list.error.value" class="empty">
      <AppIcon name="history" :size="28" />
      <p>No plays yet. Press <strong>Play!</strong> to run this lap and your results will show up here.</p>
    </div>

    <TransitionGroup tag="ul" name="row" class="plays">
      <li v-for="play in list.items.value" :key="play.id" class="play" :class="{ open: open.has(play.id) }">
        <div class="head">
          <button
            type="button"
            class="summary"
            :aria-expanded="open.has(play.id)"
            :aria-controls="`play-${play.id}`"
            @click="toggle(play.id)"
          >
            <span class="when">{{ formatDateTime(play.startedAt) }}</span>
            <span class="status" :class="play.status === 'FINISHED' ? 'finished' : 'early'">
              {{ play.status === 'FINISHED' ? 'Finished' : 'Ended early' }}
            </span>
            <!-- FIX2-12: three lines, symbol then number; the symbols and the numbers each line up. -->
            <span class="counts">
              <span class="sym done" title="Done">✓</span>
              <span class="num done">{{ play.summary.done }}</span>
              <span class="sym failed" title="Not done">✕</span>
              <span class="num failed">{{ play.summary.failed }}</span>
              <span class="sym empty-count" title="No result">–</span>
              <span class="num empty-count">{{ play.summary.empty }}</span>
            </span>
            <span class="total">{{ formatDuration(totalActual(play)) }}</span>
            <AppIcon name="chevron" :size="16" class="chevron" />
          </button>
          <button
            type="button"
            class="icon-btn delete"
            :disabled="deleting === play.id"
            :aria-label="`Delete the play from ${formatDateTime(play.startedAt)}`"
            title="Delete"
            @click="remove(play)"
          >
            <AppIcon name="trash" :size="16" />
          </button>
        </div>
        <div :id="`play-${play.id}`" class="body" :inert="!open.has(play.id)" :aria-hidden="!open.has(play.id)">
          <div class="body-clip">
            <div class="body-inner">
              <PlayResultList v-if="rendered.has(play.id)" :rows="play.items" />
            </div>
          </div>
        </div>
      </li>
    </TransitionGroup>

    <div v-if="list.error.value" class="error">
      <p>{{ list.error.value }}</p>
      <button type="button" class="btn btn-secondary" @click="list.retry()">Try again</button>
    </div>
    <ListSpinner v-else-if="list.loadedOnce.value && list.loading.value" />
    <div :ref="(el) => (list.sentinel.value = el as HTMLElement | null)" class="sentinel" />
  </div>
</template>

<style scoped>
.history {
  display: grid;
  gap: var(--space-2);
  min-height: 40vh;
  align-content: start;
}
.plays {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.play {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  transition: box-shadow var(--duration-fast) var(--ease-standard);
}
.play.open {
  box-shadow: var(--shadow-sm);
}
.head {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding-right: var(--space-2);
}
/* FIX-P0001-02: fixed columns, so the ✓ · ✕ · – summary starts at the same place on every row whatever the
   date or status text. */
.summary {
  display: grid;
  grid-template-columns: 12.75rem 6.75rem auto 1fr auto;
  flex: 1;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  min-width: 0;
  padding: var(--space-3);
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.summary:focus-visible {
  outline: none;
  box-shadow: var(--shadow-focus);
}
.when {
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.status {
  justify-self: start;
  padding: 2px 8px;
  white-space: nowrap;
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}
.status.finished {
  background: var(--color-success-soft);
  color: var(--color-success);
}
.status.early {
  background: var(--color-warning-soft);
  color: color-mix(in srgb, var(--color-warning) 70%, black);
}
.counts {
  display: inline-grid;
  grid-template-columns: auto auto;
  align-items: center;
  column-gap: var(--space-2);
  font-size: var(--font-size-sm);
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}
.counts .sym {
  justify-self: center;
}
.counts .num {
  justify-self: end;
}
.counts .done {
  color: var(--color-success);
}
.counts .failed {
  color: var(--color-danger);
}
.counts .empty-count {
  color: var(--color-text-muted);
}
.total {
  justify-self: end;
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.chevron {
  color: var(--color-text-muted);
  transition: transform var(--duration-normal) var(--ease-standard);
}
.play.open .chevron {
  transform: rotate(180deg);
}
.delete {
  color: var(--color-text-muted);
}
.delete:hover:not(:disabled) {
  color: var(--color-danger);
}
/* FIX-P0001-01: open and close by animating the row height (0fr ↔ 1fr) and opacity — both ways. */
.body {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows var(--duration-slow) var(--ease-standard),
    opacity var(--duration-normal) var(--ease-standard);
}
.play.open .body {
  grid-template-rows: 1fr;
  opacity: 1;
}
.body-clip {
  min-height: 0;
  overflow: hidden;
}
@media (prefers-reduced-motion: reduce) {
  .body {
    transition: none;
  }
}
.body-inner {
  margin: 0 var(--space-3) var(--space-3);
  border-top: 1px solid var(--color-border);
}
.row-leave-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-standard);
}
.row-leave-to {
  opacity: 0;
  transform: translateX(16px);
}
.row-move {
  transition: transform var(--duration-normal) var(--ease-standard);
}
.skeleton {
  height: 52px;
  border-radius: var(--radius-md);
  background: linear-gradient(90deg, var(--color-gray-100), var(--color-gray-50), var(--color-gray-100));
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
.empty,
.error {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-4);
  text-align: center;
  color: var(--color-text-muted);
}
.error p {
  color: var(--color-danger);
}
.more {
  text-align: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.sentinel {
  height: 1px;
}
@media (max-width: 560px) {
  .summary {
    grid-template-columns: auto 1fr auto auto;
  }
  .when {
    grid-column: 1 / -1;
  }
}
</style>
