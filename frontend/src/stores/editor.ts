import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type { LapSource } from '@/api/community'
import type { Lap, Visibility } from '@/api/laps'
import { createHistory } from '@/lib/history'
import {
  copyBlocks,
  createItem,
  expandSelection,
  indent,
  indexOfKey,
  insertAfter,
  insertAtGap,
  MAX_ITEMS,
  moveBlocks,
  normalize,
  outdent,
  pasteAfter,
  removeWithPromotion,
  selectRange,
  type DropProjection,
  withNewKeys,
  type EditorItem,
} from '@/lib/itemTree'

/** What the editor saves and what undo/redo and the local backup restore (M0005-19, M0005-22). */
export interface Snapshot {
  title: string
  items: EditorItem[]
}

export type ImportMode = 'append' | 'replace'

function serialize(s: Snapshot): string {
  return JSON.stringify([s.title, s.items])
}

/**
 * State of the lap editor (M0005). Tree changes go through the pure functions in `lib/itemTree` and are
 * recorded for undo. Nothing is sent to the server until Save (M0005-21).
 */
export const useEditorStore = defineStore('editor', () => {
  const lapId = ref<number | null>(null)
  const version = ref(0)
  const visibility = ref<Visibility>('PRIVATE')
  /** FIX-C0002-01: the original of a downloaded lap. */
  const source = ref<LapSource | null>(null)
  /** FIX-M0005-09: saved changes that the published copy does not have yet. */
  const hasUnpublishedChanges = ref(false)
  const title = ref('')
  const items = shallowRef<EditorItem[]>([])
  const savedState = ref(serialize({ title: '', items: [] }))
  const selection = ref<string[]>([])
  const anchorKey = ref<string | null>(null)
  /** Keys whose time input holds text that is not a valid time (M0005-13). */
  const invalidTimes = ref<string[]>([])
  /** Keys added by the last change, so their cards can animate in. */
  const freshKeys = shallowRef<ReadonlySet<string>>(new Set())
  /** Item whose content should get focus once its card is on screen (e.g. right after "Add item"). */
  const focusRequest = ref<string | null>(null)
  /** App-wide clipboard: survives switching laps, so items can be pasted into another lap (M0005-17). */
  const clipboard = shallowRef<EditorItem[]>([])

  /**
   * Set by the editor screen: asks "Save / Discard / Cancel" when there are unsaved changes and resolves
   * true when it is fine to leave (M0005-21). Used by actions outside the router, such as signing out.
   */
  let leaveGuard: (() => Promise<boolean>) | null = null
  /** Lets the next navigation skip the unsaved-changes question (the lap was deleted, or already answered). */
  const skipLeaveGuard = ref(false)
  /** Set when a new lap moves to its own address after the first save: the next screen keeps this state. */
  const keepOnNextMount = ref(false)

  const history = createHistory<Snapshot>()
  const historyTick = ref(0)

  const isNew = computed(() => lapId.value === null)
  const dirty = computed(() => serialize(snapshot()) !== savedState.value)
  const selectedSet = computed(() => new Set(selection.value))
  const canUndo = computed(() => historyTick.value >= 0 && history.canUndo)
  const canRedo = computed(() => historyTick.value >= 0 && history.canRedo)
  const isFull = computed(() => items.value.length >= MAX_ITEMS)

  function snapshot(): Snapshot {
    return { title: title.value, items: items.value }
  }

  function apply(s: Snapshot) {
    title.value = s.title
    items.value = s.items
    const keys = new Set(s.items.map((i) => i.key))
    selection.value = selection.value.filter((k) => keys.has(k))
    invalidTimes.value = invalidTimes.value.filter((k) => keys.has(k))
  }

  /** Records an undo point and applies the change. `group` merges quick edits of one field. */
  function change(next: Snapshot, group?: string) {
    history.record(snapshot(), group)
    historyTick.value++
    const before = new Set(items.value.map((i) => i.key))
    freshKeys.value = new Set(next.items.filter((i) => !before.has(i.key)).map((i) => i.key))
    apply(next)
  }

  // --- loading / saving ---

  function startNew() {
    lapId.value = null
    version.value = 0
    visibility.value = 'PRIVATE'
    source.value = null
    hasUnpublishedChanges.value = false
    load({ title: '', items: [] })
  }

  function loadLap(lap: Lap) {
    lapId.value = lap.id
    version.value = lap.version
    visibility.value = lap.visibility
    source.value = lap.source ?? null
    hasUnpublishedChanges.value = lap.hasUnpublishedChanges ?? false
    load({ title: lap.title, items: lap.items })
  }

  function load(s: Snapshot) {
    apply(s)
    savedState.value = serialize(s)
    selection.value = []
    anchorKey.value = null
    invalidTimes.value = []
    freshKeys.value = new Set()
    history.clear()
    historyTick.value++
  }

  /** After a successful save the server's copy (e.g. `New Lap` for an empty title) becomes the base. */
  function markSaved(lap: Lap) {
    const keepSelection = selection.value
    loadLap(lap)
    selection.value = keepSelection.filter((k) => lap.items.some((i) => i.key === k))
  }

  /** Puts back content from the local backup (M0005-22). It stays unsaved. */
  function restore(s: Snapshot, backupVersion: number) {
    version.value = backupVersion
    change({ title: s.title, items: s.items })
  }

  function setVisibility(v: Visibility) {
    visibility.value = v
    // Publishing copies the saved content; a private lap has no published copy to be behind.
    hasUnpublishedChanges.value = false
  }

  function setUnpublishedChanges(value: boolean) {
    hasUnpublishedChanges.value = value
  }

  // --- edits ---

  function setTitle(value: string) {
    if (value !== title.value) change({ title: value, items: items.value }, 'title')
  }

  function updateItem(key: string, patch: Partial<Omit<EditorItem, 'key' | 'parentKey'>>) {
    const index = indexOfKey(items.value, key)
    if (index === -1) return
    const field = Object.keys(patch).join(',')
    const next = items.value.slice()
    next[index] = { ...next[index]!, ...patch }
    change({ title: title.value, items: next }, `${field}:${key}`)
  }

  function setTimeValid(key: string, valid: boolean) {
    const has = invalidTimes.value.includes(key)
    if (valid && has) invalidTimes.value = invalidTimes.value.filter((k) => k !== key)
    else if (!valid && !has) invalidTimes.value = [...invalidTimes.value, key]
  }

  /** M0005-07: returns the new item's key, or null when the lap is full. */
  function addItem(): string | null {
    if (isFull.value) return null
    const after = selection.value.length > 0 ? lastSelectedInOrder() : null
    const item = createItem()
    change({ title: title.value, items: insertAfter(items.value, after, item) })
    selectOnly(item.key)
    focusRequest.value = item.key
    return item.key
  }

  /** Index of the gap before `key`; the end of the list for null. */
  function gapIndex(beforeKey: string | null): number {
    const i = beforeKey === null ? -1 : indexOfKey(items.value, beforeKey)
    return i === -1 ? items.value.length : i
  }

  /** FIX-M0005-15 / -16: a new item in the gap the user pointed at (before `beforeKey`, or at the end). */
  function addItemAt(beforeKey: string | null): string | null {
    if (isFull.value) return null
    const item = createItem()
    change({ title: title.value, items: insertAtGap(items.value, gapIndex(beforeKey), [item]) })
    selectOnly(item.key)
    focusRequest.value = item.key
    return item.key
  }

  /** FIX-M0005-15: paste the copied items into the gap the user pointed at. False when over 100 items. */
  function pasteAt(beforeKey: string | null): boolean {
    if (clipboard.value.length === 0) return true
    if (items.value.length + clipboard.value.length > MAX_ITEMS) return false
    const pasted = withNewKeys(normalize(clipboard.value))
    change({ title: title.value, items: insertAtGap(items.value, gapIndex(beforeKey), pasted) })
    selection.value = pasted.map((i) => i.key)
    anchorKey.value = selection.value[0] ?? null
    return true
  }

  function deleteSelected(): boolean {
    if (selection.value.length === 0) return false
    const first = indexOfKey(items.value, selection.value[0]!)
    const next = removeWithPromotion(items.value, selection.value)
    change({ title: title.value, items: next })
    const neighbor = next[Math.min(Math.max(first, 0), next.length - 1)]
    selection.value = neighbor ? [neighbor.key] : []
    anchorKey.value = neighbor?.key ?? null
    return true
  }

  function indentSelected() {
    if (selection.value.length === 0) return
    change({ title: title.value, items: indent(items.value, selection.value) })
  }

  function outdentSelected() {
    if (selection.value.length === 0) return
    change({ title: title.value, items: outdent(items.value, selection.value) })
  }

  function copySelected(): number {
    if (selection.value.length === 0) return 0
    clipboard.value = copyBlocks(items.value, selection.value)
    return clipboard.value.length
  }

  /** M0005-17: false when the lap would go over 100 items. */
  function paste(): boolean {
    if (clipboard.value.length === 0) return true
    if (items.value.length + clipboard.value.length > MAX_ITEMS) return false
    const after = selection.value.length > 0 ? lastSelectedInOrder() : null
    const { items: next, pastedKeys } = pasteAfter(items.value, after, clipboard.value)
    change({ title: title.value, items: next })
    selection.value = pastedKeys
    anchorKey.value = pastedKeys[0] ?? null
    return true
  }

  function drop(draggedKeys: string[], projection: DropProjection) {
    const next = moveBlocks(items.value, draggedKeys, projection)
    if (serialize({ title: '', items: next }) === serialize({ title: '', items: items.value })) return
    history.record(snapshot())
    historyTick.value++
    freshKeys.value = new Set()
    apply({ title: title.value, items: next })
  }

  /** M0005-08: false when appending would go over 100 items. */
  function importItems(imported: EditorItem[], mode: ImportMode): boolean {
    const next = mode === 'replace' ? imported : [...items.value, ...imported]
    if (next.length > MAX_ITEMS) return false
    change({ title: title.value, items: next })
    selection.value = []
    return true
  }

  function undo() {
    const previous = history.undo(snapshot())
    if (previous) {
      historyTick.value++
      freshKeys.value = new Set()
      apply(previous)
    }
  }

  function redo() {
    const next = history.redo(snapshot())
    if (next) {
      historyTick.value++
      freshKeys.value = new Set()
      apply(next)
    }
  }

  // --- selection (M0005-15) ---

  function lastSelectedInOrder(): string | null {
    const selected = selectedSet.value
    for (let i = items.value.length - 1; i >= 0; i--) {
      if (selected.has(items.value[i]!.key)) return items.value[i]!.key
    }
    return null
  }

  function selectOnly(key: string) {
    selection.value = [key]
    anchorKey.value = key
  }

  function select(key: string, mode: { range?: boolean; toggle?: boolean } = {}) {
    if (mode.range && anchorKey.value) {
      selection.value = selectRange(items.value, anchorKey.value, key)
    } else if (mode.toggle) {
      selection.value = selectedSet.value.has(key)
        ? selection.value.filter((k) => k !== key)
        : [...selection.value, key]
      anchorKey.value = key
    } else {
      selectOnly(key)
    }
  }

  function selectAll() {
    selection.value = items.value.map((i) => i.key)
    anchorKey.value = items.value[0]?.key ?? null
  }

  function clearSelection() {
    selection.value = []
    anchorKey.value = null
  }

  /** ↑/↓ moves the selection; with Shift it extends from the anchor (M0005-19). */
  function moveSelection(direction: -1 | 1, extend = false) {
    if (items.value.length === 0) return
    const current = selection.value.length > 0 ? selection.value.at(-1)! : null
    const index = current === null ? (direction === 1 ? -1 : items.value.length) : indexOfKey(items.value, current)
    const target = items.value[Math.min(Math.max(index + direction, 0), items.value.length - 1)]!
    if (extend && anchorKey.value) {
      selection.value = [...selectRange(items.value, anchorKey.value, target.key).filter((k) => k !== target.key), target.key]
    } else {
      selectOnly(target.key)
    }
  }

  /** Keys that move together when dragging `key`: the selection if `key` is in it, else its own block. */
  function dragKeysFor(key: string): string[] {
    const keys = selectedSet.value.has(key) ? selection.value : [key]
    return expandSelection(items.value, keys)
  }

  function registerLeaveGuard(guard: (() => Promise<boolean>) | null) {
    leaveGuard = guard
  }

  async function confirmLeave(): Promise<boolean> {
    return leaveGuard ? leaveGuard() : true
  }

  return {
    lapId,
    skipLeaveGuard,
    keepOnNextMount,
    registerLeaveGuard,
    confirmLeave,
    version,
    visibility,
    source,
    hasUnpublishedChanges,
    setUnpublishedChanges,
    title,
    items,
    selection,
    selectedSet,
    anchorKey,
    invalidTimes,
    freshKeys,
    focusRequest,
    clipboard,
    isNew,
    dirty,
    isFull,
    canUndo,
    canRedo,
    snapshot,
    startNew,
    loadLap,
    markSaved,
    restore,
    setVisibility,
    setTitle,
    updateItem,
    setTimeValid,
    addItem,
    deleteSelected,
    indentSelected,
    outdentSelected,
    copySelected,
    paste,
    pasteAt,
    addItemAt,
    drop,
    importItems,
    undo,
    redo,
    select,
    selectAll,
    clearSelection,
    moveSelection,
    dragKeysFor,
  }
})
