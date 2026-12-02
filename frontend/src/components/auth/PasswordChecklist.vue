<script setup lang="ts">
import { computed } from 'vue'
import { passwordCharsError, passwordChecks } from '@/utils/validation'

/** M0003-03: password rules with a live check mark per rule. */
const props = defineProps<{ password: string; id?: string }>()
const checks = computed(() => passwordChecks(props.password))
const charsError = computed(() => passwordCharsError(props.password))
</script>

<template>
  <div :id="props.id" class="checklist" aria-live="polite">
    <ul>
      <li v-for="check in checks" :key="check.id" :class="{ ok: check.ok }">
        <span class="mark" aria-hidden="true">
          <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
        </span>
        <span>{{ check.label }}</span>
        <span class="sr-only">{{ check.ok ? '(done)' : '(missing)' }}</span>
      </li>
    </ul>
    <p v-if="charsError" class="field-error">{{ charsError }}</p>
  </div>
</template>

<style scoped>
.checklist {
  display: grid;
  gap: var(--space-2);
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
  gap: var(--space-1) var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  transition: color var(--duration-normal) var(--ease-standard);
}
li.ok {
  color: var(--color-success);
}
.mark {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--color-border-strong);
  transition:
    background var(--duration-normal) var(--ease-standard),
    border-color var(--duration-normal) var(--ease-standard),
    transform var(--duration-normal) var(--ease-emphasized);
}
li.ok .mark {
  border-color: var(--color-success);
  background: var(--color-success);
  transform: scale(1.08);
}
.mark svg {
  width: 10px;
  height: 10px;
  fill: none;
  stroke: var(--color-text-inverse);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
  transition: opacity var(--duration-fast) var(--ease-standard);
}
li.ok .mark svg {
  opacity: 1;
}
</style>
