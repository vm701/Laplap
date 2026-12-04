<script setup lang="ts">
/**
 * FIX-M0001-03 / FIX-M0002-01: the Laplap wordmark with a small mark on its left — a lap ring that is
 * partly run, with the play head at its end. Colors follow `currentColor` so it works on light and dark panels.
 */
withDefaults(defineProps<{ size?: number }>(), { size: 24 })
</script>

<template>
  <span class="app-logo">
    <svg class="mark" :width="size" :height="size" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" class="track" />
      <path d="M12 3a9 9 0 1 1-8.2 5.3" class="lap" />
      <circle cx="3.8" cy="8.3" r="2.1" class="head" />
      <path d="M10.4 8.8v6.4l5-3.2z" class="play" />
    </svg>
    <span class="word">Laplap</span>
  </span>
</template>

<style scoped>
.app-logo {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
}
.mark {
  flex: none;
}
.track {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  opacity: 0.22;
}
.lap {
  fill: none;
  stroke: var(--logo-accent, var(--color-primary));
  stroke-width: 2.2;
  stroke-linecap: round;
}
.head {
  fill: var(--logo-accent, var(--color-primary));
}
.play {
  fill: currentColor;
}
</style>
