<script setup lang="ts">
/**
 * Item color picker (M0005-14): preset palette, any color through the system picker or a hex code,
 * and "Default" to go back to the card's normal color.
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { normalizeHex, PRESET_COLORS } from '@/lib/color'

const props = defineProps<{ modelValue: string | null; label: string; fallback: string }>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: string | null): void
  /** The card raises itself while a panel is open, so later cards cannot cover it (M0005-14). */
  (e: 'open-change', open: boolean): void
}>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const hex = ref('')
const flipUp = ref(false)

watch(open, async (value) => {
  emit('open-change', value)
  if (!value) {
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
    return
  }
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  hex.value = props.modelValue ?? ''
  await nextTick()
  // Open upwards when there is no room below.
  const rect = root.value?.getBoundingClientRect()
  flipUp.value = !!rect && window.innerHeight - rect.bottom < 280
  panel.value?.querySelector<HTMLElement>('button')?.focus()
})

function pick(value: string | null) {
  emit('update:modelValue', value)
  open.value = false
}

function onHexChange() {
  const value = normalizeHex(hex.value)
  if (value) emit('update:modelValue', value)
}

function onNative(event: Event) {
  const value = normalizeHex((event.target as HTMLInputElement).value)
  if (value) {
    hex.value = value
    emit('update:modelValue', value)
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation()
    open.value = false
  }
}

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  if (open.value) emit('open-change', false)
})
</script>

<template>
  <div ref="root" class="color-picker" data-no-select @keydown="onKeydown">
    <button
      type="button"
      class="swatch-btn"
      :title="label"
      :aria-label="`${label}: ${modelValue ?? 'default'}`"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="swatch" :style="{ background: modelValue ?? fallback }" :class="{ unset: !modelValue }" />
      <slot />
    </button>
    <Transition name="pop">
      <div v-if="open" ref="panel" class="panel" :class="{ up: flipUp }" role="dialog" :aria-label="label">
        <p class="panel-title">{{ label }}</p>
        <div class="grid">
          <button
            v-for="color in PRESET_COLORS"
            :key="color"
            type="button"
            class="preset"
            :class="{ active: modelValue === color }"
            :style="{ background: color }"
            :aria-label="color"
            @click="pick(color)"
          >
            <AppIcon v-if="modelValue === color" name="check" :size="14" />
          </button>
        </div>
        <div class="custom">
          <label class="native" title="Any color">
            <AppIcon name="palette" :size="16" />
            <input type="color" :value="modelValue ?? fallback" @input="onNative" />
          </label>
          <input
            v-model="hex"
            class="hex"
            placeholder="#RRGGBB"
            maxlength="7"
            spellcheck="false"
            aria-label="Hex color"
            @change="onHexChange"
            @keydown.enter.prevent="onHexChange"
          />
          <button type="button" class="btn btn-ghost reset" @click="pick(null)">Default</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.color-picker {
  position: relative;
}
.swatch-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 34px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-surface) 70%, transparent);
  color: inherit;
  cursor: pointer;
  transition: border-color var(--duration-fast) var(--ease-standard);
}
.swatch-btn:hover {
  border-color: var(--color-gray-400);
}
.swatch {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
}
.swatch.unset {
  background-image: linear-gradient(135deg, transparent 45%, var(--color-gray-300) 45%, var(--color-gray-300) 55%, transparent 55%) !important;
}
.panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  width: 236px;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-raised);
  color: var(--color-text);
  box-shadow: var(--shadow-lg);
}
.panel.up {
  top: auto;
  bottom: calc(100% + 6px);
}
.panel-title {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-muted);
}
.grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 6px;
}
.preset {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border: none;
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.1);
  color: var(--color-primary);
  cursor: pointer;
  transition: transform var(--duration-fast) var(--ease-standard);
}
.preset:hover {
  transform: scale(1.1);
}
.preset.active {
  box-shadow:
    inset 0 0 0 1px rgb(0 0 0 / 0.1),
    0 0 0 2px var(--color-primary);
}
.custom {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
.native {
  position: relative;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  cursor: pointer;
}
.native input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.hex {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
}
.hex:focus {
  outline: none;
  border-color: var(--color-focus-border);
  box-shadow: var(--shadow-focus-field);
}
.reset {
  height: 32px;
  padding: 0 var(--space-2);
  font-size: var(--font-size-xs);
}
.pop-enter-active,
.pop-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-standard),
    transform var(--duration-fast) var(--ease-standard);
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
</style>
