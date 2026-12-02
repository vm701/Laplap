<script setup lang="ts">
/** Profile image, or the first letter of the username when there is none (SB-01). */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{ username: string; imageUrl?: string | null; size?: number }>(),
  { imageUrl: null, size: 32 },
)

const initial = computed(() => [...props.username][0]?.toUpperCase() ?? '?')
/** A stable hue per username so avatars are easy to tell apart. */
const hue = computed(() => [...props.username].reduce((h, ch) => (h * 31 + ch.codePointAt(0)!) % 360, 7))
</script>

<template>
  <span
    class="avatar"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.45}px`, '--hue': hue }"
  >
    <img v-if="imageUrl" :src="imageUrl" alt="" />
    <span v-else aria-hidden="true">{{ initial }}</span>
  </span>
</template>

<style scoped>
.avatar {
  display: inline-grid;
  place-items: center;
  flex: none;
  overflow: hidden;
  border-radius: var(--radius-full);
  background: hsl(var(--hue) 70% 92%);
  color: hsl(var(--hue) 45% 32%);
  font-weight: var(--font-weight-bold);
  line-height: 1;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
