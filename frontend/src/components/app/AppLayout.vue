<script setup lang="ts">
/**
 * Layout of the app screens with the sidebar (8.1). On desktop the sidebar can be hidden and the choice is
 * remembered (SB-07); on small screens it becomes a drawer (COM-01). It also keeps the profile and lap modals in
 * the URL (COM-06) and the real-time notification stream open while someone is signed in (12장).
 */
import { onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from './AppSidebar.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { SIDEBAR_KEY } from './sidebarContext'
import { useAppModals } from '@/composables/useAppModals'
import { useModalRouteSync } from '@/composables/useModalRouteSync'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

const STORAGE_KEY = 'laplap:sidebar-open'
const MOBILE_QUERY = '(max-width: 900px)'

function storedOpen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

const route = useRoute()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const { openRoute } = useAppModals()
useModalRouteSync(openRoute)

watch(
  () => auth.user?.id ?? null,
  (id) => {
    if (id === null) notifications.reset()
    else notifications.connect()
  },
  { immediate: true },
)
onBeforeUnmount(() => notifications.disconnect())
const mobile = ref(false)
const desktopOpen = ref(storedOpen())
const drawerOpen = ref(false)
let media: MediaQueryList | null = null

function onMediaChange() {
  mobile.value = media?.matches ?? false
  drawerOpen.value = false
}

onMounted(() => {
  media = window.matchMedia?.(MOBILE_QUERY) ?? null
  onMediaChange()
  media?.addEventListener('change', onMediaChange)
})
onBeforeUnmount(() => media?.removeEventListener('change', onMediaChange))

watch(desktopOpen, (open) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(open))
  } catch {
    // ignore
  }
})
watch(() => route.path, () => (drawerOpen.value = false))

function openSidebar() {
  if (mobile.value) drawerOpen.value = true
  else desktopOpen.value = true
}

function closeSidebar() {
  if (mobile.value) drawerOpen.value = false
  else desktopOpen.value = false
}

const sidebarVisible = () => (mobile.value ? drawerOpen.value : desktopOpen.value)

provide(SIDEBAR_KEY, { open: openSidebar, isVisible: sidebarVisible })

function onDrawerKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && drawerOpen.value) {
    event.stopPropagation()
    drawerOpen.value = false
  }
}
</script>

<template>
  <div class="app-layout" :class="{ mobile, collapsed: !mobile && !desktopOpen }" @keydown="onDrawerKeydown">
    <Transition name="drawer-backdrop">
      <div v-if="mobile && drawerOpen" class="drawer-backdrop" @click="drawerOpen = false" />
    </Transition>
    <div class="sidebar-slot" :class="{ open: mobile ? drawerOpen : desktopOpen }">
      <AppSidebar :mobile="mobile" @close="closeSidebar" @navigate="drawerOpen = false" />
    </div>
    <main class="main">
      <button
        v-if="!sidebarVisible()"
        type="button"
        class="icon-btn sidebar-toggle"
        :aria-label="mobile ? 'Open menu' : 'Show sidebar'"
        :title="mobile ? 'Open menu' : 'Show sidebar'"
        @click="openSidebar"
      >
        <AppIcon :name="mobile ? 'menu' : 'sidebar'" />
      </button>
      <RouterView v-slot="{ Component, route: child }">
        <Transition name="page" mode="out-in">
          <!-- Keyed by path, not fullPath: opening a modal changes only ?m= and must not remount the screen. -->
          <component :is="Component" :key="child.path" />
        </Transition>
      </RouterView>
    </main>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}
.sidebar-slot {
  flex: none;
  width: var(--sidebar-width);
  height: 100%;
  overflow: hidden;
  transition:
    width var(--duration-slow) var(--ease-standard),
    transform var(--duration-slow) var(--ease-standard);
}
.collapsed .sidebar-slot {
  width: 0;
}
.main {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}
.sidebar-toggle {
  position: absolute;
  top: var(--space-4);
  left: var(--space-4);
  z-index: 5;
  width: 36px;
  height: 36px;
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

/* COM-01: drawer on small screens */
.mobile .sidebar-slot {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: var(--z-sidebar);
  width: min(var(--sidebar-width), 86vw);
  transform: translateX(-100%);
  box-shadow: var(--shadow-lg);
}
.mobile .sidebar-slot.open {
  transform: none;
}
.mobile .sidebar-slot :deep(.sidebar) {
  width: 100%;
}
.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-sidebar) - 1);
  background: var(--color-backdrop);
}
.drawer-backdrop-enter-active,
.drawer-backdrop-leave-active {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.drawer-backdrop-enter-from,
.drawer-backdrop-leave-to {
  opacity: 0;
}
</style>
