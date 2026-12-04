<script setup lang="ts">
/**
 * T0001 My laps: every lap of mine, newest / oldest / published first (T0001-02), with its status and, for a
 * published lap, its reactions. A private lap opens C0001 (read-only, Edit), a published one C0002 (T0001-03).
 */
import { onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import { lapsApi, type LapSort, type LapSummary } from '@/api/laps'
import type { LapDetail } from '@/api/community'
import { useAppModals } from '@/composables/useAppModals'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { formatDateTime } from '@/utils/time'

const SORTS: { value: LapSort; label: string }[] = [
  { value: 'LATEST', label: 'Newest' },
  { value: 'OLDEST', label: 'Oldest' },
  { value: 'STATUS', label: 'Status' },
]

const { openLap } = useAppModals()
const sort = ref<LapSort>('LATEST')
const list = useInfiniteList<LapSummary>((cursor, signal) =>
  lapsApi.search({ sort: sort.value, cursor, size: 20 }, signal),
)

function setSort(value: LapSort) {
  if (sort.value === value) return
  sort.value = value
  void list.reset()
}

function patch(detail: LapDetail) {
  const row = list.items.value.find((l) => l.id === detail.id)
  if (!row) return
  Object.assign(row, {
    likeCount: detail.likeCount,
    commentCount: detail.commentCount,
    downloadCount: detail.downloadCount,
  })
  triggerRef(list.items)
}

function open(lap: LapSummary) {
  openLap(lap.id, lap.title, { onChange: patch, onMissing: () => void list.reset() })
}

onMounted(() => void list.reset())
</script>

<template>
  <div class="tab">
    <div class="toolbar">
      <div class="segmented" role="radiogroup" aria-label="Sort">
        <button
          v-for="option in SORTS"
          :key="option.value"
          type="button"
          role="radio"
          :aria-checked="sort === option.value"
          :class="{ active: sort === option.value }"
          @click="setSort(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <SkeletonRows v-if="!list.loadedOnce.value && list.loading.value" :count="6" :height="44" />
    <div v-else-if="list.loadedOnce.value && list.items.value.length === 0" class="empty">
      <AppIcon name="list" :size="28" />
      <p>You have no laps yet. Create one with <strong>+ New lap</strong>.</p>
    </div>
    <ul v-else class="list">
      <li v-for="lap in list.items.value" :key="lap.id">
        <button type="button" class="row row-btn" @click="open(lap)">
          <span class="row-title">{{ lap.title }}</span>
          <span v-if="lap.visibility === 'PUBLISHED'" class="counts" aria-label="Reactions">
            <span title="Likes"><AppIcon name="heart" :size="14" />{{ lap.likeCount }}</span>
            <span title="Comments"><AppIcon name="comment" :size="14" />{{ lap.commentCount }}</span>
            <span title="Downloads"><AppIcon name="download" :size="14" />{{ lap.downloadCount }}</span>
          </span>
          <span class="badge" :class="lap.visibility.toLowerCase()">
            <AppIcon :name="lap.visibility === 'PUBLISHED' ? 'globe' : 'lock'" :size="12" />
            {{ lap.visibility === 'PUBLISHED' ? 'Published' : 'Private' }}
          </span>
          <time class="muted when" :datetime="lap.createdAt">{{ formatDateTime(lap.createdAt) }}</time>
        </button>
      </li>
    </ul>

    <div v-if="list.error.value" class="error">
      <p>{{ list.error.value }}</p>
      <button type="button" class="btn btn-secondary" @click="list.retry()">Try again</button>
    </div>
    <ListSpinner v-else-if="list.loadedOnce.value && list.loading.value" />
    <div :ref="(el) => (list.sentinel.value = el as HTMLElement | null)" class="sentinel" />
  </div>
</template>

<style scoped src="./profileStyles.css"></style>
<style scoped>
.toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: var(--space-2);
}
.when {
  width: 150px;
  text-align: right;
}
@media (max-width: 640px) {
  .when,
  .counts {
    display: none;
  }
}
</style>
