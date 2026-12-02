<script setup lang="ts">
/**
 * Items of a lap as the detail modals show them (C0001-02, C0002-01): number, content and time limit, with
 * sub-items indented and each item's own colors. Read only.
 */
import { computed } from 'vue'
import { numberLabels, type EditorItem } from '@/lib/itemTree'
import { formatDuration } from '@/utils/time'

const props = defineProps<{ items: readonly EditorItem[] }>()

const labels = computed(() => numberLabels(props.items))
</script>

<template>
  <ol v-if="items.length" class="items">
    <li
      v-for="(item, index) in items"
      :key="item.key"
      class="item"
      :class="{ sub: item.parentKey !== null, colored: item.bgColor !== null }"
      :style="{ '--item-bg': item.bgColor ?? undefined, '--item-fg': item.textColor ?? undefined }"
    >
      <span class="label">{{ labels[index] }}.</span>
      <span class="content">{{ item.content || 'Untitled item' }}</span>
      <span class="time">{{ item.durationSec === 0 ? 'No limit' : formatDuration(item.durationSec) }}</span>
    </li>
  </ol>
  <p v-else class="empty">This lap has no items yet.</p>
</template>

<style scoped>
.items {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.item {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: end;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--item-bg, var(--color-surface));
  color: var(--item-fg, var(--color-text));
}
.item.sub {
  margin-left: var(--space-8);
}
.item.colored {
  border-color: transparent;
}
.label {
  align-self: start;
  font-weight: var(--font-weight-semibold);
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}
.content {
  align-self: start;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.time {
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
  white-space: nowrap;
}
.empty {
  padding: var(--space-8) 0;
  text-align: center;
  color: var(--color-text-muted);
}
@media (max-width: 640px) {
  .item.sub {
    margin-left: var(--space-4);
  }
}
</style>
