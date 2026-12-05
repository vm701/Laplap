<script lang="ts">
import { ref as sharedRef } from 'vue'

/** FIX2-07: which help panel is showing. Only one at a time: opening one closes the other, pinned or not. */
const showing = sharedRef<string | null>(null)
</script>

<script setup lang="ts">
/**
 * Help on hover or focus (M0005-09). FIX-M0005-13: two separate marks — the Excel format (with the template
 * download) next to "Import from Excel", and the keyboard shortcuts — each in its own panel that fits on screen.
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { downloadTemplate } from '@/lib/excelImport'
import { useDialog } from '@/composables/useDialog'

const props = defineProps<{ topic: 'excel' | 'shortcuts' }>()

const open = ref(false)
const pinned = ref(false)
const dialog = useDialog()
let closeTimer: ReturnType<typeof setTimeout> | null = null

const mod = computed(() =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl',
)

const shortcuts = computed(() => [
  [`${mod.value} S`, 'Save'],
  ['Click · Shift click · ' + mod.value + ' click', 'Select · range · add'],
  ['↑ ↓ (Shift)', 'Move (extend) selection'],
  [`${mod.value} A`, 'Select all items'],
  ['Tab · Shift Tab', 'Nest · un-nest selected'],
  [`${mod.value} C · ${mod.value} V`, 'Copy · paste items'],
  ['Delete · Backspace', 'Delete selected'],
  [`${mod.value} Z · ${mod.value} Shift Z`, 'Undo · redo'],
  ['Esc', 'Clear selection'],
])

const buttonLabel = computed(() =>
  props.topic === 'excel' ? 'Help: Excel file format' : 'Help: keyboard shortcuts',
)

function setOpen(value: boolean) {
  open.value = value
  if (value) showing.value = props.topic
  else if (showing.value === props.topic) showing.value = null
}

watch(showing, (topic) => {
  if (topic === props.topic) return
  if (closeTimer) clearTimeout(closeTimer)
  pinned.value = false
  open.value = false
})

function show() {
  if (closeTimer) clearTimeout(closeTimer)
  setOpen(true)
}

function hide() {
  if (pinned.value) return
  closeTimer = setTimeout(() => setOpen(false), 150)
}

function toggle() {
  pinned.value = !pinned.value
  setOpen(pinned.value)
}

async function download() {
  try {
    await downloadTemplate()
  } catch {
    dialog.toast('The template could not be created.', { variant: 'error' })
  }
}
</script>

<template>
  <div
    class="help"
    @mouseenter="show"
    @mouseleave="hide"
    @focusin="show"
    @focusout="hide"
    @keydown.esc.stop="((pinned = false), setOpen(false))"
  >
    <button
      type="button"
      class="icon-btn help-btn"
      :aria-label="buttonLabel"
      :title="topic === 'excel' ? 'Excel file format' : 'Keyboard shortcuts'"
      :aria-expanded="open"
      @click="toggle"
    >
      <AppIcon :name="topic === 'excel' ? 'help' : 'keyboard'" />
    </button>
    <Transition name="pop">
      <div v-if="open" class="panel" :class="topic" role="tooltip">
        <section v-if="topic === 'excel'">
          <h3>Import from Excel</h3>
          <p>Use an <code>.xlsx</code> or <code>.csv</code> file (up to 1 MB, 100 rows) with these columns:</p>
          <table>
            <tbody>
              <tr><th>number</th><td><code>1</code>, <code>2</code>, <code>2-1</code> — two levels at most</td></tr>
              <tr><th>content</th><td>What to do (up to 500 characters)</td></tr>
              <tr><th>time</th><td><code>HH:MM:SS</code>, up to <code>99:59:59</code></td></tr>
              <tr><th>background_color</th><td>Optional, <code>#RRGGBB</code></td></tr>
              <tr><th>text_color</th><td>Optional, <code>#RRGGBB</code></td></tr>
            </tbody>
          </table>
          <button type="button" class="btn btn-secondary download" @click="download">
            <AppIcon name="download" :size="16" /> Download template (.xlsx)
          </button>
        </section>
        <section v-else>
          <h3>Shortcuts</h3>
          <dl>
            <template v-for="[keys, action] in shortcuts" :key="keys">
              <dt><kbd>{{ keys }}</kbd></dt>
              <dd>{{ action }}</dd>
            </template>
          </dl>
          <p class="hint">
            Drag a card by any spot outside its fields; drag right to make it a sub-item.<br />
            Point between two cards to add or paste an item there.
          </p>
        </section>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.help {
  position: relative;
}
.help-btn {
  width: 36px;
  height: 36px;
}
.panel {
  position: absolute;
  top: calc(100% + 8px);
  z-index: 30;
  width: min(380px, calc(100vw - 32px));
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-lg);
  font-size: var(--font-size-sm);
}
h3 {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}
p {
  color: var(--color-text-muted);
}
table {
  width: 100%;
  margin: var(--space-3) 0;
  border-collapse: collapse;
  font-size: var(--font-size-xs);
}
th,
td {
  padding: 4px 0;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid var(--color-border);
}
th {
  padding-right: var(--space-2);
  font-family: var(--font-mono);
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
}
code,
kbd {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--color-surface-sunken);
  font-family: var(--font-mono);
  font-size: 0.85em;
}
.download {
  width: 100%;
  height: 36px;
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px var(--space-3);
  margin: 0;
  font-size: var(--font-size-xs);
}
dt {
  white-space: nowrap;
}
dd {
  margin: 0;
  color: var(--color-text-muted);
}
.hint {
  margin-top: var(--space-3);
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
  transform: translateY(-4px);
}
/* The Excel mark sits on the left of the editor and opens to the right; the shortcuts mark sits on the right
   and opens to the left — both stay inside the editor column, away from the sidebar. */
.panel.excel {
  left: 0;
}
.panel.shortcuts {
  right: 0;
}
@media (max-width: 720px) {
  .panel {
    max-height: 70vh;
    overflow: auto;
  }
}
</style>
