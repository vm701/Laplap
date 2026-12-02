<script setup lang="ts">
/** Small stroke icons used across the app (24×24 grid, currentColor). */
import { computed, type PropType } from 'vue'
import { ICON_PATHS, type IconName } from './icons'

const props = defineProps({
  name: { type: String as PropType<IconName>, required: true },
  size: { type: Number, default: 18 },
})

const path = computed(() => ICON_PATHS[props.name])
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="app-icon"
  >
    <path :d="path" />
  </svg>
</template>

<style scoped>
.app-icon {
  flex: none;
}
</style>
