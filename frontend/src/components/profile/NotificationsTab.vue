<script setup lang="ts">
/**
 * T0004 Notifications, newest first. Opening the tab reads them all and clears the badge (T0004-05); the ones
 * that were unread stay highlighted until the tab is left. New ones arrive in real time on top, already read.
 * `@user` opens C0003; `@lap` opens C0002, or only says the lap is gone or private (T0004-03).
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { notificationsApi, type AppNotification } from '@/api/notifications'
import { useAppModals } from '@/composables/useAppModals'
import { useDialog } from '@/composables/useDialog'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { vFitEllipsis } from '@/lib/fitEllipsis'
import { commentLine, lapAction, messageParts } from '@/lib/notifications'
import { useNotificationsStore } from '@/stores/notifications'
import { formatDateTime } from '@/utils/time'

const store = useNotificationsStore()
const dialog = useDialog()
const { openLap, openProfile } = useAppModals()
const list = useInfiniteList<AppNotification>((cursor, signal) => notificationsApi.list(cursor, signal))
/** Arrived while the tab is open. */
const live = ref<AppNotification[]>([])
const fresh = ref(new Set<number>())

function rows(): AppNotification[] {
  const seen = new Set(live.value.map((n) => n.id))
  return [...live.value, ...list.items.value.filter((n) => !seen.has(n.id))]
}

function onLap(n: AppNotification) {
  const action = lapAction(n)
  if (!action) return
  if (action.kind === 'tell') void dialog.alert(action.message)
  else openLap(action.lapId, action.title)
}

let stop: (() => void) | null = null
/** Set when the tab closes before it finished loading: it must not mark itself open afterwards. */
let unmounted = false

onMounted(async () => {
  stop = store.onNotification((n) => {
    live.value = [n, ...live.value]
    fresh.value.add(n.id)
  })
  // The list is loaded first so it still shows what was unread, then everything is marked read.
  await list.reset()
  if (unmounted) return
  for (const n of list.items.value) if (!n.read) fresh.value.add(n.id)
  try {
    await store.openTab()
  } catch {
    // The badge comes back with the next count; the list is still usable.
  }
})

onBeforeUnmount(() => {
  unmounted = true
  stop?.()
  store.closeTab()
})
</script>

<template>
  <div class="tab">
    <LoadingSpinner v-if="!list.loadedOnce.value && list.loading.value" />
    <div v-else-if="list.loadedOnce.value && rows().length === 0" class="empty">
      <AppIcon name="bell" :size="28" />
      <p>No notifications yet.</p>
    </div>
    <ul v-else class="list">
      <li v-for="n in rows()" :key="n.id" class="row note" :class="{ fresh: fresh.has(n.id) }">
        <button type="button" class="avatar-btn" :aria-label="`Open @${n.actor.username}`" @click="openProfile(n.actor.username)">
          <UserAvatar :username="n.actor.username" :image-url="n.actor.profileImageUrl" :size="36" />
        </button>
        <div class="body">
          <p class="message">
            <template v-for="(part, i) in messageParts(n)" :key="i">
              <button v-if="part.kind === 'user'" type="button" class="link" @click="openProfile(part.username)">
                @{{ part.username }}
              </button>
              <button
                v-else-if="part.kind === 'lap'"
                v-fit-ellipsis="part.text"
                type="button"
                class="link lap-link"
                :title="part.text"
                @click="onLap(n)"
              />
              <template v-else>{{ part.text }}</template>
            </template>
          </p>
          <p v-if="commentLine(n)" class="comment" :class="{ deleted: commentLine(n)!.deleted }">
            {{ commentLine(n)!.text }}
          </p>
          <time class="muted" :datetime="n.createdAt">{{ formatDateTime(n.createdAt) }}</time>
        </div>
        <span v-if="fresh.has(n.id)" class="dot" aria-label="New" />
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
.note {
  align-items: flex-start;
}
.note.fresh {
  background: var(--color-primary-soft);
}
.avatar-btn {
  padding: 0;
  border: none;
  border-radius: var(--radius-full);
  background: none;
  cursor: pointer;
}
.body {
  display: grid;
  /* FIX2-22: the track never grows to a long title (the title ellipsizes instead). */
  grid-template-columns: minmax(0, 1fr);
  flex: 1;
  min-width: 0;
  gap: 2px;
}
.message {
  margin: 0;
  overflow-wrap: anywhere;
}
/* FIX2-22: a long lap title is cut with "…" on one line, leaving room for the final "."; `v-fit-ellipsis` cuts it
   to fit exactly, so the "." follows "…" with no gap (the CSS ellipsis stays as a fallback). */
.lap-link {
  display: inline-block;
  max-width: calc(100% - 1ch);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  vertical-align: bottom;
}
.comment {
  margin: 0;
  padding-left: var(--space-2);
  border-left: 2px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.comment.deleted {
  font-style: italic;
}
.dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin-top: 8px;
  border-radius: 50%;
  background: var(--color-primary);
}
</style>
