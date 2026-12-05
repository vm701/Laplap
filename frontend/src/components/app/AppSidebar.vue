<script setup lang="ts">
/**
 * Sidebar of the app screens (8.1): profile and sign-out (SB-01, SB-08), New lap and Community (SB-03),
 * my laps of the last 7 local days grouped by date (SB-04) with a delete menu (SB-05), and View all (SB-06).
 * FIX2-05: the avatar and username open a small menu right there — My profile (T0001) and Sign out; the badge
 * next to them counts unread notifications and opens T0004 (SB-02).
 * FIX-M0005-01: the logo is not a link here. FIX-M0005-02: the username is never cut off (it wraps instead).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@/components/ui/AppIcon.vue'
import UserAvatar from '@/components/ui/UserAvatar.vue'
import AllLapsModal from '@/components/modals/AllLapsModal.vue'
import type { LapSummary } from '@/api/laps'
import { useAppModals } from '@/composables/useAppModals'
import { useDialog } from '@/composables/useDialog'
import { clearBackup } from '@/composables/useLapBackup'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'
import { useLapsStore } from '@/stores/laps'
import { useModalStore } from '@/stores/modals'
import { useNotificationsStore } from '@/stores/notifications'
import { badgeText } from '@/lib/notifications'
import { ApiError } from '@/utils/api'

/** `close` hides the sidebar; `navigate` only closes the mobile drawer (the desktop sidebar stays). */
const emit = defineEmits<{ (e: 'close'): void; (e: 'navigate'): void }>()
defineProps<{ mobile: boolean }>()

const auth = useAuthStore()
const laps = useLapsStore()
const editor = useEditorStore()
const modals = useModalStore()
const notifications = useNotificationsStore()
const { openMe } = useAppModals()
const dialog = useDialog()
const route = useRoute()
const router = useRouter()

const menuFor = ref<number | null>(null)
/** FIX2-05: the menu under the avatar and username. */
const profileMenu = ref(false)
const deleting = ref<number | null>(null)

const badge = computed(() => badgeText(notifications.unread))
/** Pops briefly when the count goes up (SB-02). */
const bump = ref(false)
watch(
  () => notifications.unread,
  (now, before) => {
    if (now <= before) return
    bump.value = false
    requestAnimationFrame(() => (bump.value = true))
  },
)

function openProfile(tab: 'laps' | 'notifications') {
  profileMenu.value = false
  emit('navigate')
  openMe(tab)
}

const currentLapId = computed(() => (route.name === 'lap-edit' ? Number(route.params.lapId) : null))

function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement
  if (!target.closest('[data-menu]')) menuFor.value = null
  if (!target.closest('[data-profile-menu]')) profileMenu.value = false
}

function onProfileMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && profileMenu.value) {
    event.stopPropagation()
    profileMenu.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  if (!laps.loaded) void laps.refresh()
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointerDown))

function openAll() {
  emit('navigate')
  modals.open(AllLapsModal, {}, { title: 'All laps', size: 'lg' })
}

async function signOut() {
  profileMenu.value = false
  if (!(await editor.confirmLeave())) return
  editor.skipLeaveGuard = true
  // FIX2-02: the stores of this account are emptied by `installAccountReset` as soon as the user is gone.
  await auth.signOut()
  await router.replace('/signin')
}

/** SB-05: confirm, soft-delete, and leave the editor if this lap is open. */
async function remove(lap: LapSummary) {
  menuFor.value = null
  const ok = await dialog.confirm(`"${lap.title}" and its play history will be deleted.`, {
    title: 'Delete this lap?',
    confirmText: 'Delete',
    danger: true,
  })
  if (!ok) return
  deleting.value = lap.id
  try {
    await laps.remove(lap.id)
    dialog.toast('Lap deleted.', { variant: 'success' })
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      laps.forget(lap.id)
    } else {
      dialog.toast(e instanceof Error ? e.message : 'Could not delete the lap.', { variant: 'error' })
      return
    }
  } finally {
    deleting.value = null
  }
  if (auth.user) clearBackup(auth.user.id, lap.id)
  if (editor.lapId === lap.id) {
    editor.skipLeaveGuard = true
    await router.replace('/app/laps/new')
  }
}
</script>

<template>
  <aside class="sidebar" aria-label="Sidebar">
    <div class="top">
      <span class="brand">Laplap</span>
      <button
        type="button"
        class="icon-btn"
        :aria-label="mobile ? 'Close menu' : 'Hide sidebar'"
        :title="mobile ? 'Close menu' : 'Hide sidebar'"
        @click="emit('close')"
      >
        <AppIcon :name="mobile ? 'close' : 'sidebar'" />
      </button>
    </div>

    <div v-if="auth.user" class="profile">
      <div class="profile-menu" data-profile-menu @keydown="onProfileMenuKeydown">
        <button
          type="button"
          class="profile-btn"
          title="Account"
          aria-haspopup="menu"
          :aria-expanded="profileMenu"
          @click="profileMenu = !profileMenu"
        >
          <UserAvatar :username="auth.user.username" :image-url="auth.user.profileImageUrl" :size="32" />
          <span class="username">{{ auth.user.username }}</span>
        </button>
        <Transition name="menu">
          <div v-if="profileMenu" class="menu account-menu" role="menu">
            <button type="button" role="menuitem" class="menu-item" @click="openProfile('laps')">
              <AppIcon name="user" :size="16" /> My profile
            </button>
            <button type="button" role="menuitem" class="menu-item" @click="signOut">
              <AppIcon name="logout" :size="16" /> Sign out
            </button>
          </div>
        </Transition>
      </div>
      <button
        type="button"
        class="icon-btn bell"
        :aria-label="badge ? `Notifications, ${notifications.unread} unread` : 'Notifications'"
        title="Notifications"
        @click="openProfile('notifications')"
      >
        <AppIcon name="bell" :size="18" />
        <span v-if="badge" class="unread" :class="{ bump }" aria-hidden="true" @animationend="bump = false">
          {{ badge }}
        </span>
      </button>
    </div>

    <nav class="nav">
      <RouterLink to="/app/laps/new" class="nav-item new-lap">
        <AppIcon name="plus" /> New lap
      </RouterLink>
      <RouterLink to="/app/community" class="nav-item">
        <AppIcon name="users" /> Community
      </RouterLink>
    </nav>

    <div class="recent">
      <p class="section-title">Last 7 days</p>
      <template v-if="laps.loading && !laps.loaded">
        <div v-for="n in 5" :key="n" class="skeleton" :style="{ width: `${88 - n * 9}%` }" />
      </template>
      <div v-else-if="laps.error && laps.recent.length === 0" class="state">
        <p>Could not load your laps.</p>
        <button type="button" class="btn btn-ghost" @click="laps.refresh()">Try again</button>
      </div>
      <p v-else-if="laps.recent.length === 0" class="state">No laps in the last 7 days.</p>
      <TransitionGroup v-else tag="div" name="lap-row" class="groups">
        <section v-for="group in laps.groups" :key="group.key" class="group">
          <h3 class="group-title">{{ group.label }}</h3>
          <TransitionGroup tag="ul" name="lap-row">
            <li
              v-for="lap in group.items"
              :key="lap.id"
              class="lap-row"
              :class="{ active: currentLapId === lap.id, busy: deleting === lap.id, open: menuFor === lap.id }"
            >
              <RouterLink :to="`/app/laps/${lap.id}`" class="lap-link" :title="lap.title" @click="emit('navigate')">
                <AppIcon v-if="lap.visibility === 'PUBLISHED'" name="globe" :size="13" class="published" />
                <span class="lap-title">{{ lap.title }}</span>
              </RouterLink>
              <div class="lap-menu" data-menu>
                <button
                  type="button"
                  class="icon-btn more"
                  :aria-label="`More actions for ${lap.title}`"
                  aria-haspopup="menu"
                  :aria-expanded="menuFor === lap.id"
                  @click="menuFor = menuFor === lap.id ? null : lap.id"
                >
                  <AppIcon name="more" :size="16" />
                </button>
                <Transition name="menu">
                  <div v-if="menuFor === lap.id" class="menu" role="menu">
                    <button type="button" role="menuitem" class="menu-item danger" @click="remove(lap)">
                      <AppIcon name="trash" :size="16" /> Delete
                    </button>
                  </div>
                </Transition>
              </div>
            </li>
          </TransitionGroup>
        </section>
      </TransitionGroup>
    </div>

    <button type="button" class="view-all" @click="openAll">
      <AppIcon name="list" /> View all
    </button>
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  width: var(--sidebar-width);
  height: 100%;
  padding: var(--space-3);
  border-right: 1px solid var(--color-border);
  background: var(--color-surface);
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-1) var(--space-2) var(--space-3);
}
.brand {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.02em;
  color: var(--color-text);
  cursor: default;
  user-select: none;
}
.profile {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
}
.profile-menu {
  position: relative;
  flex: 1;
  min-width: 0;
}
.account-menu {
  top: calc(100% + 4px);
  left: 0;
  right: 0;
}
.bell {
  position: relative;
}
.unread {
  position: absolute;
  top: 0;
  right: -2px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border: 2px solid var(--color-surface);
  border-radius: var(--radius-full);
  background: var(--color-danger);
  color: #fff;
  font-size: 10px;
  font-weight: var(--font-weight-semibold);
  line-height: 14px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.unread.bump {
  animation: bump 320ms var(--ease-standard);
}
@keyframes bump {
  40% {
    transform: scale(1.3);
  }
}
@media (prefers-reduced-motion: reduce) {
  .unread.bump {
    animation: none;
  }
}
.profile-btn {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  padding: var(--space-2);
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.profile-btn:hover {
  background: var(--color-surface-sunken);
}
.username {
  flex: 1;
  min-width: 0;
  font-weight: var(--font-weight-semibold);
  line-height: 1.3;
  /* FIX-M0005-02: never "…" — a very wide name breaks onto a second line instead. */
  overflow-wrap: anywhere;
}
.menu {
  position: absolute;
  z-index: 10;
  min-width: 160px;
  padding: var(--space-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-md);
}
.menu-item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-sm);
  text-align: left;
  cursor: pointer;
}
.menu-item:hover,
.menu-item:focus-visible {
  background: var(--color-surface-sunken);
}
.menu-item.danger {
  color: var(--color-danger);
}
.menu-item.danger:hover {
  background: var(--color-danger-soft);
}
.nav {
  display: grid;
  gap: 2px;
  margin: var(--space-3) 0;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.nav-item:hover {
  background: var(--color-surface-sunken);
}
.nav-item.router-link-exact-active {
  background: var(--color-primary-soft);
  color: var(--color-primary);
}
.recent {
  flex: 1;
  min-height: 0;
  margin: 0 calc(-1 * var(--space-3));
  padding: 0 var(--space-3);
  overflow-y: auto;
}
.section-title,
.group-title {
  padding: var(--space-2) var(--space-3) var(--space-1);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-muted);
}
.section-title {
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.group ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.lap-row {
  position: relative;
  display: flex;
  align-items: center;
  border-radius: var(--radius-md);
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.lap-row:hover,
.lap-row.open {
  background: var(--color-surface-sunken);
}
.lap-row.active {
  background: var(--color-primary-soft);
}
.lap-row.active .lap-link {
  color: var(--color-primary);
  font-weight: var(--font-weight-semibold);
}
.lap-row.busy {
  opacity: 0.5;
  pointer-events: none;
}
.lap-link {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  padding: 7px var(--space-3);
  color: var(--color-text);
  font-size: var(--font-size-sm);
}
.lap-title {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.published {
  color: var(--color-success);
}
.lap-menu {
  position: relative;
}
.more {
  width: 28px;
  height: 28px;
  margin-right: 4px;
  opacity: 0;
  transition: opacity var(--duration-fast) var(--ease-standard);
}
.lap-row:hover .more,
.lap-row.open .more,
.more:focus-visible {
  opacity: 1;
}
@media (hover: none) {
  .more {
    opacity: 1;
  }
}
.lap-menu .menu {
  top: calc(100% + 2px);
  right: 0;
}
.skeleton {
  height: 14px;
  margin: 10px var(--space-3);
  border-radius: var(--radius-sm);
  background: linear-gradient(90deg, var(--color-gray-100), var(--color-gray-50), var(--color-gray-100));
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
.state {
  padding: var(--space-2) var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.view-all {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding: var(--space-3);
  border: none;
  border-top: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}
.view-all:hover {
  color: var(--color-primary);
}
.menu-enter-active,
.menu-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
.lap-row-enter-active,
.lap-row-leave-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-standard);
}
.lap-row-enter-from,
.lap-row-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}
.lap-row-move {
  transition: transform var(--duration-normal) var(--ease-standard);
}
</style>
