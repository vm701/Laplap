<script setup lang="ts">
/** M0005-08: why a file was not imported, row by row. Opened as a modal. */
import { computed } from 'vue'
import type { ImportError } from '@/lib/excelImport'

const props = defineProps<{ fileName: string; errors: ImportError[] }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const shown = computed(() => props.errors.slice(0, 200))
</script>

<template>
  <div class="import-errors">
    <p class="lead">
      Nothing was imported from <strong>{{ fileName }}</strong>. Fix these rows and try again.
    </p>
    <ul class="rows">
      <li v-for="(error, index) in shown" :key="index">
        <span class="row">{{ error.row > 0 ? `Row ${error.row}` : 'File' }}</span>
        <span>{{ error.reason }}</span>
      </li>
    </ul>
    <p v-if="errors.length > shown.length" class="more">…and {{ errors.length - shown.length }} more.</p>
    <div class="actions">
      <button type="button" class="btn btn-primary" autofocus @click="emit('close')">OK</button>
    </div>
  </div>
</template>

<style scoped>
.lead {
  margin-bottom: var(--space-3);
  color: var(--color-text-muted);
}
.rows {
  display: grid;
  gap: 2px;
  max-height: 50vh;
  margin: 0;
  padding: 0;
  overflow: auto;
  list-style: none;
  font-size: var(--font-size-sm);
}
.rows li {
  display: grid;
  grid-template-columns: 64px 1fr;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-danger-soft);
}
.row {
  font-weight: var(--font-weight-semibold);
  color: var(--color-danger);
  font-variant-numeric: tabular-nums;
}
.more {
  margin-top: var(--space-2);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--space-4);
}
</style>
