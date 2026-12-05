<script setup lang="ts">
/**
 * FIX-M0007-03: a date field that always reads YYYY-MM-DD, whatever the browser or OS language (a native
 * `<input type="date">` shows e.g. "연도. 월. 일."). Digits only, hyphens come by themselves.
 * FIX2-13: the calendar button opens the app's own month picker in English (the browser's picker follows the
 * OS language and cannot be told otherwise). `modelValue` is a complete, real date or ''.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { isValidDate, maskDate } from '@/lib/inputMask'
import { monthGrid, monthTitle, outOfRange, shiftMonth, todayText, WEEKDAYS } from '@/lib/calendar'
import { useOverlayStore } from '@/stores/overlay'

/** `label` is only needed when the field is not wrapped in a `<label>`. */
const props = defineProps<{
  modelValue: string
  min?: string
  max?: string
  label?: string
  id?: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'valid', value: boolean): void
}>()

const text = ref(props.modelValue)
const invalid = ref(false)
const root = ref<HTMLElement | null>(null)
const popup = ref<HTMLElement | null>(null)
const overlay = useOverlayStore()

watch(
  () => props.modelValue,
  (value) => {
    if (value !== (isValidDate(text.value) ? text.value : '')) {
      text.value = value
      setInvalid(false)
    }
  },
)

function setInvalid(value: boolean) {
  if (invalid.value === value) return
  invalid.value = value
  emit('valid', !value)
}

function onInput(event: Event) {
  const el = event.target as HTMLInputElement
  text.value = maskDate(el.value)
  el.value = text.value
  const complete = text.value.length === 10
  setInvalid(complete && !isValidDate(text.value))
  emit('update:modelValue', complete && isValidDate(text.value) ? text.value : '')
}

function onBlur() {
  // Half a date counts as none; say so instead of searching without it silently.
  setInvalid(text.value !== '' && !isValidDate(text.value))
}

// --- FIX2-13: the month picker ---
const open = ref(false)
const view = ref({ year: 0, month: 0 })
const place = ref({ top: 0, left: 0 })
let layerId: number | null = null

const days = computed(() => monthGrid(view.value.year, view.value.month))
const title = computed(() => monthTitle(view.value.year, view.value.month))
const today = computed(() => todayText())

function position() {
  const box = root.value?.getBoundingClientRect()
  if (!box) return
  const width = 280
  const height = 340
  const below = box.bottom + 6 + height <= window.innerHeight
  place.value = {
    top: below ? box.bottom + 6 : Math.max(8, box.top - 6 - height),
    left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)),
  }
}

function openPicker() {
  if (open.value) return close()
  const base = isValidDate(text.value) ? text.value : today.value
  view.value = { year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) - 1 }
  position()
  open.value = true
  layerId = overlay.push(close)
  document.addEventListener('pointerdown', onOutside, true)
  window.addEventListener('resize', position)
  window.addEventListener('scroll', position, true)
  void nextTick(() => popup.value?.querySelector<HTMLElement>('[aria-selected="true"], .today, .day:not(:disabled)')?.focus())
}

function close() {
  if (!open.value) return
  open.value = false
  if (layerId !== null) overlay.remove(layerId)
  layerId = null
  document.removeEventListener('pointerdown', onOutside, true)
  window.removeEventListener('resize', position)
  window.removeEventListener('scroll', position, true)
}

function onOutside(event: PointerEvent) {
  const target = event.target as Node
  if (!popup.value?.contains(target) && !root.value?.contains(target)) close()
}

function move(delta: number) {
  view.value = shiftMonth(view.value.year, view.value.month, delta)
}

function pick(value: string) {
  text.value = value
  setInvalid(false)
  emit('update:modelValue', value)
  close()
}

function clear() {
  text.value = ''
  setInvalid(false)
  emit('update:modelValue', '')
  close()
}

onBeforeUnmount(close)
</script>

<template>
  <span ref="root" class="date-field" :class="{ invalid }">
    <input
      :id="id"
      :value="text"
      class="input"
      inputmode="numeric"
      placeholder="YYYY-MM-DD"
      maxlength="10"
      autocomplete="off"
      spellcheck="false"
      :aria-label="label"
      :aria-invalid="invalid ? 'true' : undefined"
      @input="onInput"
      @blur="onBlur"
    />
    <button
      type="button"
      class="calendar"
      aria-label="Pick a date"
      title="Pick a date"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="openPicker"
    >
      <AppIcon name="calendar" :size="16" />
    </button>
    <Teleport to="body">
      <div
        v-if="open"
        ref="popup"
        class="date-popup"
        role="dialog"
        aria-label="Choose a date"
        :style="{ top: `${place.top}px`, left: `${place.left}px` }"
      >
        <div class="cal-head">
          <span class="cal-title" aria-live="polite">{{ title }}</span>
          <button type="button" class="cal-nav prev" aria-label="Previous month" @click="move(-1)">
            <AppIcon name="chevron" :size="16" />
          </button>
          <button type="button" class="cal-nav next" aria-label="Next month" @click="move(1)">
            <AppIcon name="chevron" :size="16" />
          </button>
        </div>
        <div class="cal-grid" role="grid">
          <span v-for="w in WEEKDAYS" :key="w" class="weekday" role="columnheader">{{ w }}</span>
          <button
            v-for="d in days"
            :key="d.date"
            type="button"
            class="day"
            :class="{ outside: !d.inMonth, today: d.date === today }"
            :aria-selected="d.date === text"
            :aria-label="d.date"
            :disabled="outOfRange(d.date, min, max)"
            @click="pick(d.date)"
          >
            {{ d.day }}
          </button>
        </div>
        <div class="cal-foot">
          <button type="button" class="cal-link" @click="clear">Clear</button>
          <button type="button" class="cal-link" :disabled="outOfRange(today, min, max)" @click="pick(today)">
            Today
          </button>
        </div>
      </div>
    </Teleport>
  </span>
</template>

<style scoped>
.date-field {
  position: relative;
  display: block;
}
.input {
  padding-right: 40px;
  font-variant-numeric: tabular-nums;
}
.calendar {
  position: absolute;
  top: 50%;
  right: 6px;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transform: translateY(-50%);
}
.calendar:hover {
  background: var(--color-surface-sunken);
  color: var(--color-text);
}
.date-popup {
  position: fixed;
  z-index: calc(var(--z-dialog) - 1);
  width: 280px;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-lg);
  color: var(--color-text);
  font-size: var(--font-size-sm);
}
.cal-head {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-2);
}
.cal-title {
  flex: 1;
  padding-left: var(--space-1);
  font-weight: var(--font-weight-semibold);
}
.cal-nav {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}
.cal-nav:hover {
  background: var(--color-surface-sunken);
  color: var(--color-text);
}
.cal-nav.prev :deep(svg) {
  transform: rotate(90deg);
}
.cal-nav.next :deep(svg) {
  transform: rotate(-90deg);
}
.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}
.weekday {
  padding: 4px 0;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  text-align: center;
  color: var(--color-text-muted);
}
.day {
  height: 34px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.day:hover:not(:disabled) {
  background: var(--color-surface-sunken);
}
.day.outside {
  color: var(--color-text-muted);
  opacity: 0.6;
}
.day.today {
  box-shadow: inset 0 0 0 1px var(--color-primary);
}
.day[aria-selected='true'] {
  background: var(--color-primary);
  color: var(--color-text-inverse);
  opacity: 1;
}
.day:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.cal-foot {
  display: flex;
  justify-content: space-between;
  margin-top: var(--space-2);
}
.cal-link {
  padding: 4px 6px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-primary);
  font: inherit;
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}
.cal-link:hover:not(:disabled) {
  background: var(--color-primary-soft);
}
.cal-link:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
