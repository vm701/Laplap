<script setup lang="ts">
/**
 * The running item (M0006-03): number, content and timer from top to bottom in the item's colors, the
 * progress `3 / 7`, a bar of the time used, and the controls Prev · Play/Pause · Next with ✕ Not done ·
 * ✓ Done on a row below (M0006-07/08/09, FIX-M0006-03). FIX2-11: the bar and every control sit on a panel of
 * their own (the app's surface color), so they read the same on any item color; number, content and timer stay in
 * the item's colors. The bar is moved straight on the DOM every frame (`setProgress`), so the component only
 * re-renders when the shown second changes.
 */
import { computed, ref } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import type { PlayItem, PlayView } from '@/lib/playSession'
import { formatDuration } from '@/utils/time'

const props = defineProps<{ item: PlayItem; view: PlayView }>()
const emit = defineEmits<{
  mark: [result: 'DONE' | 'FAILED']
  prev: []
  next: []
  toggle: []
}>()

const bar = ref<HTMLElement | null>(null)

const colors = computed(() => ({
  '--stage-bg': props.item.bgColor ?? 'var(--color-surface)',
  '--stage-text': props.item.textColor ?? 'var(--color-text)',
}))

const timerText = computed(() => formatDuration(props.view.displaySec))

const timerLabel = computed(() => {
  if (props.view.countUp) return `${timerText.value} elapsed, no time limit`
  return `${timerText.value} left`
})

function setProgress(progress: number | null) {
  if (bar.value) bar.value.style.transform = `scaleX(${progress ?? 0})`
}

defineExpose({ setProgress })
</script>

<template>
  <div class="stage" :style="colors">
    <!-- M0006-13: a short flash each time an item moves on by itself (no sound). -->
    <div v-if="view.autoAdvances > 0" :key="view.autoAdvances" class="flash" aria-hidden="true" />

    <Transition name="item" mode="out-in">
      <div :key="view.index" class="item">
        <p class="label">{{ item.label }}.</p>
        <p class="content" :class="{ empty: !item.content }">{{ item.content || 'Untitled item' }}</p>
      </div>
    </Transition>

    <div class="timer-block">
      <p
        class="timer"
        :class="{ warning: view.warning && !view.inGrace, grace: view.inGrace, paused: view.paused }"
        role="timer"
        :aria-label="timerLabel"
      >
        {{ timerText }}
      </p>
      <p class="sub">
        <template v-if="view.countUp">No time limit · counting up</template>
        <template v-else>of {{ formatDuration(item.plannedSec) }}</template>
      </p>
    </div>

    <!-- FIX-M0006-03: moving through the lap on the first row, the result (✕ / ✓) on its own row below.
         FIX2-11: all of it on a fixed panel, apart from the item's colors. -->
    <div class="controls" data-testid="play-controls">
      <div v-if="!view.countUp" class="track" aria-hidden="true">
        <div ref="bar" class="bar" :class="{ warning: view.warning }" />
      </div>
      <div class="nav-row">
        <button
          type="button"
          class="ctl step"
          title="Previous item (←)"
          aria-label="Previous item"
          @mousedown.prevent
          @click="emit('prev')"
        >
          <AppIcon name="itemPrev" :size="24" />
        </button>
        <button
          type="button"
          class="ctl toggle"
          :title="view.paused ? 'Resume (Space)' : 'Pause (Space)'"
          :aria-label="view.paused ? 'Resume' : 'Pause'"
          @mousedown.prevent
          @click="emit('toggle')"
        >
          <AppIcon :name="view.paused ? 'play' : 'pause'" :size="26" />
        </button>
        <button
          type="button"
          class="ctl step"
          title="Next item (→)"
          aria-label="Next item"
          @mousedown.prevent
          @click="emit('next')"
        >
          <AppIcon name="itemNext" :size="24" />
        </button>
      </div>
      <div class="mark-row">
        <button
          type="button"
          class="mark failed"
          title="Not done (✕)"
          aria-label="Not done"
          @mousedown.prevent
          @click="emit('mark', 'FAILED')"
        >
          <AppIcon name="close" :size="22" /> <span>Not done</span>
        </button>
        <button
          type="button"
          class="mark done"
          title="Done (✓)"
          aria-label="Done"
          @mousedown.prevent
          @click="emit('mark', 'DONE')"
        >
          <AppIcon name="check" :size="22" /> <span>Done</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stage {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto auto;
  gap: var(--space-8);
  height: 100%;
  padding: var(--space-8) var(--space-6) var(--space-10);
  overflow: hidden;
  background: var(--stage-bg);
  color: var(--stage-text);
  transition:
    background-color var(--duration-slow) var(--ease-standard),
    color var(--duration-slow) var(--ease-standard);
}
.flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: var(--color-primary);
  opacity: 0;
  animation: flash 600ms var(--ease-standard);
}
@keyframes flash {
  0% {
    opacity: 0.28;
  }
  100% {
    opacity: 0;
  }
}
.item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
  min-height: 0;
  text-align: center;
}
.label {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
  opacity: 0.6;
}
.content {
  max-width: 40ch;
  max-height: 100%;
  overflow-y: auto;
  font-size: clamp(1.5rem, 4vw, 2.75rem);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-tight);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.content.empty {
  opacity: 0.5;
}
.item-enter-active,
.item-leave-active {
  transition:
    opacity var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-standard);
}
.item-enter-from {
  opacity: 0;
  transform: translateY(24px);
}
.item-leave-to {
  opacity: 0;
  transform: translateY(-24px);
}
.timer-block {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
}
.timer {
  font-family: var(--font-mono);
  /* FIX-M0006-01: smaller than before (was up to 8rem). */
  font-size: clamp(2.75rem, 9vw, 5.5rem);
  font-weight: var(--font-weight-bold);
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  transition:
    color var(--duration-normal) var(--ease-standard),
    opacity var(--duration-normal) var(--ease-standard);
}
.timer.warning {
  color: var(--color-warning);
}
.timer.grace {
  color: var(--color-danger);
  animation: pulse 500ms var(--ease-standard) infinite alternate;
}
.timer.paused {
  opacity: 0.45;
}
@keyframes pulse {
  to {
    transform: scale(1.04);
  }
}
.sub {
  font-size: var(--font-size-sm);
  opacity: 0.6;
}
.track {
  width: 100%;
  /* FIX-M0006-02: a little thicker (was 6px). */
  height: 9px;
  overflow: hidden;
  border-radius: var(--radius-full);
  background: var(--color-gray-200);
}
.bar {
  height: 100%;
  border-radius: inherit;
  background: var(--color-primary);
  transform: scaleX(0);
  transform-origin: left center;
  will-change: transform;
}
.bar.warning {
  background: var(--color-warning);
}
/* FIX2-11: a panel of its own in the app's colors — the controls look the same on every item color. */
.controls {
  display: grid;
  justify-items: center;
  gap: var(--space-5);
  justify-self: center;
  width: min(560px, 100%);
  padding: var(--space-5) var(--space-6);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xl);
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
}
.nav-row,
.mark-row {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: var(--space-4);
}
.ctl {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  background: var(--color-surface-sunken);
  color: var(--color-text);
  cursor: pointer;
  transition:
    transform var(--duration-fast) var(--ease-emphasized),
    background-color var(--duration-fast) var(--ease-standard),
    box-shadow var(--duration-fast) var(--ease-standard);
}
.ctl:hover,
.mark:hover {
  box-shadow: var(--shadow-md);
}
.ctl:active,
.mark:active {
  transform: scale(0.94);
}
.ctl:focus-visible,
.mark:focus-visible {
  outline: none;
  box-shadow: var(--shadow-focus);
}
.toggle {
  width: 72px;
  height: 72px;
  border: none;
  background: var(--color-primary);
  color: var(--color-text-inverse);
  box-shadow: var(--shadow-md);
}
.toggle:hover {
  background: var(--color-primary-hover);
}
.mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-width: 148px;
  height: 52px;
  padding: 0 var(--space-5);
  border: none;
  border-radius: var(--radius-full);
  color: var(--color-text-inverse);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
  transition:
    transform var(--duration-fast) var(--ease-emphasized),
    box-shadow var(--duration-fast) var(--ease-standard);
}
.mark.done {
  background: var(--color-success);
}
.mark.failed {
  background: var(--color-danger);
}
@media (max-width: 480px) {
  .controls {
    gap: var(--space-3);
    padding: var(--space-4);
  }
  .ctl {
    width: 48px;
    height: 48px;
  }
  .toggle {
    width: 60px;
    height: 60px;
  }
  .mark {
    min-width: 0;
    flex: 1;
    height: 48px;
  }
  .mark-row {
    width: 100%;
    max-width: 360px;
    gap: var(--space-3);
  }
}
</style>
