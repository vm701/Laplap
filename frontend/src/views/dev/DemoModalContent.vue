<script setup lang="ts">
import { useDialog } from '@/composables/useDialog'
import { useModalStore } from '@/stores/modals'
import { useCurrentModal } from '@/components/modal/modalContext'
import DemoModalContent from './DemoModalContent.vue'

const props = defineProps<{ depth: number }>()
const modals = useModalStore()
const dialog = useDialog()
const current = useCurrentModal()

function openAnother() {
  modals.open(
    DemoModalContent,
    { depth: props.depth + 1 },
    { title: `Modal ${props.depth + 1}`, size: 'sm' },
  )
}

async function confirmInside() {
  if (await dialog.confirm('Close this modal?')) current.close()
}
</script>

<template>
  <div class="demo">
    <p>Press ESC to close only the top layer. Tab stays inside this modal.</p>
    <input class="field" placeholder="Focusable input" />
    <div class="row">
      <button class="btn btn-primary" @click="openAnother">Open another modal</button>
      <button class="btn btn-secondary" @click="confirmInside">Confirm inside modal</button>
    </div>
  </div>
</template>

<style scoped>
.demo {
  display: grid;
  gap: var(--space-4);
}
.row {
  display: flex;
  gap: var(--space-2);
}
.field {
  height: 40px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
}
</style>
