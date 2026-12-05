<script setup lang="ts">
/**
 * P0002 View all: every lap of mine grouped by local creation date, newest first, with title, date range
 * and status filters (P0002-01/02). Infinite scroll with a keyset cursor (COM-08); clicking a lap closes
 * the modal and opens it in the editor (P0002-03).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import DateField from '@/components/ui/DateField.vue'
import { lapsApi, type LapSummary, type Visibility } from '@/api/laps'
import { useCurrentModal } from '@/components/modal/modalContext'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { groupByLocalDate } from '@/stores/laps'
import { useEditorStore } from '@/stores/editor'
import { formatDate, localDateRangeToUtc } from '@/utils/time'

const router = useRouter()
const modal = useCurrentModal()
const editor = useEditorStore()

const title = ref('')
const fromDate = ref('')
const toDate = ref('')
const status = ref<'ALL' | Visibility>('ALL')

const rangeError = computed(() =>
  fromDate.value && toDate.value && fromDate.value > toDate.value ? 'The start date is after the end date.' : null,
)

const list = useInfiniteList<LapSummary>((cursor, signal) => {
  const range = localDateRangeToUtc(fromDate.value || null, toDate.value || null)
  return lapsApi.search(
    {
      title: title.value.trim() || undefined,
      ...range,
      visibility: status.value === 'ALL' ? undefined : status.value,
      cursor,
      size: 20,
    },
    signal,
  )
})

const groups = computed(() => groupByLocalDate(list.items.value, (createdAt) => formatDate(createdAt)))
const filtered = computed(() => !!(title.value.trim() || fromDate.value || toDate.value || status.value !== 'ALL'))

let titleTimer: ReturnType<typeof setTimeout> | null = null
watch(title, () => {
  if (titleTimer) clearTimeout(titleTimer)
  titleTimer = setTimeout(search, 300)
})
watch([fromDate, toDate, status], search)
// FIX2-17: a closed modal leaves no timer behind.
onBeforeUnmount(() => {
  if (titleTimer) clearTimeout(titleTimer)
})

function search() {
  if (titleTimer) clearTimeout(titleTimer)
  if (rangeError.value) return
  void list.refresh()
}

/** FIX-P0002-02: back to how the list looked when it was opened. */
function clearFilters() {
  title.value = ''
  fromDate.value = ''
  toDate.value = ''
  status.value = 'ALL'
}

function open(lap: LapSummary) {
  modal.close()
  void router.push(`/app/laps/${lap.id}`)
}

function time(createdAt: string) {
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(createdAt))
}

onMounted(() => void list.reset())
</script>

<template>
  <div class="all-laps">
    <form class="filters" role="search" @submit.prevent="search">
      <label class="search">
        <AppIcon name="search" :size="16" />
        <input v-model="title" class="input" type="search" placeholder="Search by title" maxlength="100" aria-label="Title" />
      </label>
      <div class="row">
        <label class="date">
          <span>From</span>
          <DateField v-model="fromDate" :max="toDate || undefined" />
        </label>
        <label class="date">
          <span>To</span>
          <DateField v-model="toDate" :min="fromDate || undefined" />
        </label>
        <div class="segmented" role="radiogroup" aria-label="Status">
          <button
            v-for="option in (['ALL', 'PRIVATE', 'PUBLISHED'] as const)"
            :key="option"
            type="button"
            role="radio"
            :aria-checked="status === option"
            :class="{ active: status === option }"
            @click="status = option"
          >
            {{ option === 'ALL' ? 'All' : option === 'PRIVATE' ? 'Private' : 'Published' }}
          </button>
        </div>
        <button type="button" class="btn btn-ghost reset" :disabled="!filtered" @click="clearFilters">
          <AppIcon name="refresh" :size="14" /> Reset
        </button>
      </div>
      <p v-if="rangeError" class="field-error">{{ rangeError }}</p>
    </form>

    <div class="results" :class="{ stale: list.refreshing.value }" aria-live="polite" :aria-busy="list.loading.value">
      <template v-if="!list.loadedOnce.value && list.loading.value">
        <div v-for="n in 6" :key="n" class="skeleton" :style="{ width: `${90 - n * 6}%` }" />
      </template>

      <div v-else-if="list.loadedOnce.value && list.items.value.length === 0" class="empty">
        <AppIcon name="list" :size="28" />
        <p v-if="filtered">No laps match these filters.</p>
        <p v-else>You have no laps yet. Create one with <strong>+ New lap</strong>.</p>
        <button v-if="filtered" type="button" class="btn btn-secondary" @click="clearFilters">Clear filters</button>
      </div>

      <section v-for="group in groups" :key="group.key" class="group">
        <h3 class="group-title">{{ group.label }}</h3>
        <ul>
          <li v-for="lap in group.items" :key="lap.id">
            <button type="button" class="lap" :class="{ current: editor.lapId === lap.id }" @click="open(lap)">
              <span class="lap-title">{{ lap.title }}</span>
              <span class="badge" :class="lap.visibility.toLowerCase()">
                <AppIcon :name="lap.visibility === 'PUBLISHED' ? 'globe' : 'lock'" :size="12" />
                {{ lap.visibility === 'PUBLISHED' ? 'Published' : 'Private' }}
              </span>
              <span class="time">{{ time(lap.createdAt) }}</span>
            </button>
          </li>
        </ul>
      </section>

      <div v-if="list.error.value" class="error">
        <p>{{ list.error.value }}</p>
        <button type="button" class="btn btn-secondary" @click="list.retry()">Try again</button>
      </div>
      <ListSpinner v-else-if="list.loadedOnce.value && list.loading.value && !list.refreshing.value" />
      <div :ref="(el) => (list.sentinel.value = el as HTMLElement | null)" class="sentinel" />
    </div>
  </div>
</template>

<style scoped>
.all-laps {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-height: 50vh;
}
/* FIX-P0002-03: while a filter change loads, the old rows stay and fade a little, then the new ones fade in. */
.results {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.results.stale {
  opacity: 0.45;
  pointer-events: none;
}
.reset {
  height: 36px;
  gap: var(--space-1);
  white-space: nowrap;
}
.filters {
  position: sticky;
  top: calc(-1 * var(--space-2));
  z-index: 1;
  display: grid;
  gap: var(--space-3);
  padding: var(--space-2) 0 var(--space-3);
  background: var(--color-surface-raised);
  border-bottom: 1px solid var(--color-border);
}
.search {
  position: relative;
  display: flex;
  align-items: center;
  color: var(--color-text-muted);
}
.search :deep(svg) {
  position: absolute;
  left: 12px;
}
.search .input {
  padding-left: 36px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
}
.date {
  display: grid;
  gap: 4px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
.date :deep(.input) {
  width: 160px;
  height: 38px;
}
.segmented {
  display: inline-flex;
  margin-left: auto;
  padding: 3px;
  border-radius: var(--radius-md);
  background: var(--color-surface-sunken);
}
.segmented button {
  height: 32px;
  padding: 0 var(--space-3);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-standard),
    color var(--duration-fast) var(--ease-standard);
}
.segmented button.active {
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-xs);
}
.results {
  display: grid;
  /* FIX2-14: a long title must not widen the track (and the rows) past the modal; the title ellipsizes. */
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}
.group-title {
  margin-bottom: var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.lap {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-3);
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.lap:hover,
.lap:focus-visible {
  background: var(--color-surface-sunken);
}
.lap.current {
  background: var(--color-primary-soft);
}
.lap-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}
.badge.private {
  background: var(--color-surface-sunken);
  color: var(--color-text-muted);
}
.badge.published {
  background: var(--color-success-soft);
  color: var(--color-success);
}
.time {
  width: 72px;
  text-align: right;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.skeleton {
  height: 40px;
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
@media (max-width: 640px) {
  .segmented {
    margin-left: 0;
  }
  .date :deep(.input) {
    width: 140px;
  }
}
</style>
