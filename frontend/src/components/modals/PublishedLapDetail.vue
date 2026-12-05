<script setup lang="ts">
/**
 * C0002 lap detail (published lap), split from C0001 by FIX-C0001-01.
 * - Badge, `by` avatar + username, publish time, "Based on …" for downloaded copies (C0002-07).
 * - My published lap: Download is shown but disabled, Edit opens the editor (C0002-02).
 * - Someone else's: optimistic like (C0002-04) and download with its three states (C0002-05).
 * - Items next to the comments on desktop, two tabs on mobile (C0002-01, C0002-06).
 */
import { computed, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import ReadOnlyItemList from '@/components/lap/ReadOnlyItemList.vue'
import CommentSection from '@/components/comments/CommentSection.vue'
import { communityApi, type LapDetail } from '@/api/community'
import { useDialog } from '@/composables/useDialog'
import { downloadButton, toggledLike } from '@/lib/community'
import { useLapsStore } from '@/stores/laps'
import { ApiError } from '@/utils/api'
import { formatDateTime } from '@/utils/time'

const props = defineProps<{ lap: LapDetail }>()
const emit = defineEmits<{
  change: []
  missing: []
  reload: []
  'go-to-lap': [id: number]
  'open-source': []
  profile: [username: string]
}>()

const dialog = useDialog()
const laps = useLapsStore()

const liking = ref(false)
const downloading = ref(false)
const tab = ref<'items' | 'comments'>('items')

const download = computed(() =>
  props.lap.download ? downloadButton(props.lap.download.state, downloading.value) : null,
)
const itemCount = computed(() => props.lap.items.length)

async function toggleLike() {
  const current = props.lap
  if (current.mine || liking.value) return
  const before = { liked: current.liked, likeCount: current.likeCount }
  Object.assign(current, toggledLike(before))
  emit('change')
  liking.value = true
  try {
    const res = before.liked
      ? await communityApi.unlike(current.id)
      : await communityApi.like(current.id)
    Object.assign(current, res)
  } catch (e) {
    Object.assign(current, before)
    if (e instanceof ApiError && e.status === 404) return emit('missing')
    dialog.toast(e instanceof Error ? e.message : 'Could not update your like.', {
      variant: 'error',
    })
  } finally {
    liking.value = false
    emit('change')
  }
}

async function downloadLap() {
  const current = props.lap
  if (!current.download || download.value?.disabled) return
  downloading.value = true
  try {
    const res = await communityApi.download(current.id)
    current.download = { state: res.downloadState, copyLapId: res.copiedLapId }
    current.downloadCount = res.downloadCount
    emit('change')
    // The copy is a new lap of mine created today: the sidebar shows it (SB-04).
    void laps.refresh()
    dialog.toast('Saved to your laps', {
      variant: 'success',
      duration: 6000,
      action: { label: 'Open', onClick: () => emit('go-to-lap', res.copiedLapId) },
    })
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return emit('missing')
    if (e instanceof ApiError && e.code === 'ALREADY_DOWNLOADED') {
      emit('reload')
      dialog.toast(e.message, { variant: 'info' })
      return
    }
    dialog.toast(e instanceof Error ? e.message : 'Could not download this lap.', {
      variant: 'error',
    })
  } finally {
    downloading.value = false
  }
}

function onCommentCount(delta: number) {
  // eslint-disable-next-line vue/no-mutating-props -- the lap object is owned by LapDetailModal and shared on purpose
  props.lap.commentCount = Math.max(0, props.lap.commentCount + delta)
  emit('change')
}

function openAuthor() {
  if (!props.lap.mine) emit('profile', props.lap.author.username)
}
</script>

<template>
  <div class="published-detail">
    <header class="head">
      <div class="byline">
        <span class="badge published">
          <AppIcon name="globe" :size="12" />
          Published
        </span>
        <span class="by">by</span>
        <component
          :is="lap.mine ? 'span' : 'button'"
          :type="lap.mine ? undefined : 'button'"
          class="author"
          :class="{ link: !lap.mine }"
          @click="openAuthor"
        >
          <UserAvatar
            :username="lap.author.username"
            :image-url="lap.author.profileImageUrl"
            :size="24"
          />
          <span class="author-name">{{ lap.author.username }}</span>
        </component>
        <time v-if="lap.publishedAt" class="when" :datetime="lap.publishedAt">
          · {{ formatDateTime(lap.publishedAt) }}
        </time>
      </div>

      <p v-if="lap.source" class="source">
        <AppIcon name="copy" :size="14" />
        <template v-if="lap.source.available">
          Based on
          <button type="button" class="link strong" @click="emit('open-source')">
            "{{ lap.source.title }}"
          </button>
          by
          <button type="button" class="link" @click="emit('profile', lap.source.username ?? '')">
            @{{ lap.source.username }}
          </button>
        </template>
        <template v-else>Based on a lap that's no longer available</template>
      </p>

      <div class="toolbar">
        <div class="stats" aria-label="Reactions">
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
              type="button"
              class="btn btn-secondary"
              disabled
              title="You can't download your own lap"
            >
              <AppIcon name="download" :size="16" /> Download
            </button>
            <button type="button" class="btn btn-primary" @click="emit('go-to-lap', lap.id)">
              <AppIcon name="edit" :size="16" /> Edit
            </button>
          </template>
          <template v-else-if="download">
            <button
              v-if="lap.download?.state === 'DOWNLOADED' && lap.download.copyLapId"
              type="button"
              class="btn btn-ghost"
              @click="emit('go-to-lap', lap.download.copyLapId)"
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
              <AppIcon
                :name="lap.download?.state === 'DOWNLOADED' ? 'check' : 'download'"
                :size="16"
              />
              {{ download.label }}
            </button>
          </template>
        </div>
      </div>
    </header>

    <div class="tabs" role="tablist" aria-label="Lap detail">
      <button type="button" role="tab" :aria-selected="tab === 'items'" @click="tab = 'items'">
        Items <span class="count">{{ itemCount }}</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'comments'"
        @click="tab = 'comments'"
      >
        Comments <span class="count">{{ lap.commentCount }}</span>
      </button>
    </div>

    <div class="panes split" :class="`show-${tab}`">
      <section class="pane items-pane" aria-label="Items">
        <h3 class="pane-title">Items · {{ itemCount }}</h3>
        <ReadOnlyItemList :items="lap.items" />
      </section>
      <section class="pane comments-pane" aria-label="Comments">
        <h3 class="pane-title">Comments · {{ lap.commentCount }}</h3>
        <CommentSection
          :lap-id="lap.id"
          @count-change="onCommentCount"
          @lap-missing="emit('missing')"
          @profile="(u: string) => emit('profile', u)"
        />
      </section>
    </div>
  </div>
</template>

<style scoped src="./lapDetailStyles.css"></style>
<style scoped>
.published-detail {
  display: grid;
  gap: var(--space-4);
}
.head {
  display: grid;
  gap: var(--space-3);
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
