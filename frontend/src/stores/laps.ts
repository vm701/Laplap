import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { lapsApi, type Lap, type LapSummary } from '@/api/laps'
import { formatMonthDay, localDateKey } from '@/utils/time'

export const RECENT_DAYS = 7

export interface DateGroup<T> {
  key: string
  label: string
  items: T[]
}

/** Groups rows by the local date of `createdAt`, keeping their (newest first) order (SB-04, P0002-01, TZ-04). */
export function groupByLocalDate<T extends { createdAt: string }>(
  rows: readonly T[],
  label: (createdAt: string) => string = formatMonthDay,
): DateGroup<T>[] {
  const groups: DateGroup<T>[] = []
  for (const row of rows) {
    const key = localDateKey(row.createdAt)
    let group = groups.at(-1)
    if (!group || group.key !== key) {
      group = { key, label: label(row.createdAt), items: [] }
      groups.push(group)
    }
    group.items.push(row)
  }
  return groups
}

/** `[from, to)` in UTC for the last `days` local days including today (TZ-04). */
export function recentRange(days = RECENT_DAYS, now = new Date()): { from: string; to: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1))
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return { from: start.toISOString(), to: end.toISOString() }
}

function summaryOf(lap: Lap): LapSummary {
  return {
    id: lap.id,
    title: lap.title,
    visibility: lap.visibility,
    createdAt: lap.createdAt,
    publishedAt: lap.publishedAt,
    likeCount: lap.likeCount,
    commentCount: lap.commentCount,
    downloadCount: lap.downloadCount,
  }
}

/** The sidebar's recent laps (SB-04). */
export const useLapsStore = defineStore('laps', () => {
  const recent = ref<LapSummary[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)
  let requestId = 0

  const groups = computed(() => groupByLocalDate(recent.value))

  async function refresh(): Promise<void> {
    const id = ++requestId
    loading.value = true
    error.value = null
    try {
      const { from, to } = recentRange()
      const res = await lapsApi.recent(from, to)
      if (id === requestId) recent.value = res.items
    } catch (e) {
      if (id === requestId) error.value = e instanceof Error ? e.message : 'Could not load laps.'
    } finally {
      if (id === requestId) {
        loading.value = false
        loaded.value = true
      }
    }
  }

  /** Keeps the list in step after the editor saved a lap, without a round trip. */
  function upsert(lap: Lap): void {
    const summary = summaryOf(lap)
    const index = recent.value.findIndex((l) => l.id === lap.id)
    if (index !== -1) recent.value.splice(index, 1, summary)
    else recent.value.unshift(summary)
  }

  function patch(id: number, fields: Partial<LapSummary>): void {
    const index = recent.value.findIndex((l) => l.id === id)
    if (index !== -1) recent.value.splice(index, 1, { ...recent.value[index]!, ...fields })
  }

  async function remove(id: number): Promise<void> {
    await lapsApi.remove(id)
    forget(id)
  }

  /** Drops a lap that no longer exists (deleted here or elsewhere). */
  function forget(id: number): void {
    recent.value = recent.value.filter((l) => l.id !== id)
  }

  /** FIX2-02: empties the list for the next account; a load still on its way for the old one is dropped. */
  function reset(): void {
    requestId++
    recent.value = []
    loading.value = false
    loaded.value = false
    error.value = null
  }

  return { recent, groups, loading, loaded, error, refresh, upsert, patch, remove, forget, reset }
})
