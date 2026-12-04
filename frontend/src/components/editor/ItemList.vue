<script setup lang="ts">
/**
 * The item list of the editor with drag and drop (M0005-16).
 * FIX-M0005-14: a card can be grabbed anywhere outside its fields, not only by the grip.
 *
 * Dragging is done with pointer events and never changes the list until the drop:
 * - the dragged cards stay in place (dimmed), so the other cards never move while dragging and their
 *   positions can be measured once at the start;
 * - the drop position comes from the pointer's height, the depth from its horizontal offset
 *   (drag right → sub-item), and `projectDrop` decides what is allowed (depth ≤ 2);
 * - a marker line shows where and at which depth the items will land (red when not allowed);
 * - near the top or bottom edge the scroll container scrolls by itself;
 * - after the drop the cards slide to their new places (FLIP, transform only).
 */
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import ItemCard from './ItemCard.vue'
import { useFlip } from '@/composables/useFlip'
import { depthOf, numberLabels, projectDrop, type DropProjection } from '@/lib/itemTree'
import { useEditorStore } from '@/stores/editor'

const props = defineProps<{ scroller: HTMLElement | null }>()

const INDENT_PX = 32
const DRAG_THRESHOLD_PX = 4
const EDGE_PX = 72
const MAX_SCROLL_SPEED = 18

const editor = useEditorStore()
const list = ref<HTMLElement | null>(null)
const cards = new Map<string, InstanceType<typeof ItemCard>>()
const flip = useFlip(() => list.value)

const labels = computed(() => numberLabels(editor.items))

interface RestSlot {
  key: string
  top: number
  bottom: number
}

const drag = reactive({
  pending: false,
  active: false,
  pointerId: -1,
  sourceKey: '',
  keys: [] as string[],
  startX: 0,
  startY: 0,
  clientX: 0,
  clientY: 0,
  baseDepth: 1,
  rest: [] as RestSlot[],
  projection: null as DropProjection | null,
})
const draggingSet = computed(() => new Set(drag.active ? drag.keys : []))
let scrollFrame = 0

const ghostLabel = computed(() => {
  if (!drag.active) return ''
  const first = editor.items.find((i) => i.key === drag.keys[0])
  const text = first?.content.trim() || 'Untitled item'
  return drag.keys.length > 1 ? `${text}  +${drag.keys.length - 1}` : text
})

const indicator = computed(() => {
  const p = drag.projection
  if (!drag.active || !p) return null
  const rest = drag.rest
  let top: number
  if (rest.length === 0) top = 0
  else if (p.index < rest.length) top = rest[p.index]!.top - 4
  else top = rest[rest.length - 1]!.bottom + 4
  return { top, left: p.depth === 2 ? INDENT_PX : 0, allowed: p.allowed }
})

function setCard(key: string, el: unknown) {
  if (el) cards.set(key, el as InstanceType<typeof ItemCard>)
  else cards.delete(key)
}

/** The click that ends a drag must not change the selection. */
let suppressClick = false

function onSelect(key: string, event: MouseEvent) {
  if (suppressClick) return
  editor.select(key, { range: event.shiftKey, toggle: event.metaKey || event.ctrlKey })
}

function onHandleDown(key: string, event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  Object.assign(drag, {
    pending: true,
    active: false,
    pointerId: event.pointerId,
    sourceKey: key,
    startX: event.clientX,
    startY: event.clientY,
    clientX: event.clientX,
    clientY: event.clientY,
  })
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', cancelDrag)
  window.addEventListener('keydown', onDragKeydown, true)
}

function startDrag() {
  const keys = editor.dragKeysFor(drag.sourceKey)
  const dragged = new Set(keys)
  const listTop = list.value!.getBoundingClientRect().top
  const rest: RestSlot[] = []
  for (const item of editor.items) {
    if (dragged.has(item.key)) continue
    const el = list.value!.querySelector<HTMLElement>(`[data-key="${item.key}"]`)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    rest.push({ key: item.key, top: rect.top - listTop, bottom: rect.bottom - listTop })
  }
  const first = editor.items.find((i) => i.key === keys[0])
  drag.keys = keys
  drag.rest = rest
  drag.baseDepth = first ? depthOf(first) : 1
  drag.active = true
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  document.body.classList.add('is-dragging')
  scrollFrame = requestAnimationFrame(autoScroll)
}

function updateProjection() {
  if (!list.value) return
  const y = drag.clientY - list.value.getBoundingClientRect().top
  let index = 0
  for (const slot of drag.rest) {
    if (y > (slot.top + slot.bottom) / 2) index++
    else break
  }
  const desired = drag.baseDepth + Math.round((drag.clientX - drag.startX) / INDENT_PX)
  drag.projection = projectDrop(editor.items, drag.keys, index, desired)
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerId !== drag.pointerId) return
  drag.clientX = event.clientX
  drag.clientY = event.clientY
  if (!drag.active) {
    const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY)
    if (moved < DRAG_THRESHOLD_PX) return
    startDrag()
  }
  updateProjection()
}

/** Scrolls while the pointer is near the top or bottom edge, faster the closer it gets. */
function autoScroll() {
  if (!drag.active) return
  const scroller = props.scroller
  if (scroller) {
    const rect = scroller.getBoundingClientRect()
    const top = Math.max(rect.top, 0)
    const bottom = Math.min(rect.bottom, window.innerHeight)
    let speed = 0
    if (drag.clientY < top + EDGE_PX) speed = -MAX_SCROLL_SPEED * (1 - (drag.clientY - top) / EDGE_PX)
    else if (drag.clientY > bottom - EDGE_PX)
      speed = MAX_SCROLL_SPEED * (1 - (bottom - drag.clientY) / EDGE_PX)
    if (speed !== 0) {
      scroller.scrollTop += Math.max(-MAX_SCROLL_SPEED, Math.min(MAX_SCROLL_SPEED, speed))
      updateProjection()
    }
  }
  scrollFrame = requestAnimationFrame(autoScroll)
}

async function onPointerUp(event: PointerEvent) {
  if (event.pointerId !== drag.pointerId) return
  const wasActive = drag.active
  const keys = drag.keys
  const projection = drag.projection
  endDrag()
  if (!wasActive) return
  suppressClick = true
  setTimeout(() => (suppressClick = false), 0)
  if (projection?.allowed) {
    flip.capture()
    editor.drop(keys, projection)
    await nextTick()
    flip.play()
  }
}

function onDragKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancelDrag()
  }
}

function cancelDrag() {
  endDrag()
}

function endDrag() {
  cancelAnimationFrame(scrollFrame)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', cancelDrag)
  window.removeEventListener('keydown', onDragKeydown, true)
  document.body.classList.remove('is-dragging')
  Object.assign(drag, { pending: false, active: false, keys: [], rest: [], projection: null, pointerId: -1 })
}

/**
 * Other structural changes (delete, paste, Tab, undo, import) also slide into place.
 * Text edits do not change the structure, so they never trigger a measurement.
 */
const structure = computed(() => editor.items.map((i) => `${i.key}:${i.parentKey ?? ''}`).join('|'))
watch(structure, () => {
  if (!drag.active) flip.capture()
}, { flush: 'pre' })
watch(structure, () => flip.play(), { flush: 'post' })

function focusItem(key: string) {
  void nextTick(() => {
    cards.get(key)?.focusContent()
    list.value?.querySelector(`[data-key="${key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
}

// "Add item" asks for focus; the list may only be mounting now (empty state → list).
watch(
  () => editor.focusRequest,
  (key) => {
    if (!key) return
    editor.focusRequest = null
    focusItem(key)
  },
  { immediate: true },
)

function scrollToKey(key: string) {
  list.value?.querySelector(`[data-key="${key}"]`)?.scrollIntoView({ block: 'nearest' })
}

onBeforeUnmount(endDrag)

const emit = defineEmits<{ (e: 'too-many'): void }>()

/** FIX-M0005-15 / -16: add or paste in the gap before `key` (or after it, for the last card). */
function gapKey(key: string, where: 'before' | 'after'): string | null {
  if (where === 'before') return key
  const i = editor.items.findIndex((item) => item.key === key)
  return editor.items[i + 1]?.key ?? null
}
function insertAt(key: string, where: 'before' | 'after') {
  if (!editor.addItemAt(gapKey(key, where))) emit('too-many')
}
function pasteAt(key: string, where: 'before' | 'after') {
  if (!editor.pasteAt(gapKey(key, where))) emit('too-many')
}

defineExpose({ focusItem, scrollToKey })
</script>

<template>
  <div
    ref="list"
    class="item-list"
    role="list"
    aria-label="Items"
    :class="{ 'drag-active': drag.active }"
    :style="{ '--item-indent': `${INDENT_PX}px` }"
  >
    <ItemCard
      v-for="(item, index) in editor.items"
      :key="item.key"
      :ref="(el) => setCard(item.key, el)"
      :item="item"
      :label="labels[index]!"
      :selected="editor.selectedSet.has(item.key)"
      :dragging="draggingSet.has(item.key)"
      :fresh="editor.freshKeys.has(item.key)"
      :can-paste="editor.clipboard.length > 0"
      :last="index === editor.items.length - 1"
      @select="onSelect(item.key, $event)"
      @update="editor.updateItem(item.key, $event)"
      @time-valid="editor.setTimeValid(item.key, $event)"
      @handle-down="onHandleDown(item.key, $event)"
      @editing="editor.clearSelection()"
      @insert="insertAt(item.key, $event)"
      @paste="pasteAt(item.key, $event)"
    />
    <div
      v-if="indicator"
      class="drop-indicator"
      :class="{ blocked: !indicator.allowed }"
      :style="{ transform: `translateY(${indicator.top}px)`, left: `${indicator.left}px` }"
      aria-hidden="true"
    >
      <span class="dot" />
    </div>
    <Teleport to="body">
      <div
        v-if="drag.active"
        class="drag-ghost"
        :class="{ blocked: drag.projection && !drag.projection.allowed }"
        :style="{ transform: `translate(${drag.clientX + 14}px, ${drag.clientY + 10}px)` }"
        aria-hidden="true"
      >
        {{ ghostLabel }}
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.item-list {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-8);
}
.drag-active {
  user-select: none;
}
.drop-indicator {
  position: absolute;
  top: 0;
  right: 0;
  height: 3px;
  border-radius: 2px;
  background: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
  pointer-events: none;
  transition:
    transform 80ms linear,
    left var(--duration-fast) var(--ease-standard);
  will-change: transform;
}
.drop-indicator .dot {
  position: absolute;
  top: -4px;
  left: -5px;
  width: 11px;
  height: 11px;
  border: 3px solid var(--color-primary);
  border-radius: 50%;
  background: var(--color-surface);
}
.drop-indicator.blocked {
  background: var(--color-danger);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 20%, transparent);
}
.drop-indicator.blocked .dot {
  border-color: var(--color-danger);
}
.drag-ghost {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-toast);
  max-width: 280px;
  padding: var(--space-2) var(--space-3);
  overflow: hidden;
  border-radius: var(--radius-md);
  background: var(--color-gray-900);
  color: var(--color-text-inverse);
  font-size: var(--font-size-sm);
  white-space: nowrap;
  text-overflow: ellipsis;
  box-shadow: var(--shadow-lg);
  pointer-events: none;
  will-change: transform;
}
.drag-ghost.blocked {
  background: var(--color-danger);
}
</style>

<style>
body.is-dragging,
body.is-dragging * {
  cursor: grabbing !important;
}
</style>
