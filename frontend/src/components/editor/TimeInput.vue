<script setup lang="ts">
/**
 * Time limit input (M0005-13): `HH:MM:SS`, 00:00:00–99:59:59.
 * FIX-M0005-20 / -21: only digits go in; the colons and the HH:MM:SS shape come by themselves, filling from the
 * right (1, 3, 0 → 00:01:30), also after everything was deleted. Minutes or seconds over 59 keep an inline
 * error and block Save.
 */
import { ref, watch } from 'vue'
import { applyTimeEdit, formatTimeDigits, secondsToTimeDigits, timeTextToSeconds } from '@/lib/inputMask'
import { formatDuration } from '@/utils/time'

const props = defineProps<{ modelValue: number; label?: string }>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: number): void
  (e: 'valid', value: boolean): void
}>()

const text = ref(formatDuration(props.modelValue))
const invalid = ref(false)
const focused = ref(false)

// Undo/redo or an import changed the value: show it unless the user is typing here.
watch(
  () => props.modelValue,
  (value) => {
    if (focused.value) return
    text.value = formatDuration(value)
    setInvalid(false)
  },
)

function setInvalid(value: boolean) {
  if (invalid.value === value) return
  invalid.value = value
  emit('valid', !value)
}

// maxlength is one over the 8 shown characters: the field is full most of the time, and the browser must let
// the next keystroke through so the mask can shift the digits (FIX-COM-01, FIX-M0005-21).
function onInput(event: Event) {
  const el = event.target as HTMLInputElement
  text.value = applyTimeEdit(text.value, el.value)
  // Show the masked text right away and keep typing at the end.
  el.value = text.value
  el.setSelectionRange(text.value.length, text.value.length)
  const seconds = timeTextToSeconds(text.value)
  setInvalid(seconds === null)
  if (seconds !== null && seconds !== props.modelValue) emit('update:modelValue', seconds)
}

function onBlur() {
  focused.value = false
  if (text.value === '') text.value = formatTimeDigits(secondsToTimeDigits(props.modelValue)) || '00:00:00'
}
</script>

<template>
  <span class="time-input" :class="{ invalid }">
    <input
      :value="text"
      class="time-field"
      inputmode="numeric"
      autocomplete="off"
      spellcheck="false"
      maxlength="9"
      placeholder="00:00:00"
      :aria-label="label ?? 'Time limit (HH:MM:SS)'"
      :aria-invalid="invalid"
      @input="onInput"
      @focus="focused = true"
      @blur="onBlur"
    />
    <span v-if="invalid" class="time-error" role="alert">Use HH:MM:SS, up to 99:59:59</span>
  </span>
</template>

<style scoped>
.time-input {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: flex-end;
}
.time-field {
  width: 96px;
  height: 34px;
  padding: 0 var(--space-2);
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-surface) 70%, transparent);
  color: var(--color-text);
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  text-align: center;
  transition:
    border-color var(--duration-fast) var(--ease-standard),
    box-shadow var(--duration-fast) var(--ease-standard);
}
.time-field:focus {
  outline: none;
  border-color: var(--color-focus-border);
  box-shadow: var(--shadow-focus-field);
}
.invalid .time-field {
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
}
.time-error {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 2;
  padding: 2px var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-danger);
  color: var(--color-text-inverse);
  font-size: var(--font-size-xs);
  white-space: nowrap;
  box-shadow: var(--shadow-sm);
}
</style>
