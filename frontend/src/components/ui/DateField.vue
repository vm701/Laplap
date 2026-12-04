<script setup lang="ts">
/**
 * FIX-M0007-03: a date field that always reads YYYY-MM-DD, whatever the browser or OS language (a native
 * `<input type="date">` shows e.g. "연도. 월. 일."). Digits only, hyphens come by themselves; the calendar button
 * opens the browser's own date picker. `modelValue` is a complete, real date or ''.
 */
import { ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { isValidDate, maskDate } from '@/lib/inputMask'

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
const picker = ref<HTMLInputElement | null>(null)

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

function openPicker() {
  const el = picker.value
  if (!el) return
  el.value = isValidDate(text.value) ? text.value : ''
  try {
    el.showPicker()
  } catch {
    el.focus()
  }
}

function onPicked(event: Event) {
  const value = (event.target as HTMLInputElement).value
  text.value = value
  setInvalid(false)
  emit('update:modelValue', value)
}
</script>

<template>
  <span class="date-field" :class="{ invalid }">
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
      @click="openPicker"
    >
      <AppIcon name="calendar" :size="16" />
    </button>
    <input
      ref="picker"
      class="native"
      type="date"
      tabindex="-1"
      aria-hidden="true"
      :min="min || undefined"
      :max="max || undefined"
      @change="onPicked"
    />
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
/* The browser's picker opens from here; the field itself is never shown. */
.native {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 1px;
  height: 1px;
  padding: 0;
  border: 0;
  opacity: 0;
  pointer-events: none;
}
</style>
