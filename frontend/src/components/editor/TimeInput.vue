<script setup lang="ts">
/**
 * Time limit input (M0005-13): `HH:MM:SS`, 00:00:00–99:59:59. Shorter forms such as `1:30` are accepted
 * and shown as `00:01:30` when the field loses focus. Invalid text keeps an inline error and blocks Save.
 */
import { ref, watch } from 'vue'
import { formatDuration, parseDurationInput } from '@/utils/time'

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

function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement).value
  const seconds = parseDurationInput(text.value)
  setInvalid(seconds === null)
  if (seconds !== null && seconds !== props.modelValue) emit('update:modelValue', seconds)
}

function onBlur() {
  focused.value = false
  const seconds = parseDurationInput(text.value)
  if (seconds !== null) text.value = formatDuration(seconds)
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
      maxlength="8"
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
  border-color: var(--color-primary);
  box-shadow: var(--shadow-focus);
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
