<script setup lang="ts">
/**
 * FIX-C0002-02: a comment textarea whose resize handle matches the design. The browser's own corner handle
 * is hidden; a small grip of three dots sits in the bottom-right corner instead and drags the height
 * (pointer, touch or pen) between `minHeight` and `maxHeight`. Every other attribute goes to the textarea.
 */
import { ref } from 'vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{ minHeight?: number; maxHeight?: number }>(), {
  minHeight: 64,
  maxHeight: 360,
})
const model = defineModel<string>({ required: true })

const el = ref<HTMLTextAreaElement | null>(null)
const height = ref<number | null>(null)
const dragging = ref(false)

function onGripDown(event: PointerEvent) {
  const area = el.value
  if (!area || event.button !== 0) return
  event.preventDefault()
  const grip = event.currentTarget as HTMLElement
  grip.setPointerCapture(event.pointerId)
  const startY = event.clientY
  const startH = area.getBoundingClientRect().height
  dragging.value = true
  const move = (e: PointerEvent) => {
    height.value = Math.round(
      Math.min(props.maxHeight, Math.max(props.minHeight, startH + e.clientY - startY)),
    )
  }
  const up = () => {
    dragging.value = false
    grip.removeEventListener('pointermove', move)
    grip.removeEventListener('pointerup', up)
    grip.removeEventListener('pointercancel', up)
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('pointerup', up)
  grip.addEventListener('pointercancel', up)
}

defineExpose({
  focus: () => el.value?.focus(),
  scrollIntoView: (opts?: ScrollIntoViewOptions) => el.value?.scrollIntoView(opts),
})
</script>

<template>
  <div class="grip-field" :class="{ dragging }">
    <textarea
      ref="el"
      v-model="model"
      class="input"
      v-bind="$attrs"
      :style="{ minHeight: `${minHeight}px`, height: height === null ? undefined : `${height}px` }"
    />
    <span class="grip" aria-hidden="true" title="Drag to resize" @pointerdown="onGripDown">
      <i /><i /><i />
    </span>
  </div>
</template>

<style scoped>
.grip-field {
  position: relative;
  display: grid;
}
.grip-field textarea {
  resize: none;
  /* FIX2-20: a little room around the text, square corners, slightly smaller type. */
  padding: 8px 10px 18px;
  border-radius: 0;
  font-size: 0.9375rem;
  line-height: 1.5;
}
.grip {
  position: absolute;
  right: 4px;
  bottom: 4px;
  display: grid;
  grid-template-columns: repeat(2, 3px);
  grid-template-rows: repeat(2, 3px);
  gap: 3px;
  padding: 4px;
  border-radius: var(--radius-sm);
  cursor: ns-resize;
  touch-action: none;
  transition: background-color var(--duration-fast) var(--ease-standard);
}
.grip i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--color-gray-400);
  transition: background-color var(--duration-fast) var(--ease-standard);
}
/* Three dots in a corner triangle: bottom-left, top-right, bottom-right. */
.grip i:nth-child(1) {
  grid-area: 2 / 1;
}
.grip i:nth-child(2) {
  grid-area: 1 / 2;
}
.grip i:nth-child(3) {
  grid-area: 2 / 2;
}
.grip:hover,
.grip-field.dragging .grip {
  background: var(--color-primary-soft);
}
.grip:hover i,
.grip-field.dragging .grip i,
.grip-field:focus-within .grip i {
  background: var(--color-primary);
}
.grip-field.dragging {
  cursor: ns-resize;
  user-select: none;
}
</style>
