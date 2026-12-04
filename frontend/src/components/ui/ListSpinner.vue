<script setup lang="ts">
/** FIX-M0007-02 / FIX-T0004-01: a light spinner under a list while the next page loads (instead of text). */
</script>

<template>
  <div class="list-spinner" role="status" aria-label="Loading more">
    <span class="ring" aria-hidden="true" />
  </div>
</template>

<style scoped>
.list-spinner {
  display: grid;
  place-items: center;
  padding: var(--space-3) 0;
}
.ring {
  width: 22px;
  height: 22px;
  border: 2.5px solid color-mix(in srgb, var(--color-primary) 18%, transparent);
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
