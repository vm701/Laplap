<script setup lang="ts">
/** COM-07: what a list or screen shows while it first loads — one spinning ring, centered (no skeleton rows). */
withDefaults(defineProps<{ label?: string; size?: number; compact?: boolean }>(), {
  label: 'Loading',
  size: 28,
  compact: false,
})
</script>

<template>
  <div class="loading-spinner" :class="{ compact }" role="status" :aria-label="label">
    <span class="ring" aria-hidden="true" :style="{ width: `${size}px`, height: `${size}px` }" />
  </div>
</template>

<style scoped>
.loading-spinner {
  display: grid;
  place-items: center;
  padding: var(--space-10) 0;
}
.loading-spinner.compact {
  padding: var(--space-4) 0;
}
.ring {
  border: 3px solid color-mix(in srgb, var(--color-primary) 18%, transparent);
  border-top-color: var(--color-primary);
  border-radius: var(--radius-full);
  animation: spin 0.75s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ring {
    animation-duration: 2s;
  }
}
</style>
