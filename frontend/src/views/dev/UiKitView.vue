<script setup lang="ts">
/** Development-only page to try dialogs, toasts and stacked modals (route /_ui, not in production builds). */
import { useDialog } from '@/composables/useDialog'
import { useModalStore } from '@/stores/modals'
import DemoModalContent from './DemoModalContent.vue'

const dialog = useDialog()
const modals = useModalStore()

async function tryAlert() {
  await dialog.alert("This lap doesn't exist or has been deleted.")
  dialog.toast('Alert closed')
}

async function tryConfirm() {
  const ok = await dialog.confirm('Delete this lap? This cannot be undone.', {
    title: 'Delete lap',
    confirmText: 'Delete',
    danger: true,
  })
  dialog.toast(ok ? 'Deleted' : 'Cancelled', { variant: ok ? 'success' : 'info' })
}

async function tryChoose() {
  const choice = await dialog.choose(
    'You have unsaved changes.',
    [
      { label: 'Cancel', value: 'cancel', variant: 'ghost' },
      { label: 'Discard', value: 'discard', variant: 'danger' },
      { label: 'Save', value: 'save', variant: 'primary' },
    ],
    { title: 'Leave this lap?', dismissValue: 'cancel' },
  )
  dialog.toast(`You chose: ${choice}`)
}

function tryToast() {
  dialog.toast('Saved to your laps', {
    variant: 'success',
    action: { label: 'Open', onClick: () => dialog.toast('Opening…') },
  })
}

function openModal() {
  modals.open(DemoModalContent, { depth: 1 }, { title: 'Modal 1', size: 'md' })
}

const swatches = ['brand-500', 'gray-900', 'success', 'danger', 'warning', 'selection']
</script>

<template>
  <main class="ui-kit">
    <h1>UI kit</h1>
    <p class="muted">Design tokens live in <code>src/styles/tokens.css</code>.</p>

    <section>
      <h2>Colors</h2>
      <div class="swatches">
        <div v-for="name in swatches" :key="name" class="swatch">
          <span :style="{ background: `var(--color-${name})` }" />
          <code>--color-{{ name }}</code>
        </div>
      </div>
    </section>

    <section>
      <h2>Dialogs &amp; toasts</h2>
      <div class="row">
        <button class="btn btn-secondary" @click="tryAlert">Alert</button>
        <button class="btn btn-secondary" @click="tryConfirm">Confirm</button>
        <button class="btn btn-secondary" @click="tryChoose">Save / Discard / Cancel</button>
        <button class="btn btn-secondary" @click="tryToast">Toast</button>
      </div>
    </section>

    <section>
      <h2>Modal stack</h2>
      <div class="row">
        <button class="btn btn-primary" @click="openModal">Open modal</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.ui-kit {
  display: grid;
  gap: var(--space-8);
  max-width: 880px;
  margin: 0 auto;
  padding: var(--space-12) var(--space-6);
}
h1 {
  font-size: var(--font-size-2xl);
}
h2 {
  margin-bottom: var(--space-3);
  font-size: var(--font-size-lg);
}
.muted {
  color: var(--color-text-muted);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.swatches {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--space-3);
}
.swatch {
  display: grid;
  gap: var(--space-2);
  font-size: var(--font-size-xs);
}
.swatch span {
  height: 56px;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-xs);
}
</style>
