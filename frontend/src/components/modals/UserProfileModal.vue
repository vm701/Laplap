<script setup lang="ts">
/**
 * C0003 someone's profile: image, username, Following / Followers (C0003-01), Follow / Unfollow with the numbers
 * updated at once (C0003-02), and their published laps by local date, newest first, with infinite scroll; a lap
 * opens C0002 (C0003-03). My own username never gets here: it opens T0001 (C0003-04).
 */
import { computed, onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { useCurrentModal } from '@/components/modal/modalContext'
import type { CommunityLap, LapDetail } from '@/api/community'
import { usersApi, type Profile } from '@/api/users'
import { useAppModals } from '@/composables/useAppModals'
import { useDialog } from '@/composables/useDialog'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { groupByLocalDate } from '@/stores/laps'
import { ApiError } from '@/utils/api'
import { formatDate, formatDateTime, formatTime } from '@/utils/time'

const MISSING_MESSAGE = "This user doesn't exist."

const props = defineProps<{ username: string }>()

const modal = useCurrentModal()
const dialog = useDialog()
const { openLap } = useAppModals()
const profile = ref<Profile | null>(null)
const failedToLoad = ref<string | null>(null)
const following = ref(false)

const list = useInfiniteList<CommunityLap>((cursor, signal) => usersApi.laps(props.username, cursor, signal))
const groups = computed(() =>
  groupByLocalDate(
    list.items.value.map((lap) => ({ ...lap, createdAt: lap.publishedAt })),
    (at) => formatDate(at),
  ),
)

async function load() {
  failedToLoad.value = null
  try {
    profile.value = await usersApi.profile(props.username)
    modal.setTitle(`@${profile.value.username}`)
    void list.reset()
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      modal.close()
      await dialog.alert(MISSING_MESSAGE)
      return
    }
    failedToLoad.value = e instanceof Error ? e.message : 'Could not load this profile.'
  }
}

async function toggleFollow() {
  const p = profile.value
  if (!p || following.value) return
  const before = { following: p.following, followerCount: p.followerCount }
  // Optimistic: the button and the number change at once (C0003-02).
  p.following = !before.following
  p.followerCount = Math.max(0, before.followerCount + (p.following ? 1 : -1))
  following.value = true
  try {
    const state = before.following ? await usersApi.unfollow(p.username) : await usersApi.follow(p.username)
    Object.assign(p, state)
  } catch (e) {
    Object.assign(p, before)
    if (e instanceof ApiError && e.status === 404) {
      modal.close()
      await dialog.alert(MISSING_MESSAGE)
      return
    }
    dialog.toast(e instanceof Error ? e.message : 'Could not update the follow.', { variant: 'error' })
  } finally {
    following.value = false
  }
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

function open(lap: CommunityLap) {
  openLap(lap.id, lap.title, { onChange: patch, onMissing: () => void list.reset() })
}

onMounted(load)
</script>

<template>
  <div class="user-profile">
    <SkeletonRows v-if="!profile && !failedToLoad" :count="1" :height="72" />
    <div v-else-if="failedToLoad" class="error">
      <p>{{ failedToLoad }}</p>
      <button type="button" class="btn btn-secondary" @click="load">Try again</button>
    </div>

    <template v-else-if="profile">
      <header class="head">
        <UserAvatar :username="profile.username" :image-url="profile.profileImageUrl" :size="72" />
        <div class="who">
          <h2 class="name">{{ profile.username }}</h2>
          <p class="numbers">
            <span>Following <strong>{{ profile.followingCount }}</strong></span>
            <span aria-hidden="true">|</span>
            <span>Followers <strong>{{ profile.followerCount }}</strong></span>
          </p>
        </div>
        <button
          type="button"
          class="btn follow"
          :class="profile.following ? 'btn-secondary' : 'btn-primary'"
          :disabled="following"
          @click="toggleFollow"
        >
          <AppIcon :name="profile.following ? 'user-minus' : 'user-plus'" :size="16" />
          {{ profile.following ? 'Unfollow' : 'Follow' }}
        </button>
      </header>

      <h3 class="section">Published laps</h3>
      <SkeletonRows v-if="!list.loadedOnce.value && list.loading.value" :count="4" :height="44" />
      <div v-else-if="list.loadedOnce.value && list.items.value.length === 0" class="empty">
        <AppIcon name="globe" :size="28" />
        <p>No published laps yet.</p>
      </div>
      <section v-for="group in groups" :key="group.key">
        <h4 class="group-title">{{ group.label }}</h4>
        <ul class="list">
          <li v-for="lap in group.items" :key="lap.id">
            <button type="button" class="row row-btn" @click="open(lap)">
              <span class="row-title">{{ lap.title }}</span>
              <span class="counts" aria-label="Reactions">
                <span title="Likes"><AppIcon name="heart" :size="14" />{{ lap.likeCount }}</span>
                <span title="Comments"><AppIcon name="comment" :size="14" />{{ lap.commentCount }}</span>
                <span title="Downloads"><AppIcon name="download" :size="14" />{{ lap.downloadCount }}</span>
              </span>
              <time class="muted" :datetime="lap.publishedAt" :title="formatDateTime(lap.publishedAt)">
                {{ formatTime(lap.publishedAt) }}
              </time>
            </button>
          </li>
        </ul>
      </section>

      <div v-if="list.error.value" class="error">
        <p>{{ list.error.value }}</p>
        <button type="button" class="btn btn-secondary" @click="list.retry()">Try again</button>
      </div>
      <ListSpinner v-else-if="list.loadedOnce.value && list.loading.value" />
      <div :ref="(el) => (list.sentinel.value = el as HTMLElement | null)" class="sentinel" />
    </template>
  </div>
</template>

<style scoped src="../profile/profileStyles.css"></style>
<style scoped>
.user-profile {
  display: grid;
  /* Never wider than the modal: long names, numbers and titles wrap or ellipsize (COM-01). */
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
  min-height: 40vh;
  align-content: start;
}
.head {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}
.who {
  flex: 1;
  min-width: 0;
}
.name {
  margin: 0;
  font-size: var(--font-size-xl);
  overflow-wrap: anywhere;
}
.numbers {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-2);
  margin: var(--space-1) 0 0;
  color: var(--color-text-muted);
}
.numbers span {
  white-space: nowrap;
}
.numbers strong {
  color: var(--color-text);
}
.follow {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.section {
  margin: var(--space-2) 0 0;
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
  font-size: var(--font-size-md, 1rem);
}
@media (max-width: 480px) {
  .counts {
    display: none;
  }
}
</style>
