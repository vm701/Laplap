<script setup lang="ts">
import { ref } from 'vue'

/** Password input with a show/hide toggle (M0002-01). */
const props = withDefaults(
  defineProps<{
    id: string
    label: string
    autocomplete?: 'current-password' | 'new-password'
    invalid?: boolean
    describedby?: string
  }>(),
  { autocomplete: 'current-password', invalid: false, describedby: undefined },
)
const model = defineModel<string>({ required: true })
const visible = ref(false)
</script>

<template>
  <div class="field">
    <label class="field-label" :for="props.id">{{ props.label }}</label>
    <div class="wrap">
      <input
        :id="props.id"
        v-model="model"
        class="input"
        :type="visible ? 'text' : 'password'"
        :autocomplete="props.autocomplete"
        :aria-invalid="props.invalid ? 'true' : undefined"
        :aria-describedby="props.describedby"
        autocapitalize="off"
        spellcheck="false"
      />
      <button
        type="button"
        class="toggle"
        :aria-label="visible ? 'Hide password' : 'Show password'"
        :aria-pressed="visible"
        @click="visible = !visible"
      >
        <svg v-if="!visible" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 3l18 18" />
          <path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1" />
          <path d="M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.5 9.5 0 0 0 5.4-1.6" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </svg>
      </button>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.wrap {
  position: relative;
}
.wrap .input {
  padding-right: 48px;
}
.toggle {
  position: absolute;
  top: 50%;
  right: 6px;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  transform: translateY(-50%);
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard);
}
.toggle:hover {
  background: var(--color-surface-sunken);
  color: var(--color-text);
}
svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
