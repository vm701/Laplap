<script setup lang="ts">
/** Loading placeholder for lists (COM-07): shimmering rows of decreasing width. */
withDefaults(defineProps<{ count?: number; height?: number }>(), { count: 5, height: 44 })
</script>

<template>
  <div class="skeleton-rows" aria-hidden="true">
    <div
      v-for="n in count"
      :key="n"
      class="skeleton"
      :style="{ height: `${height}px`, width: `${100 - ((n * 7) % 30)}%` }"
    />
  </div>
</template>

<style scoped>
.skeleton-rows {
  display: grid;
  gap: var(--space-2);
}
.skeleton {
  border-radius: var(--radius-md);
  background: linear-gradient(90deg, var(--color-gray-100), var(--color-gray-50), var(--color-gray-100));
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
  }
}
</style>
