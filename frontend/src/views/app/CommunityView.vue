<script setup lang="ts">
/**
 * M0007 Community: published laps only (M0007-01), searched by title, publisher and published date range
 * with a Search button or Enter (M0007-02), sorted by latest / likes / comments / downloads (M0007-03),
 * 20 at a time with infinite scroll (M0007-04). A row opens C0002; its username opens C0003 (M0007-06).
 */
import { computed, inject, onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import DateField from '@/components/ui/DateField.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { SIDEBAR_KEY } from '@/components/app/sidebarContext'
import { communityApi, type CommunityLap, type CommunitySort, type LapDetail } from '@/api/community'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { useAppModals } from '@/composables/useAppModals'
import { formatDateTime, localDateRangeToUtc } from '@/utils/time'

const SORTS: { value: CommunitySort; label: string }[] = [
  { value: 'LATEST', label: 'Latest' },
  { value: 'LIKES', label: 'Most liked' },
  { value: 'COMMENTS', label: 'Most commented' },
  { value: 'DOWNLOADS', label: 'Most downloaded' },
]

const sidebar = inject(SIDEBAR_KEY, null)
const sidebarHidden = computed(() => (sidebar ? !sidebar.isVisible() : false))
const { openLap, openProfile } = useAppModals()

/** What is typed in the form; it is applied only on Search (or Enter). */
const form = ref({ title: '', publisher: '', from: '', to: '' })
/** The filters of the list on screen. */
const applied = ref({ ...form.value })
const sort = ref<CommunitySort>('LATEST')

const rangeError = computed(() =>
  form.value.from && form.value.to && form.value.from > form.value.to ? 'The start date is after the end date.' : null,
)
const filtered = computed(() => Object.values(applied.value).some((v) => v.trim() !== ''))

const list = useInfiniteList<CommunityLap>((cursor, signal) =>
  communityApi.search(
    {
      title: applied.value.title.trim() || undefined,
      publisher: applied.value.publisher.trim().replace(/^@/, '') || undefined,
      ...localDateRangeToUtc(applied.value.from || null, applied.value.to || null),
      sort: sort.value,
      cursor,
      size: 20,
    },
    signal,
  ),
)

function search() {
  if (rangeError.value) return
  applied.value = { ...form.value }
  void list.refresh()
}

function setSort(value: CommunitySort) {
  if (sort.value === value) return
  sort.value = value
  void list.refresh()
}

/** FIX-M0007-01: everything back to how Community looks when you first come in. */
const pristine = computed(
  () => sort.value === 'LATEST' && !filtered.value && Object.values(form.value).every((v) => v === ''),
)
function resetAll() {
  form.value = { title: '', publisher: '', from: '', to: '' }
  sort.value = 'LATEST'
  search()
}

function clearFilters() {
  form.value = { title: '', publisher: '', from: '', to: '' }
  search()
}

/** Keeps the row's counters in step with what happens in the detail modal. */
function patchRow(detail: LapDetail) {
  const row = list.items.value.find((l) => l.id === detail.id)
  if (!row) return
  row.likeCount = detail.likeCount
  row.commentCount = detail.commentCount
  row.downloadCount = detail.downloadCount
  triggerRef(list.items)
}

function open(lap: CommunityLap) {
  openLap(lap.id, lap.title, {
    onChange: patchRow,
    // DEL-03: the modal said so and closed; refresh the list behind it.
    onMissing: () => void list.reset(),
  })
}

onMounted(() => void list.reset())
</script>

<template>
  <div class="community-screen">
    <div class="community" :class="{ 'with-toggle': sidebarHidden }">
      <header class="header">
        <h1>Community</h1>
        <p class="tagline">Find laps others have shared. Like them, talk about them, or download a copy.</p>
      </header>

      <form class="filters" role="search" @submit.prevent="search">
        <label class="field grow">
          <span>Title</span>
          <span class="with-icon">
            <AppIcon name="search" :size="16" />
            <input v-model="form.title" class="input" type="search" placeholder="Search by title" maxlength="100" />
          </span>
        </label>
        <label class="field">
          <span>Publisher</span>
          <input
            v-model="form.publisher"
            class="input"
            type="search"
            placeholder="username"
            maxlength="20"
            autocapitalize="off"
            spellcheck="false"
          />
        </label>
        <label class="field">
          <span>Published from</span>
          <DateField v-model="form.from" :max="form.to || undefined" />
        </label>
        <label class="field">
          <span>to</span>
          <DateField v-model="form.to" :min="form.from || undefined" />
        </label>
        <button type="submit" class="btn btn-primary search-btn" :disabled="!!rangeError">
          <AppIcon name="search" :size="16" /> Search
        </button>
        <button type="button" class="btn btn-ghost reset-btn" :disabled="pristine" @click="resetAll">
          <AppIcon name="refresh" :size="16" /> Reset
        </button>
        <p v-if="rangeError" class="field-error full">{{ rangeError }}</p>
      </form>

      <div class="sort-row">
        <div class="segmented" role="radiogroup" aria-label="Sort by">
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

      <div class="results" :class="{ stale: list.refreshing.value }" aria-live="polite" :aria-busy="list.loading.value">
        <SkeletonRows v-if="!list.loadedOnce.value && list.loading.value" :count="6" :height="72" />

        <div v-else-if="list.loadedOnce.value && list.items.value.length === 0 && !list.error.value" class="empty">
          <AppIcon name="users" :size="32" />
          <template v-if="filtered">
            <p>No published laps match your search.</p>
            <button type="button" class="btn btn-secondary" @click="clearFilters">Clear filters</button>
          </template>
          <p v-else>No laps have been published yet. Publish one of yours from the editor to be the first.</p>
        </div>

        <TransitionGroup tag="ul" name="row" class="rows">
          <li v-for="lap in list.items.value" :key="lap.id" class="row">
            <button type="button" class="row-main" :aria-label="`Open ${lap.title}`" @click="open(lap)" />
            <div class="row-body">
              <span class="title">{{ lap.title }}</span>
              <span class="meta">
                <span class="byline">
                  <span>by</span>
                  <button
                    type="button"
                    class="author"
                    :title="`Open @${lap.author.username}'s profile`"
                    @click.stop="openProfile(lap.author.username)"
                  >
                    <UserAvatar :username="lap.author.username" :image-url="lap.author.profileImageUrl" :size="20" />
                    {{ lap.author.username }}
                  </button>
                </span>
                <time :datetime="lap.publishedAt">{{ formatDateTime(lap.publishedAt) }}</time>
              </span>
            </div>
            <span class="counts">
              <span title="Comments"><AppIcon name="comment" :size="15" />{{ lap.commentCount }}</span>
              <span title="Likes"><AppIcon name="heart" :size="15" />{{ lap.likeCount }}</span>
              <span title="Downloads"><AppIcon name="download" :size="15" />{{ lap.downloadCount }}</span>
            </span>
          </li>
        </TransitionGroup>

        <div v-if="list.error.value" class="error">
          <p>{{ list.error.value }}</p>
          <button type="button" class="btn btn-secondary" @click="list.retry()">Try again</button>
        </div>
        <ListSpinner v-else-if="list.loadedOnce.value && list.loading.value && !list.refreshing.value" />
        <div :ref="(el) => (list.sentinel.value = el as HTMLElement | null)" class="sentinel" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.community-screen {
  height: 100%;
  overflow-y: auto;
}
.community {
  display: grid;
  gap: var(--space-5);
  max-width: 920px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-6) var(--space-16);
}
.community.with-toggle {
  padding-left: calc(var(--space-6) + 40px);
}
h1 {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.02em;
  line-height: var(--line-height-tight);
}
.tagline {
  margin-top: var(--space-1);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  box-shadow: var(--shadow-xs);
}
.field {
  display: grid;
  gap: 4px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}
.field.grow {
  flex: 1 1 220px;
}
.field .input,
.field :deep(.input) {
  height: 38px;
}
.field .date-field {
  width: 150px;
}
.field input[type='search']:not(.with-icon input) {
  width: 160px;
}
.with-icon {
  position: relative;
  display: flex;
  align-items: center;
}
.with-icon :deep(svg) {
  position: absolute;
  left: 12px;
  color: var(--color-text-muted);
}
.with-icon .input {
  padding-left: 36px;
}
.search-btn {
  height: 38px;
}
.full {
  flex-basis: 100%;
}
.sort-row {
  display: flex;
  justify-content: flex-end;
}
.segmented {
  display: inline-flex;
  flex-wrap: wrap;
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
  gap: var(--space-3);
}
.rows {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  transition:
    border-color var(--duration-fast) var(--ease-standard),
    box-shadow var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}
.row:hover {
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-sm);
  transform: translateY(-1px);
}
/* The whole row opens C0002; the username sits above it and opens C0003 (M0007-06). */
.row-main {
  position: absolute;
  inset: 0;
  border: none;
  border-radius: inherit;
  background: transparent;
  cursor: pointer;
}
.row-main:focus-visible {
  outline: 2px solid var(--color-focus-ring);
  outline-offset: 2px;
}
.row-body {
  display: grid;
  flex: 1;
  gap: 4px;
  min-width: 0;
  pointer-events: none;
}
.title {
  overflow: hidden;
  font-weight: var(--font-weight-semibold);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.byline {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.author {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 2px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  pointer-events: auto;
}
.author:hover {
  background: var(--color-surface-sunken);
}
.counts {
  display: flex;
  gap: var(--space-4);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.counts span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 36px;
}
.row-enter-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-standard);
}
.row-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.empty,
.error {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-12, 3rem) var(--space-4);
  text-align: center;
  color: var(--color-text-muted);
}
.error p {
  color: var(--color-danger);
}
/* COM-03: a new search or sort keeps the old rows (faded) until the new ones are there. */
.results {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.results.stale {
  opacity: 0.45;
  pointer-events: none;
}
.reset-btn {
  height: 38px;
  gap: var(--space-1);
}
.sentinel {
  height: 1px;
}
@media (max-width: 640px) {
  .community {
    padding: var(--space-6) var(--space-4) var(--space-12, 3rem);
  }
  .community.with-toggle {
    padding-top: calc(var(--space-6) + 40px);
    padding-left: var(--space-4);
  }
  .field,
  .field .date-field,
  .field input[type='search']:not(.with-icon input) {
    width: 100%;
    flex: 1 1 100%;
  }
  .search-btn {
    width: 100%;
  }
  .sort-row {
    justify-content: stretch;
  }
  .row {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
  }
}
</style>
