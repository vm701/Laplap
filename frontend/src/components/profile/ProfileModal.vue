<script setup lang="ts">
/**
 * My profile: header (T-01, T-02) and the tabs My laps (T0001), Following (T0002), Followers (T0003) and
 * Notifications (T0004). The tab is part of the URL (COM-06); switching does not add history entries.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import FollowList from '@/components/profile/FollowList.vue'
import ImageCropper from '@/components/profile/ImageCropper.vue'
import MyLapsTab from '@/components/profile/MyLapsTab.vue'
import NotificationsTab from '@/components/profile/NotificationsTab.vue'
import { useCurrentModal } from '@/components/modal/modalContext'
import { usersApi, type Profile } from '@/api/users'
import { useDialog } from '@/composables/useDialog'
import { PROFILE_TABS, type ProfileTab } from '@/lib/modalRoute'
import { badgeText } from '@/lib/notifications'
import { useAuthStore } from '@/stores/auth'
import { useModalStore } from '@/stores/modals'
import { useNotificationsStore } from '@/stores/notifications'

const LABELS: Record<ProfileTab, string> = {
  laps: 'My laps',
  following: 'Following',
  followers: 'Followers',
  notifications: 'Notifications',
}

const props = defineProps<{ initialTab?: ProfileTab }>()

const modal = useCurrentModal()
const modals = useModalStore()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const dialog = useDialog()
const profile = ref<Profile | null>(null)
/** Which way the tab content slides (T-03). */
const direction = ref<'left' | 'right'>('left')

const tab = computed<ProfileTab>(() => {
  const value = modal.route.value?.value ?? props.initialTab
  return (PROFILE_TABS as readonly string[]).includes(value ?? '') ? (value as ProfileTab) : 'laps'
})

/** FIX-T0001-01: an underline that slides to the chosen tab. */
const tabsEl = ref<HTMLElement | null>(null)
const indicator = ref({ left: 0, width: 0, ready: false })
function placeIndicator() {
  const el = tabsEl.value?.querySelector<HTMLElement>(`[data-tab="${tab.value}"]`)
  if (!el) return
  indicator.value = { left: el.offsetLeft, width: el.offsetWidth, ready: true }
}
watch(tab, () => void nextTick(placeIndicator))
onMounted(() => {
  void nextTick(placeIndicator)
  window.addEventListener('resize', placeIndicator)
})
onBeforeUnmount(() => window.removeEventListener('resize', placeIndicator))

function select(next: ProfileTab) {
  if (next === tab.value) return
  direction.value = PROFILE_TABS.indexOf(next) > PROFILE_TABS.indexOf(tab.value) ? 'left' : 'right'
  modal.setRoute({ kind: 'me', value: next })
}

function onTabKey(event: KeyboardEvent) {
  const i = PROFILE_TABS.indexOf(tab.value)
  const next = event.key === 'ArrowRight' ? i + 1 : event.key === 'ArrowLeft' ? i - 1 : -1
  if (next < 0 || next >= PROFILE_TABS.length) return
  event.preventDefault()
  select(PROFILE_TABS[next]!)
  ;(event.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${PROFILE_TABS[next]}"]`)?.focus()
}

async function loadProfile() {
  const me = auth.user
  if (!me) return
  try {
    profile.value = await usersApi.profile(me.username)
  } catch {
    // The counts stay hidden; the tabs still work.
  }
}

function editImage() {
  void modals.open(
    ImageCropper,
    {
      onSave: async (image: Blob) => {
        const { user } = await usersApi.setProfileImage(image)
        auth.setUser(user)
        if (profile.value) profile.value.profileImageUrl = user.profileImageUrl
        dialog.toast('Profile image updated', { variant: 'success' })
      },
    },
    { title: 'Profile image', size: 'sm', closeOnBackdrop: false },
  )
}

onMounted(loadProfile)
</script>

<template>
  <div class="profile">
    <header class="head">
      <div class="avatar-wrap">
        <UserAvatar
          :username="auth.user?.username ?? '?'"
          :image-url="profile?.profileImageUrl ?? auth.user?.profileImageUrl"
          :size="72"
        />
        <button type="button" class="edit-image" aria-label="Change profile image" title="Change profile image" @click="editImage">
          <AppIcon name="camera" :size="16" />
        </button>
      </div>
      <div class="who">
        <h2 class="name">{{ auth.user?.username }}</h2>
        <p class="numbers">
          <button type="button" class="number" @click="select('following')">
            Following <strong>{{ profile?.followingCount ?? '–' }}</strong>
          </button>
          <span aria-hidden="true">|</span>
          <button type="button" class="number" @click="select('followers')">
            Followers <strong>{{ profile?.followerCount ?? '–' }}</strong>
          </button>
        </p>
      </div>
    </header>

    <div ref="tabsEl" class="tabs" role="tablist" aria-label="Profile" @keydown="onTabKey">
      <span
        class="indicator"
        :class="{ ready: indicator.ready }"
        :style="{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }"
        aria-hidden="true"
      />
      <button
        v-for="name in PROFILE_TABS"
        :key="name"
        type="button"
        role="tab"
        :data-tab="name"
        :aria-selected="tab === name"
        :tabindex="tab === name ? 0 : -1"
        @click="select(name)"
      >
        {{ LABELS[name] }}
        <span v-if="name === 'notifications' && notifications.unread > 0 && tab !== name" class="count">
          {{ badgeText(notifications.unread) }}
        </span>
      </button>
    </div>

    <div class="panel" role="tabpanel" :aria-label="LABELS[tab]">
      <!-- FIX-T0001-01 / FIX2-15: the new tab slides in; the old one disappears at once, so none of its text shows. -->
      <Transition :name="`slide-${direction}`">
        <MyLapsTab v-if="tab === 'laps'" key="laps" />
        <FollowList v-else-if="tab === 'following'" key="following" kind="following" @changed="loadProfile" />
        <FollowList v-else-if="tab === 'followers'" key="followers" kind="followers" @changed="loadProfile" />
        <NotificationsTab v-else key="notifications" />
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.profile {
  display: grid;
  gap: var(--space-4);
  min-height: 60vh;
  align-content: start;
}
.head {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}
.avatar-wrap {
  position: relative;
}
.edit-image {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 2px solid var(--color-surface-raised);
  border-radius: 50%;
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-xs);
  cursor: pointer;
}
.edit-image:hover {
  color: var(--color-primary);
}
.name {
  margin: 0;
  font-size: var(--font-size-xl);
}
.numbers {
  display: flex;
  gap: var(--space-2);
  margin: var(--space-1) 0 0;
  color: var(--color-text-muted);
}
.number {
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.number strong {
  color: var(--color-text);
}
.number:hover {
  color: var(--color-primary);
}
.tabs {
  position: relative;
  display: flex;
  gap: var(--space-1);
  overflow-x: auto;
  border-bottom: 1px solid var(--color-border);
}
.tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: var(--space-2) var(--space-3);
  border: none;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--color-text-muted);
  font: inherit;
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
  cursor: pointer;
}
.tabs button[aria-selected='true'] {
  color: var(--color-text);
}
.indicator {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 2px;
  border-radius: 1px;
  background: var(--color-primary);
  opacity: 0;
}
.indicator.ready {
  opacity: 1;
  transition:
    transform var(--duration-normal) var(--ease-emphasized),
    width var(--duration-normal) var(--ease-emphasized);
}
.count {
  min-width: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background: var(--color-danger);
  color: #fff;
  font-size: 11px;
  line-height: 18px;
  text-align: center;
}
.panel {
  position: relative;
  display: grid;
  min-height: 320px;
  overflow: hidden;
}
/* Both tabs share one grid cell, so the leaving one stays in place while the new one comes in. */
.panel > * {
  grid-area: 1 / 1;
  min-width: 0;
}
.slide-left-enter-active,
.slide-right-enter-active {
  transition:
    transform var(--duration-normal) var(--ease-emphasized),
    opacity var(--duration-normal) var(--ease-standard);
}
/* FIX2-15: the old tab is gone at once (no text of it left behind, however fast the tabs change); only the new
   one slides in. */
.slide-left-leave-active,
.slide-right-leave-active {
  visibility: hidden;
  opacity: 0;
  transition: none;
  pointer-events: none;
}
.slide-left-enter-from,
.slide-right-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
.slide-left-leave-to,
.slide-right-enter-from {
  opacity: 0;
  transform: translateX(-24px);
}
@media (prefers-reduced-motion: reduce) {
  .slide-left-enter-active,
  .slide-left-leave-active,
  .slide-right-enter-active,
  .slide-right-leave-active {
    transition: none;
  }
}
</style>
