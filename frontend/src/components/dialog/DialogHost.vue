<script setup lang="ts">
/** Renders dialogs and toasts requested through useDialog(). Mount once in App.vue. */
import { useDialogStore } from '@/stores/dialog'
import DialogPanel from './DialogPanel.vue'

const store = useDialogStore()
</script>

<template>
  <Teleport to="body">
    <DialogPanel
      v-for="dialog in store.dialogs"
      :key="dialog.id"
      :dialog="dialog"
      @settle="(value) => store.settle(dialog.id, value)"
      @dismiss="store.dismiss(dialog.id)"
    />

    <div class="toast-region" role="status" aria-live="polite">
      <TransitionGroup name="toast">
        <div
          v-for="toast in store.toasts"
          :key="toast.id"
          class="toast"
          :class="`toast-${toast.variant}`"
          data-testid="toast"
        >
          <span class="toast-dot" aria-hidden="true" />
          <span class="toast-message">{{ toast.message }}</span>
          <button
            v-if="toast.action"
            type="button"
            class="toast-action"
            @click="
              () => {
                toast.action?.onClick()
                store.removeToast(toast.id)
              }
            "
          >
            {{ toast.action.label }}
          </button>
          <button
            type="button"
            class="toast-close"
            aria-label="Dismiss"
            @click="store.removeToast(toast.id)"
          >
            ×
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-region {
  position: fixed;
  bottom: var(--space-6);
  left: 50%;
  z-index: var(--z-toast);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  transform: translateX(-50%);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 260px;
  max-width: min(480px, calc(100vw - 2 * var(--space-4)));
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  background: var(--color-gray-900);
  color: var(--color-text-inverse);
  box-shadow: var(--shadow-lg);
  font-size: var(--font-size-sm);
  pointer-events: auto;
}

.toast-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-info);
}
.toast-success .toast-dot {
  background: var(--color-success);
}
.toast-error .toast-dot {
  background: var(--color-danger);
}

.toast-message {
  flex: 1;
}

.toast-action {
  border: none;
  background: none;
  color: var(--color-brand-300);
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}

.toast-close {
  border: none;
  background: none;
  color: var(--color-gray-400);
  font-size: var(--font-size-lg);
  line-height: 1;
  cursor: pointer;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-slow) var(--ease-emphasized);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(16px) scale(0.96);
}
.toast-move {
  transition: transform var(--duration-normal) var(--ease-standard);
}
</style>
