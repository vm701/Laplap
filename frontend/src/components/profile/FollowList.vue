<script setup lang="ts">
/**
 * T0002 Following / T0003 Followers, newest follow first. A name opens C0003.
 * Following: Unfollow (T0002-03). Followers: Follow back, or Following, which asks before unfollowing (T0003-02).
 */
import { onMounted, ref, triggerRef } from 'vue'
import ListSpinner from '@/components/ui/ListSpinner.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SkeletonRows from '@/components/ui/SkeletonRows.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import { usersApi, type FollowRow } from '@/api/users'
import { useAppModals } from '@/composables/useAppModals'
import { useDialog } from '@/composables/useDialog'
import { useInfiniteList } from '@/composables/useInfiniteList'
import { ApiError } from '@/utils/api'

const props = defineProps<{ kind: 'following' | 'followers' }>()
const emit = defineEmits<{ changed: [] }>()

const { openProfile } = useAppModals()
const dialog = useDialog()
const busy = ref(new Set<string>())
const list = useInfiniteList<FollowRow>((cursor, signal) =>
  props.kind === 'following' ? usersApi.following(cursor, signal) : usersApi.followers(cursor, signal),
)

async function setFollowing(row: FollowRow, follow: boolean) {
  const name = row.user.username
  if (busy.value.has(name)) return
  if (!follow && props.kind === 'followers') {
    const ok = await dialog.confirm(`Unfollow @${name}?`, { title: 'Unfollow', confirmText: 'Unfollow', danger: true })
    if (!ok) return
  }
  busy.value.add(name)
  const before = row.following
  row.following = follow
  triggerRef(list.items)
  try {
    const state = follow ? await usersApi.follow(name) : await usersApi.unfollow(name)
    row.following = state.following
    emit('changed')
  } catch (e) {
    row.following = before
    if (e instanceof ApiError && e.status === 404) {
      dialog.toast("This user doesn't exist anymore.", { variant: 'info' })
      void list.reset()
    } else {
      dialog.toast(e instanceof Error ? e.message : 'Could not update the follow.', { variant: 'error' })
    }
  } finally {
    busy.value.delete(name)
    triggerRef(list.items)
  }
}

onMounted(() => void list.reset())
</script>

<template>
  <div class="tab">
    <SkeletonRows v-if="!list.loadedOnce.value && list.loading.value" :count="5" :height="48" />
    <div v-else-if="list.loadedOnce.value && list.items.value.length === 0" class="empty">
      <AppIcon name="users" :size="28" />
      <p v-if="kind === 'following'">You're not following anyone yet. Find people in the Community.</p>
      <p v-else>No followers yet.</p>
    </div>
    <ul v-else class="list">
      <li v-for="row in list.items.value" :key="row.user.username" class="row">
        <button type="button" class="row-btn" @click="openProfile(row.user.username)">
          <UserAvatar :username="row.user.username" :image-url="row.user.profileImageUrl" :size="36" />
          <span class="row-title username">{{ row.user.username }}</span>
        </button>
        <template v-if="kind === 'following'">
          <button
            v-if="row.following"
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="busy.has(row.user.username)"
            @click="setFollowing(row, false)"
          >
            Unfollow
          </button>
          <button
            v-else
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="busy.has(row.user.username)"
            @click="setFollowing(row, true)"
          >
            Follow
          </button>
        </template>
        <template v-else>
          <button
            v-if="row.following"
            type="button"
            class="btn btn-secondary btn-sm"
            :disabled="busy.has(row.user.username)"
            @click="setFollowing(row, false)"
          >
            <AppIcon name="check" :size="14" /> Following
          </button>
          <button
            v-else
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="busy.has(row.user.username)"
            @click="setFollowing(row, true)"
          >
            Follow back
          </button>
        </template>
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
/* FIX2-14 with FIX-M0005-02: a username is never cut with "…"; a long one wraps inside the row. */
.row-title.username {
  white-space: normal;
  overflow-wrap: anywhere;
}
.btn-sm {
  height: 32px;
  padding: 0 var(--space-3);
  font-size: var(--font-size-sm);
}
</style>
