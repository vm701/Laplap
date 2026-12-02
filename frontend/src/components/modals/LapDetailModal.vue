<script setup lang="ts">
/**
 * Lap detail: C0001 for my private laps, C0002 for published ones.
 * - Badge, `by` avatar + username, "Based on …" for downloaded copies (C0002-07), items (C0001-02).
 * - My lap: Edit opens the editor (C0001-03, C0002-02); like and download are not offered.
 * - Someone else's published lap: optimistic like (C0002-04) and download with its three states (C0002-05).
 * - Published laps show comments next to the items on desktop and in a tab on mobile (C0002-01, C0002-06).
 * - A lap deleted or hidden meanwhile: tell the user, close, let the list behind refresh (DEL-03).
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import ReadOnlyItemList from '@/components/lap/ReadOnlyItemList.vue'
import CommentSection from '@/components/comments/CommentSection.vue'
import { communityApi, type LapDetail } from '@/api/community'
import { useCurrentModal } from '@/components/modal/modalContext'
import { useDialog } from '@/composables/useDialog'
import { useAppModals } from '@/composables/useAppModals'
import { downloadButton, toggledLike } from '@/lib/community'
import { useLapsStore } from '@/stores/laps'
import { useModalStore } from '@/stores/modals'
import { ApiError } from '@/utils/api'
import { formatDateTime } from '@/utils/time'

const MISSING_MESSAGE = "This lap doesn't exist or has been deleted."

const props = defineProps<{
  lapId: number
  onChange?: (detail: LapDetail) => void
  onMissing?: () => void
}>()

const router = useRouter()
const modal = useCurrentModal()
const modals = useModalStore()
const dialog = useDialog()
const laps = useLapsStore()
const { openLap, openProfile } = useAppModals()

const lap = ref<LapDetail | null>(null)
const failedToLoad = ref<string | null>(null)
const liking = ref(false)
const downloading = ref(false)
const tab = ref<'items' | 'comments'>('items')
let missingHandled = false

const published = computed(() => lap.value?.visibility === 'PUBLISHED')
const download = computed(() =>
  lap.value?.download ? downloadButton(lap.value.download.state, downloading.value) : null,
)
const itemCount = computed(() => lap.value?.items.length ?? 0)

async function load() {
  failedToLoad.value = null
  try {
    lap.value = await communityApi.detail(props.lapId)
    // Opened from a link (COM-06) the title is not known beforehand.
    modal.setTitle(lap.value.title)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return missing()
    failedToLoad.value = e instanceof Error ? e.message : 'Could not load this lap.'
  }
}

/** DEL-03: same message as everywhere, then close and let the list behind refresh. */
async function missing() {
  if (missingHandled) return
  missingHandled = true
  modal.close()
  await dialog.alert(MISSING_MESSAGE)
  props.onMissing?.()
}

function changed() {
  if (lap.value) props.onChange?.(lap.value)
}

async function toggleLike() {
  const current = lap.value
  if (!current || current.mine || liking.value) return
  const before = { liked: current.liked, likeCount: current.likeCount }
  Object.assign(current, toggledLike(before))
  changed()
  liking.value = true
  try {
    const res = before.liked ? await communityApi.unlike(current.id) : await communityApi.like(current.id)
    Object.assign(current, res)
  } catch (e) {
    Object.assign(current, before)
    if (e instanceof ApiError && e.status === 404) return missing()
    dialog.toast(e instanceof Error ? e.message : 'Could not update your like.', { variant: 'error' })
  } finally {
    liking.value = false
    changed()
  }
}

async function downloadLap() {
  const current = lap.value
  if (!current?.download || download.value?.disabled) return
  downloading.value = true
  try {
    const res = await communityApi.download(current.id)
    current.download = { state: res.downloadState, copyLapId: res.copiedLapId }
    current.downloadCount = res.downloadCount
    changed()
    // The copy is a new lap of mine created today: the sidebar shows it (SB-04).
    void laps.refresh()
    dialog.toast('Saved to your laps', {
      variant: 'success',
      duration: 6000,
      action: { label: 'Open', onClick: () => goToLap(res.copiedLapId) },
    })
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return missing()
    if (e instanceof ApiError && e.code === 'ALREADY_DOWNLOADED') {
      void load()
      dialog.toast(e.message, { variant: 'info' })
      return
    }
    dialog.toast(e instanceof Error ? e.message : 'Could not download this lap.', { variant: 'error' })
  } finally {
    downloading.value = false
  }
}

function goToLap(id: number) {
  void modals.closeAllAndGo(() => router.push(`/app/laps/${id}`))
}

function onCommentCount(delta: number) {
  if (!lap.value) return
  lap.value.commentCount = Math.max(0, lap.value.commentCount + delta)
  changed()
}

function openSource() {
  const source = lap.value?.source
  if (source?.available && source.lapId !== null) openLap(source.lapId, source.title ?? 'Lap')
}

function openAuthor() {
  if (lap.value && !lap.value.mine) openProfile(lap.value.author.username)
}

onMounted(load)
</script>

<template>
  <div class="detail">
    <div v-if="!lap && !failedToLoad" class="loading">
      <SkeletonRows :count="1" :height="28" />
      <SkeletonRows :count="5" :height="52" />
    </div>

    <div v-else-if="failedToLoad" class="error">
      <p>{{ failedToLoad }}</p>
      <button type="button" class="btn btn-secondary" @click="load">Try again</button>
    </div>

    <template v-else-if="lap">
      <header class="head">
        <div class="byline">
          <span class="badge" :class="published ? 'published' : 'private'">
            <AppIcon :name="published ? 'globe' : 'lock'" :size="12" />
            {{ published ? 'Published' : 'Private' }}
          </span>
          <span class="by">by</span>
          <component
            :is="lap.mine ? 'span' : 'button'"
            :type="lap.mine ? undefined : 'button'"
            class="author"
            :class="{ link: !lap.mine }"
            @click="openAuthor"
          >
            <UserAvatar :username="lap.author.username" :image-url="lap.author.profileImageUrl" :size="24" />
            {{ lap.author.username }}
          </component>
          <time v-if="lap.publishedAt && published" class="when" :datetime="lap.publishedAt">
            · {{ formatDateTime(lap.publishedAt) }}
          </time>
        </div>

        <p v-if="lap.source" class="source">
          <AppIcon name="copy" :size="14" />
          <template v-if="lap.source.available">
            Based on
            <button type="button" class="link strong" @click="openSource">"{{ lap.source.title }}"</button>
            by
            <button type="button" class="link" @click="openProfile(lap.source.username ?? '')">
              @{{ lap.source.username }}
            </button>
          </template>
          <template v-else>Based on a lap that's no longer available</template>
        </p>

        <div class="toolbar">
          <div v-if="published" class="stats" aria-label="Reactions">
            <button
              type="button"
              class="stat like"
              :class="{ on: lap.liked }"
              :disabled="lap.mine"
              :aria-pressed="lap.mine ? undefined : lap.liked"
              :title="lap.mine ? 'You can\'t like your own lap' : lap.liked ? 'Unlike' : 'Like'"
              @click="toggleLike"
            >
              <AppIcon name="heart" :size="16" />
              <span>{{ lap.likeCount }}</span>
              <span class="sr-only">likes</span>
            </button>
            <span class="stat" title="Comments">
              <AppIcon name="comment" :size="16" />
              <span>{{ lap.commentCount }}</span>
              <span class="sr-only">comments</span>
            </span>
            <span class="stat" title="Downloads">
              <AppIcon name="download" :size="16" />
              <span>{{ lap.downloadCount }}</span>
              <span class="sr-only">downloads</span>
            </span>
          </div>
          <div class="actions">
            <template v-if="lap.mine">
              <!-- C0002-02: shown but disabled on my own published lap (the server refuses it too) -->
              <button
                v-if="published"
                type="button"
                class="btn btn-secondary"
                disabled
                title="You can't download your own lap"
              >
                <AppIcon name="download" :size="16" /> Download
              </button>
              <button type="button" class="btn btn-primary" @click="goToLap(lap.id)">
                <AppIcon name="edit" :size="16" /> Edit
              </button>
            </template>
            <template v-else-if="download">
              <button
                v-if="lap.download?.state === 'DOWNLOADED' && lap.download.copyLapId"
                type="button"
                class="btn btn-ghost"
                @click="goToLap(lap.download.copyLapId)"
              >
                Open my copy
              </button>
              <button
                type="button"
                class="btn"
                :class="lap.download?.state === 'DOWNLOAD_AGAIN' ? 'btn-primary' : 'btn-secondary'"
                :disabled="download.disabled"
                :title="download.hint"
                @click="downloadLap"
              >
                <AppIcon :name="lap.download?.state === 'DOWNLOADED' ? 'check' : 'download'" :size="16" />
                {{ download.label }}
              </button>
            </template>
          </div>
        </div>
      </header>

      <div v-if="published" class="tabs" role="tablist" aria-label="Lap detail">
        <button type="button" role="tab" :aria-selected="tab === 'items'" @click="tab = 'items'">
          Items <span class="count">{{ itemCount }}</span>
        </button>
        <button type="button" role="tab" :aria-selected="tab === 'comments'" @click="tab = 'comments'">
          Comments <span class="count">{{ lap.commentCount }}</span>
        </button>
      </div>

      <div class="panes" :class="{ split: published, [`show-${tab}`]: published }">
        <section class="pane items-pane" aria-label="Items">
          <h3 v-if="published" class="pane-title">Items · {{ itemCount }}</h3>
          <ReadOnlyItemList :items="lap.items" />
        </section>
        <section v-if="published" class="pane comments-pane" aria-label="Comments">
          <h3 class="pane-title">Comments · {{ lap.commentCount }}</h3>
          <CommentSection
            :lap-id="lap.id"
            @count-change="onCommentCount"
            @lap-missing="missing"
            @profile="openProfile"
          />
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--space-4);
  min-height: 40vh;
}
.loading {
  display: grid;
  gap: var(--space-4);
}
.head {
  display: grid;
  gap: var(--space-3);
}
.byline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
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
.author {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 2px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-weight: var(--font-weight-semibold);
}
.author.link {
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.author.link:hover {
  background: var(--color-surface-sunken);
}
.source {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.link {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-primary);
  font: inherit;
  cursor: pointer;
}
.link:hover {
  text-decoration: underline;
}
.link.strong {
  font-weight: var(--font-weight-semibold);
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}
.stats {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.stat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
}
.stat.like {
  cursor: pointer;
  transition:
    color var(--duration-fast) var(--ease-standard),
    border-color var(--duration-fast) var(--ease-standard),
    background-color var(--duration-fast) var(--ease-standard);
}
.stat.like:hover:not(:disabled) {
  border-color: var(--color-danger);
  color: var(--color-danger);
}
.stat.like:disabled {
  cursor: default;
}
.stat.like.on {
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
  color: var(--color-danger);
}
.stat.like.on :deep(svg) {
  fill: currentColor;
  animation: pop var(--duration-slow) var(--ease-emphasized);
}
@keyframes pop {
  50% {
    transform: scale(1.3);
  }
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-left: auto;
}
.tabs {
  display: none;
}
.panes {
  display: grid;
  gap: var(--space-6);
}
.panes.split {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
}
.pane {
  display: grid;
  gap: var(--space-3);
  align-content: start;
  min-width: 0;
}
.pane-title {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--color-text-muted);
}
.error {
  display: grid;
  justify-items: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-4);
  text-align: center;
  color: var(--color-danger);
}
/* C0002-01: on mobile the items and the comments are two tabs. */
@media (max-width: 760px) {
  .tabs {
    display: flex;
    gap: var(--space-1);
    padding: 3px;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }
  .tabs button {
    flex: 1;
    height: 34px;
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-muted);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    cursor: pointer;
  }
  .tabs button[aria-selected='true'] {
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-xs);
  }
  .tabs .count {
    margin-left: 4px;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .panes.split {
    grid-template-columns: minmax(0, 1fr);
  }
  .panes.show-items .comments-pane,
  .panes.show-comments .items-pane {
    display: none;
  }
  .pane-title {
    display: none;
  }
}
</style>
