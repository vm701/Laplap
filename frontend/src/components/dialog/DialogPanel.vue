<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { DialogRequest } from '@/stores/dialog'
import { useOverlayStore } from '@/stores/overlay'
import { trapTabKey } from '@/utils/focus'

const props = defineProps<{ dialog: DialogRequest }>()
const emit = defineEmits<{
  (e: 'settle', value: unknown): void
  (e: 'dismiss'): void
}>()

const overlay = useOverlayStore()
const panel = ref<HTMLElement | null>(null)
const visible = ref(false)
const titleId = `dialog-title-${props.dialog.id}`
const messageId = `dialog-message-${props.dialog.id}`
let layerId: number | null = null
let previouslyFocused: HTMLElement | null = null

onMounted(() => {
  previouslyFocused = document.activeElement as HTMLElement | null
  layerId = overlay.push(() => emit('dismiss'))
  visible.value = true
  nextTick(() => {
    // Focus the last (primary) action so Enter confirms.
    const buttons = panel.value?.querySelectorAll<HTMLButtonElement>('.dialog-actions button')
    buttons?.[buttons.length - 1]?.focus()
  })
})

onBeforeUnmount(() => {
  if (layerId !== null) overlay.remove(layerId)
  previouslyFocused?.focus?.()
})

function onBackdrop(event: MouseEvent) {
  if (event.target === event.currentTarget && layerId !== null && overlay.isTop(layerId))
    emit('dismiss')
}
</script>

<template>
  <Transition name="dialog" appear>
    <div v-if="visible" class="dialog-backdrop" data-testid="dialog" @mousedown.self="onBackdrop">
      <div
        ref="panel"
        class="dialog-panel"
        :role="dialog.kind === 'alert' ? 'alertdialog' : 'dialog'"
        aria-modal="true"
        :aria-labelledby="dialog.title ? titleId : undefined"
        :aria-describedby="messageId"
        @keydown="(e) => panel && trapTabKey(e, panel)"
      >
        <h2 v-if="dialog.title" :id="titleId" class="dialog-title">{{ dialog.title }}</h2>
        <p :id="messageId" class="dialog-message">{{ dialog.message }}</p>
        <div class="dialog-actions">
          <button
            v-for="(action, index) in dialog.actions"
            :key="index"
            type="button"
            class="btn"
            :class="`btn-${action.variant ?? 'secondary'}`"
            :data-testid="`dialog-action-${index}`"
            @click="emit('settle', action.value)"
          >
            {{ action.label }}
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-dialog);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  background: var(--color-backdrop);
}

.dialog-panel {
  width: 100%;
  max-width: var(--modal-width-sm);
  padding: var(--space-6);
  background: var(--color-surface-raised);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg);
}

.dialog-title {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
}

.dialog-message {
  color: var(--color-gray-600);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.dialog-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
  margin-top: var(--space-6);
}

.dialog-enter-active {
  transition: opacity var(--duration-normal) var(--ease-standard);
}
.dialog-enter-active .dialog-panel {
  transition: transform var(--duration-slow) var(--ease-emphasized);
}
.dialog-enter-from {
  opacity: 0;
}
.dialog-enter-from .dialog-panel {
  transform: scale(0.94);
}
</style>
