<script setup lang="ts">
/**
 * Layout of the app screens with the sidebar (8.1). On desktop the sidebar can be hidden and the choice is
 * remembered (SB-07); on small screens it becomes a drawer (COM-01). It also keeps the profile and lap modals in
 * the URL (COM-06) and the real-time notification stream open while someone is signed in (12장).
 */
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppSidebar from './AppSidebar.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { SIDEBAR_KEY } from './sidebarContext'
import { useAppModals } from '@/composables/useAppModals'
import { useModalRouteSync } from '@/composables/useModalRouteSync'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

const STORAGE_KEY = 'laplap:sidebar-open'
const WIDTH_KEY = 'laplap:sidebar-width'
/**
 * FIX-M0005-03: the sidebar can be resized by dragging its edge, between 248 px and 440 px, and never so wide
 * that the work area gets narrower than 600 px. Double-click the edge for the default width (272 px).
 */
const DEFAULT_WIDTH = 272
const MIN_WIDTH = 248
const MAX_WIDTH = 440
const MIN_MAIN = 600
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

// --- width (FIX-M0005-03) ---
function storedWidth(): number {
  try {
    const value = Number(localStorage.getItem(WIDTH_KEY))
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_WIDTH
  } catch {
    return DEFAULT_WIDTH
  }
}
const viewportWidth = ref(typeof window === 'undefined' ? 1440 : window.innerWidth)
const preferredWidth = ref(storedWidth())
const maxWidth = computed(() => Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, viewportWidth.value - MIN_MAIN)))
const sidebarWidth = computed(() => Math.round(Math.min(maxWidth.value, Math.max(MIN_WIDTH, preferredWidth.value))))
const resizing = ref(false)
let resizeStartX = 0
let resizeStartWidth = 0

function onViewportResize() {
  viewportWidth.value = window.innerWidth
}
onMounted(() => window.addEventListener('resize', onViewportResize))
onBeforeUnmount(() => window.removeEventListener('resize', onViewportResize))

function saveWidth() {
  try {
    localStorage.setItem(WIDTH_KEY, String(sidebarWidth.value))
  } catch {
    // ignore
  }
}
function onResizeDown(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  resizing.value = true
  resizeStartX = event.clientX
  resizeStartWidth = sidebarWidth.value
}
function onResizeMove(event: PointerEvent) {
  if (!resizing.value) return
  preferredWidth.value = Math.min(maxWidth.value, Math.max(MIN_WIDTH, resizeStartWidth + event.clientX - resizeStartX))
}
function onResizeUp() {
  if (!resizing.value) return
  resizing.value = false
  saveWidth()
}
function onResizeKey(event: KeyboardEvent) {
  const step = event.shiftKey ? 48 : 16
  if (event.key === 'ArrowLeft') preferredWidth.value = Math.max(MIN_WIDTH, sidebarWidth.value - step)
  else if (event.key === 'ArrowRight') preferredWidth.value = Math.min(maxWidth.value, sidebarWidth.value + step)
  else if (event.key === 'Home') preferredWidth.value = MIN_WIDTH
  else if (event.key === 'End') preferredWidth.value = maxWidth.value
  else return
  event.preventDefault()
  saveWidth()
}
function resetWidth() {
  preferredWidth.value = DEFAULT_WIDTH
  saveWidth()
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
  <div
    class="app-layout"
    :class="{ mobile, collapsed: !mobile && !desktopOpen, resizing }"
    :style="mobile ? undefined : { '--sidebar-width': `${sidebarWidth}px` }"
    @keydown="onDrawerKeydown"
  >
    <Transition name="drawer-backdrop">
      <div v-if="mobile && drawerOpen" class="drawer-backdrop" @click="drawerOpen = false" />
    </Transition>
    <div class="sidebar-slot" :class="{ open: mobile ? drawerOpen : desktopOpen }">
      <AppSidebar :mobile="mobile" @close="closeSidebar" @navigate="drawerOpen = false" />
      <div
        v-if="!mobile && desktopOpen"
        class="resize-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        title="Drag to resize · double-click to reset"
        tabindex="0"
        :aria-valuenow="sidebarWidth"
        :aria-valuemin="MIN_WIDTH"
        :aria-valuemax="maxWidth"
        @pointerdown="onResizeDown"
        @pointermove="onResizeMove"
        @pointerup="onResizeUp"
        @pointercancel="onResizeUp"
        @dblclick="resetWidth"
        @keydown="onResizeKey"
      />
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
  position: relative;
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
.resizing .sidebar-slot {
  transition: none;
}
.resizing,
.resizing * {
  cursor: col-resize !important;
  user-select: none;
}
.resize-handle {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  width: 8px;
  cursor: col-resize;
  touch-action: none;
}
.resize-handle::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 2px;
  background: transparent;
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.resize-handle:hover::after,
.resize-handle:focus-visible::after,
.resizing .resize-handle::after {
  background: var(--color-primary);
}
.resize-handle:focus-visible {
  box-shadow: none;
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
