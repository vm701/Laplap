<script setup lang="ts">
/**
 * One item of the lap editor (M0005-10): drag handle, number, content, time limit and colors.
 * The card itself is the selection target (M0005-15): clicking outside the inputs selects it.
 * Colors apply to the card as they will in Play (M0005-14).
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import ColorPicker from './ColorPicker.vue'
import TimeInput from './TimeInput.vue'
import { DEFAULT_BG, DEFAULT_TEXT, isLowContrast } from '@/lib/color'
import { charCount, MAX_CONTENT, type EditorItem } from '@/lib/itemTree'

const props = defineProps<{
  item: EditorItem
  label: string
  selected: boolean
  dragging: boolean
  fresh: boolean
  /** Copied items are waiting: the gaps offer "Paste" (FIX-M0005-15). */
  canPaste: boolean
  /** The last card also gets a gap below it. */
  last: boolean
}>()

const emit = defineEmits<{
  (e: 'select', event: MouseEvent): void
  (e: 'update', patch: Partial<Omit<EditorItem, 'key' | 'parentKey'>>): void
  (e: 'time-valid', valid: boolean): void
  (e: 'handle-down', event: PointerEvent): void
  (e: 'editing'): void
  (e: 'insert', where: 'before' | 'after'): void
  (e: 'paste', where: 'before' | 'after'): void
}>()

const textarea = ref<HTMLTextAreaElement | null>(null)
/** Open color panels in this card; while any is open the card sits above its neighbours (M0005-14). */
const openPickers = ref(0)
function onPickerOpen(open: boolean) {
  openPickers.value = Math.max(0, openPickers.value + (open ? 1 : -1))
}
const depth = computed(() => (props.item.parentKey === null ? 1 : 2))
const lowContrast = computed(() => isLowContrast(props.item.bgColor, props.item.textColor))
const cardStyle = computed(() => ({
  '--item-bg': props.item.bgColor ?? 'var(--color-surface)',
  '--item-fg': props.item.textColor ?? 'var(--color-text)',
}))

function autosize() {
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

function onContentInput(event: Event) {
  const el = event.target as HTMLTextAreaElement
  let value = el.value
  if (charCount(value) > MAX_CONTENT) {
    value = [...value].slice(0, MAX_CONTENT).join('')
    el.value = value
  }
  emit('update', { content: value })
  autosize()
}

function onCardClick(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.closest('textarea, input, button, [data-no-select]')) return
  emit('select', event)
}

/**
 * FIX-M0005-14: the whole card is a drag handle except its fields and buttons — with a mouse or pen. On touch
 * screens the grip stays the only handle, so the list can still be scrolled with a finger.
 */
function onCardPointerDown(event: PointerEvent) {
  if (event.pointerType === 'touch') return
  const target = event.target as HTMLElement
  if (target.closest('textarea, input, button, a, [data-no-select]')) return
  emit('handle-down', event)
}

/** Typing into a field ends block selection, like Notion (M0005-15). */
function onFocusIn(event: FocusEvent) {
  const target = event.target as HTMLElement
  if (target.matches('textarea, input:not([type="color"])')) emit('editing')
}

/** Lets the editor focus the content of a new item. */
function focusContent() {
  textarea.value?.focus()
}

watch(
  () => props.item.content,
  () => nextTick(autosize),
)
onMounted(autosize)

defineExpose({ focusContent, autosize })
</script>

<template>
  <div
    class="item-card"
    :class="{ selected, dragging, fresh, sub: depth === 2, 'picker-open': openPickers > 0 }"
    :style="cardStyle"
    :data-flip-key="item.key"
    :data-key="item.key"
    role="listitem"
    :aria-selected="selected"
    @click="onCardClick"
    @pointerdown="onCardPointerDown"
    @focusin="onFocusIn"
  >
    <!-- FIX-M0005-15 / -16: hover the space between two cards to add or paste right there. -->
    <div class="gap before" data-no-select>
      <span class="gap-line" />
      <button type="button" class="gap-btn" :aria-label="`Add an item before item ${label}`" @click.stop="emit('insert', 'before')">
        <AppIcon name="plus" :size="12" /> Add
      </button>
      <button
        v-if="canPaste"
        type="button"
        class="gap-btn"
        :aria-label="`Paste before item ${label}`"
        @click.stop="emit('paste', 'before')"
      >
        <AppIcon name="copy" :size="12" /> Paste here
      </button>
    </div>
    <div v-if="last" class="gap after" data-no-select>
      <span class="gap-line" />
      <button type="button" class="gap-btn" aria-label="Add an item at the end" @click.stop="emit('insert', 'after')">
        <AppIcon name="plus" :size="12" /> Add
      </button>
      <button
        v-if="canPaste"
        type="button"
        class="gap-btn"
        aria-label="Paste at the end"
        @click.stop="emit('paste', 'after')"
      >
        <AppIcon name="copy" :size="12" /> Paste here
      </button>
    </div>
    <button
      type="button"
      class="handle"
      aria-label="Drag to move"
      title="Drag the card to move · drag right to nest"
      data-no-select
      @pointerdown="emit('handle-down', $event)"
      @click.stop="emit('select', $event)"
    >
      <AppIcon name="grip" :size="16" />
    </button>
    <span class="number" aria-hidden="true">{{ label }}.</span>
    <textarea
      ref="textarea"
      class="content"
      :value="item.content"
      rows="1"
      :maxlength="MAX_CONTENT"
      spellcheck="false"
      placeholder="What do you need to do?"
      :aria-label="`Item ${label} content`"
      @input="onContentInput"
    />
    <div class="controls">
      <TimeInput
        :model-value="item.durationSec"
        :label="`Item ${label} time limit`"
        @update:model-value="emit('update', { durationSec: $event })"
        @valid="emit('time-valid', $event)"
      />
      <ColorPicker
        :model-value="item.bgColor"
        label="Background color"
        :fallback="DEFAULT_BG"
        @update:model-value="emit('update', { bgColor: $event })"
        @open-change="onPickerOpen"
      />
      <ColorPicker
        :model-value="item.textColor"
        label="Text color"
        :fallback="DEFAULT_TEXT"
        @update:model-value="emit('update', { textColor: $event })"
        @open-change="onPickerOpen"
      />
      <!-- FIX-M0005-19: says what the sign means on hover or keyboard focus. -->
      <span
        v-if="lowContrast"
        class="contrast-warning"
        tabindex="0"
        role="img"
        aria-label="Low contrast: the text color is hard to read on this background color."
      >
        <AppIcon name="warning" :size="16" />
        <span class="contrast-tip" role="tooltip">
          Low contrast — the text color is hard to read on this background. Pick a lighter or darker color.
        </span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.item-card {
  --indent: 0px;
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  margin-left: var(--indent);
  padding: var(--space-2) var(--space-3) var(--space-2) var(--space-1);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--item-bg);
  color: var(--item-fg);
  box-shadow: var(--shadow-xs);
  /* FIX-M0005-14: anything that is not a field can be grabbed. */
  cursor: grab;
  transition:
    box-shadow var(--duration-fast) var(--ease-standard),
    border-color var(--duration-fast) var(--ease-standard),
    opacity var(--duration-normal) var(--ease-standard),
    margin-left var(--duration-normal) var(--ease-standard);
}
/* Lift the card while its contrast note is showing, so the next card cannot cover it. */
.item-card:has(.contrast-warning:hover, .contrast-warning:focus-visible) {
  z-index: 2;
}
/* FIX2-10: under a card whose color panel is open (z-index 2), so swatches under the line stay clickable. */
.gap {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  height: 14px;
  color: var(--color-primary);
  cursor: default;
  opacity: 0;
  transition: opacity var(--duration-fast) var(--ease-standard);
}
.gap.before {
  top: -11px;
}
.gap.after {
  bottom: -11px;
}
.gap:hover {
  opacity: 1;
}
/* Hidden (not just transparent) until pointed at, so the card's text stays only its own. */
.gap > * {
  visibility: hidden;
}
.gap:hover > * {
  visibility: visible;
}
.gap-line {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 2px;
  margin-top: -1px;
  border-radius: 1px;
  background: var(--color-primary);
}
.gap-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 var(--space-2);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-primary);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}
.gap-btn:hover {
  background: var(--color-primary);
  color: var(--color-text-inverse);
}
:global(.drag-active) .gap {
  display: none;
}
@media (hover: none) {
  .gap {
    display: none;
  }
}
.item-card.picker-open {
  /* Each card's .controls is its own stacking context (z-index 1); lift the whole card over later ones,
     but stay under the sticky toolbar (z-index 3). */
  z-index: 2;
}
.item-card.sub {
  --indent: var(--item-indent, 32px);
}
.item-card.sub::before {
  content: '';
  position: absolute;
  top: -5px;
  bottom: 50%;
  left: -18px;
  width: 12px;
  border-left: 2px solid var(--color-border);
  border-bottom: 2px solid var(--color-border);
  border-bottom-left-radius: 8px;
}
.item-card:hover {
  box-shadow: var(--shadow-sm);
  border-color: var(--color-border-strong);
}
.item-card.selected {
  border-color: var(--color-selection-border);
  box-shadow: 0 0 0 2px var(--color-selection-border);
}
.item-card.selected::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--color-selection);
  opacity: 0.45;
  pointer-events: none;
}
.item-card.dragging {
  opacity: 0.35;
}
.item-card.fresh {
  animation: item-in var(--duration-slow) var(--ease-emphasized);
}
@keyframes item-in {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.98);
  }
}

.handle {
  display: grid;
  place-items: center;
  width: 24px;
  height: 34px;
  flex: none;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: color-mix(in srgb, currentColor 45%, transparent);
  cursor: grab;
  touch-action: none;
  opacity: 0.5;
  transition: opacity var(--duration-fast) var(--ease-standard);
}
.item-card:hover .handle,
.item-card.selected .handle,
.handle:focus-visible {
  opacity: 1;
}
.handle:active {
  cursor: grabbing;
}
.number {
  min-width: 2.25rem;
  padding-top: 6px;
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
  color: color-mix(in srgb, currentColor 70%, transparent);
  user-select: none;
}
.content {
  flex: 1;
  min-width: 0;
  min-height: 34px;
  padding: 6px var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  line-height: 1.4;
  resize: none;
  overflow: hidden;
  overflow-wrap: anywhere;
  transition:
    border-color var(--duration-fast) var(--ease-standard),
    background-color var(--duration-fast) var(--ease-standard);
}
.content::placeholder {
  color: color-mix(in srgb, currentColor 40%, transparent);
}
.content:hover {
  background: color-mix(in srgb, currentColor 4%, transparent);
}
.content:focus {
  outline: none;
  border-color: var(--color-focus-border);
  box-shadow: var(--shadow-focus-field);
  background: color-mix(in srgb, var(--color-surface) 60%, transparent);
}
.controls {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  flex: none;
}
.contrast-warning {
  position: relative;
  display: grid;
  place-items: center;
  width: 24px;
  height: 34px;
  border-radius: var(--radius-sm);
  color: var(--color-warning);
  cursor: help;
}
.contrast-tip {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  width: 240px;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-gray-900);
  color: var(--color-text-inverse);
  font-size: var(--font-size-xs);
  line-height: 1.45;
  text-align: left;
  box-shadow: var(--shadow-lg);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(-2px);
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard),
    visibility 0s linear var(--duration-fast);
}
.contrast-warning:hover .contrast-tip,
.contrast-warning:focus-visible .contrast-tip {
  opacity: 1;
  visibility: visible;
  transform: none;
  transition-delay: 0s;
}

@media (max-width: 640px) {
  .item-card {
    flex-wrap: wrap;
  }
  .content {
    flex-basis: calc(100% - 80px);
  }
  .controls {
    width: 100%;
    justify-content: flex-end;
  }
  .item-card.sub {
    --indent: 20px;
  }
}
</style>
