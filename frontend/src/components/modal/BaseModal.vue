<script setup lang="ts">
/**
 * In-app modal (COM-06): closes with ESC (top only), backdrop click and the X button,
 * traps focus, animates in and out, and can be stacked on top of other modals.
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useOverlayStore } from '@/stores/overlay'
import { getFocusable, trapTabKey } from '@/utils/focus'

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    size?: 'sm' | 'md' | 'lg'
    closeOnBackdrop?: boolean
    showClose?: boolean
    /** FIX2-17: covered by at least two modals — kept, but not rendered. */
    buried?: boolean
    /** FIX2-17: only the bottom modal blurs the page; the ones above only darken. */
    blur?: boolean
  }>(),
  { title: undefined, size: 'md', closeOnBackdrop: true, showClose: true, buried: false, blur: true },
)

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'close'): void
  (e: 'after-leave'): void
}>()

const overlay = useOverlayStore()
const panel = ref<HTMLElement | null>(null)
const titleId = `modal-title-${Math.random().toString(36).slice(2, 9)}`
let layerId: number | null = null
let previouslyFocused: HTMLElement | null = null

function requestClose() {
  emit('update:open', false)
  emit('close')
}

function onBackdropClick(event: MouseEvent) {
  if (props.closeOnBackdrop && event.target === event.currentTarget && isTop()) requestClose()
}

function isTop() {
  return layerId !== null && overlay.isTop(layerId)
}

function onKeydown(event: KeyboardEvent) {
  if (panel.value && isTop()) trapTabKey(event, panel.value)
}

function register() {
  if (layerId !== null) return
  previouslyFocused = document.activeElement as HTMLElement | null
  layerId = overlay.push(requestClose)
  nextTick(() => {
    if (!panel.value) return
    const autofocus = panel.value.querySelector<HTMLElement>('[autofocus]')
    const target = autofocus ?? getFocusable(panel.value)[0] ?? panel.value
    target.focus()
  })
}

function unregister() {
  if (layerId === null) return
  // FIX2-17: a covered modal closed by the stack limit must not pull focus out of the one on top.
  const wasTop = overlay.isTop(layerId)
  overlay.remove(layerId)
  layerId = null
  if (wasTop) previouslyFocused?.focus?.()
  previouslyFocused = null
}

watch(
  () => props.open,
  (open) => (open ? register() : unregister()),
  { immediate: true },
)

onBeforeUnmount(unregister)
</script>

<template>
  <Teleport to="body">
    <Transition name="modal" appear @after-leave="emit('after-leave')">
      <div
        v-if="open"
        class="modal-backdrop"
        :class="{ buried, 'no-blur': !blur }"
        data-testid="modal-backdrop"
        @mousedown.self="onBackdropClick"
      >
        <div
          ref="panel"
          class="modal-panel"
          :class="`modal-${size}`"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="title ? titleId : undefined"
          tabindex="-1"
          @keydown="onKeydown"
        >
          <header v-if="title || showClose" class="modal-header">
            <h2 v-if="title" :id="titleId" class="modal-title">{{ title }}</h2>
            <slot name="header" />
            <button
              v-if="showClose"
              type="button"
              class="icon-btn modal-close"
              aria-label="Close"
              data-testid="modal-close"
              @click="requestClose"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
            </button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-backdrop);
  backdrop-filter: blur(2px);
}
.modal-backdrop.no-blur {
  backdrop-filter: none;
}
/* FIX2-17: deep in the stack — not drawn at all (and its lists stop loading, nothing intersects). */
.modal-backdrop.buried {
  visibility: hidden;
  content-visibility: hidden;
}

.modal-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: min(88vh, 900px);
  background: var(--color-surface-raised);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg);
  outline: none;
  overflow: hidden;
}

.modal-sm {
  max-width: var(--modal-width-sm);
}
.modal-md {
  max-width: var(--modal-width-md);
}
.modal-lg {
  max-width: var(--modal-width-lg);
}
/* Content popups (lap, profiles, lists, history) keep one fixed size from the moment they open: loading, a tab
   change or more rows never grow or shrink the panel; the body scrolls instead. Small ones (the image cropper)
   fit their fixed content. */
.modal-md,
.modal-lg {
  height: var(--modal-height);
}

.modal-header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-5) var(--space-6) var(--space-3);
}

.modal-title {
  flex: 1;
  /* FIX2-14: a long title (e.g. a lap's) wraps inside the header — at most two lines, then "…" — and never
     pushes the close button out. */
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-tight);
}

.modal-close {
  margin-left: auto;
}

.modal-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: var(--space-2) var(--space-6) var(--space-6);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
  padding: var(--space-4) var(--space-6);
  border-top: 1px solid var(--color-border);
}

/* Enter / leave animation */
.modal-enter-active,
.modal-leave-active {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.modal-enter-active .modal-panel {
  transition:
    transform var(--duration-slow) var(--ease-emphasized),
    opacity var(--duration-normal) var(--ease-standard);
}
.modal-leave-active .modal-panel {
  transition:
    transform var(--duration-normal) var(--ease-exit),
    opacity var(--duration-normal) var(--ease-exit);
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from .modal-panel,
.modal-leave-to .modal-panel {
  opacity: 0;
  transform: translateY(12px) scale(0.97);
}

@media (max-width: 640px) {
  .modal-backdrop {
    align-items: flex-end;
    padding: 0;
  }
  .modal-panel {
    max-width: none;
    max-height: 92vh;
    border-radius: var(--radius-xl) var(--radius-xl) 0 0;
  }
  .modal-md,
  .modal-lg {
    height: 88vh;
  }
  .modal-enter-from .modal-panel,
  .modal-leave-to .modal-panel {
    transform: translateY(40px);
  }
}
</style>
