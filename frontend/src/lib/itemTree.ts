/**
 * Item tree operations of the lap editor (M0005-20). Pure functions only: no Vue, no DOM.
 *
 * A lap's items are kept as one flat array in pre-order (the Play order, M0006-04):
 *
 *   1. Intro          { key: a, parentKey: null }
 *   2. Questions      { key: b, parentKey: null }
 *   2-1. Strengths    { key: c, parentKey: b }
 *   2-2. Weaknesses   { key: d, parentKey: b }
 *   3. Wrap up        { key: e, parentKey: null }
 *
 * Invariants (checked by `isValidTree`):
 * - depth is at most 2: an item with `parentKey` is a sub-item and never has sub-items itself (M0005-12);
 * - sub-items come right after their parent (or a sibling), so a parent and its sub-items form one block.
 *
 * Every function returns a new array and never mutates its input, which keeps undo/redo cheap.
 */

export interface EditorItem {
  /** Client-generated UUID, stable across saves (M0005-23). */
  key: string
  parentKey: string | null
  content: string
  durationSec: number
  bgColor: string | null
  textColor: string | null
}

/** 5.5: at most 100 items per lap, sub-items included. */
export const MAX_ITEMS = 100
export const MAX_CONTENT = 500
export const MAX_DEPTH = 2
export const TOO_MANY_ITEMS_MESSAGE = 'A lap can have up to 100 items.'

export type Depth = 1 | 2

export function depthOf(item: EditorItem): Depth {
  return item.parentKey === null ? 1 : 2
}

export function newKey(): string {
  return crypto.randomUUID()
}

export function createItem(fields: Partial<EditorItem> = {}): EditorItem {
  return {
    key: newKey(),
    parentKey: null,
    content: '',
    durationSec: 0,
    bgColor: null,
    textColor: null,
    ...fields,
  }
}

/** M0005-11: `1`, `2`, `2-1`, `2-2`, `3` … recomputed from order and hierarchy. */
export function numberLabels(items: readonly EditorItem[]): string[] {
  const labels: string[] = []
  let top = 0
  let sub = 0
  for (const item of items) {
    if (item.parentKey === null) {
      top++
      sub = 0
      labels.push(String(top))
    } else {
      sub++
      labels.push(`${Math.max(top, 1)}-${sub}`)
    }
  }
  return labels
}

/**
 * Re-establishes the invariants after an edit: every sub-item belongs to the closest top-level item
 * above it, and a sub-item with nothing above it becomes a top-level item.
 */
export function normalize(items: readonly EditorItem[]): EditorItem[] {
  let currentTop: string | null = null
  return items.map((item) => {
    if (item.parentKey === null) {
      currentTop = item.key
      return item
    }
    const parentKey = currentTop
    return parentKey === item.parentKey ? item : { ...item, parentKey }
  })
}

export function isValidTree(items: readonly EditorItem[]): boolean {
  const keys = new Set<string>()
  let currentTop: string | null = null
  for (const item of items) {
    if (keys.has(item.key)) return false
    keys.add(item.key)
    if (item.parentKey === null) currentTop = item.key
    else if (item.parentKey !== currentTop) return false
  }
  return true
}

export function indexOfKey(items: readonly EditorItem[], key: string): number {
  return items.findIndex((i) => i.key === key)
}

/** `[start, end)` of the block that starts at `index`: a top-level item with its sub-items, or one sub-item. */
export function blockRange(items: readonly EditorItem[], index: number): [number, number] {
  const item = items[index]
  if (!item) return [index, index]
  let end = index + 1
  if (item.parentKey === null) {
    while (end < items.length && items[end]!.parentKey === item.key) end++
  }
  return [index, end]
}

export function hasChildren(items: readonly EditorItem[], key: string): boolean {
  return items.some((i) => i.parentKey === key)
}

/**
 * The selection grown so that a selected parent always brings its sub-items (M0005-16, M0005-17),
 * returned in list order.
 */
export function expandSelection(items: readonly EditorItem[], keys: Iterable<string>): string[] {
  const selected = new Set(keys)
  return items
    .filter((i) => selected.has(i.key) || (i.parentKey !== null && selected.has(i.parentKey)))
    .map((i) => i.key)
}

/** Keys from `anchorKey` to `key`, inclusive, in list order (Shift+click, M0005-15). */
export function selectRange(items: readonly EditorItem[], anchorKey: string, key: string): string[] {
  const a = indexOfKey(items, anchorKey)
  const b = indexOfKey(items, key)
  if (a === -1 || b === -1) return b === -1 ? [] : [key]
  const [from, to] = a <= b ? [a, b] : [b, a]
  return items.slice(from, to + 1).map((i) => i.key)
}

/**
 * M0005-07: adds `item` right after the item `afterKey` at the same depth, or at the end.
 * After a top-level item, the new item goes after that item's sub-items so that it stays top-level.
 */
export function insertAfter(
  items: readonly EditorItem[],
  afterKey: string | null,
  item: EditorItem,
): EditorItem[] {
  const index = afterKey === null ? -1 : indexOfKey(items, afterKey)
  if (index === -1) return [...items, { ...item, parentKey: null }]
  const after = items[index]!
  if (after.parentKey === null) {
    const [, end] = blockRange(items, index)
    return [...items.slice(0, end), { ...item, parentKey: null }, ...items.slice(end)]
  }
  return [
    ...items.slice(0, index + 1),
    { ...item, parentKey: after.parentKey },
    ...items.slice(index + 1),
  ]
}

/**
 * M0005-18, D-07: removes the items. Sub-items of a removed parent are not removed: they move up one
 * level and take the parent's place (deleting `3` turns `3-1`, `3-2` into `3`, `4`).
 */
export function removeWithPromotion(
  items: readonly EditorItem[],
  keys: Iterable<string>,
): EditorItem[] {
  const removed = new Set(keys)
  return items
    .filter((i) => !removed.has(i.key))
    .map((i) => (i.parentKey !== null && removed.has(i.parentKey) ? { ...i, parentKey: null } : i))
}

/** Indent (Tab, M0005-19): a top-level item without sub-items becomes a sub-item of the item above. */
export function indent(items: readonly EditorItem[], keys: Iterable<string>): EditorItem[] {
  const targets = new Set(keys)
  const result = items.slice()
  let currentTop: string | null = null
  for (let i = 0; i < result.length; i++) {
    const item = result[i]!
    if (item.parentKey !== null) continue
    if (targets.has(item.key) && currentTop !== null && !hasChildren(result, item.key)) {
      result[i] = { ...item, parentKey: currentTop }
      continue
    }
    currentTop = item.key
  }
  return normalize(result)
}

/**
 * Outdent (Shift+Tab, M0005-19): a sub-item becomes a top-level item in place. Like a bulleted list,
 * its following siblings become its sub-items, so nothing jumps around.
 */
export function outdent(items: readonly EditorItem[], keys: Iterable<string>): EditorItem[] {
  const targets = new Set(keys)
  const result = items.map((i) => (i.parentKey !== null && targets.has(i.key) ? { ...i, parentKey: null } : i))
  return normalize(result)
}

/**
 * Copies the selection with its sub-items (M0005-17). A sub-item copied without its parent becomes a
 * top-level item of the clipboard. Keys are kept; `pasteAfter` gives the pasted items new ones.
 */
export function copyBlocks(items: readonly EditorItem[], keys: Iterable<string>): EditorItem[] {
  const expanded = new Set(expandSelection(items, keys))
  const copied = items.filter((i) => expanded.has(i.key))
  return copied.map((i) =>
    i.parentKey !== null && !expanded.has(i.parentKey) ? { ...i, parentKey: null } : { ...i },
  )
}

/** Gives every item a new key, keeping the parent links between them. */
export function withNewKeys(items: readonly EditorItem[]): EditorItem[] {
  const map = new Map(items.map((i) => [i.key, newKey()]))
  return items.map((i) => ({
    ...i,
    key: map.get(i.key)!,
    parentKey: i.parentKey === null ? null : (map.get(i.parentKey) ?? null),
  }))
}

/**
 * M0005-17: pastes clipboard items (with new keys) after `afterKey`, or at the end.
 * After a sub-item, pasted single items join the same parent; pasted blocks that have sub-items go after
 * the parent's block instead, because they cannot be nested (depth ≤ 2).
 */
export function pasteAfter(
  items: readonly EditorItem[],
  afterKey: string | null,
  clipboard: readonly EditorItem[],
): { items: EditorItem[]; pastedKeys: string[] } {
  const pasted = withNewKeys(normalize(clipboard))
  const pastedKeys = pasted.map((i) => i.key)
  if (pasted.length === 0) return { items: items.slice(), pastedKeys }

  const index = afterKey === null ? -1 : indexOfKey(items, afterKey)
  if (index === -1) return { items: normalize([...items, ...pasted]), pastedKeys }

  const after = items[index]!
  const pastedHasBlocks = pasted.some((i) => i.parentKey !== null)
  if (after.parentKey !== null && !pastedHasBlocks) {
    const asChildren = pasted.map((i) => ({ ...i, parentKey: after.parentKey }))
    return {
      items: [...items.slice(0, index + 1), ...asChildren, ...items.slice(index + 1)],
      pastedKeys,
    }
  }
  const topIndex = after.parentKey === null ? index : indexOfKey(items, after.parentKey)
  const [, end] = blockRange(items, topIndex)
  return { items: normalize([...items.slice(0, end), ...pasted, ...items.slice(end)]), pastedKeys }
}

/**
 * FIX-M0005-15: puts `added` (fresh keys, already normalized) into the gap before `items[gap]`
 * (`gap === items.length` is the end). In a gap between sub-items, plain items become sub-items of that
 * block; blocks that have sub-items of their own cannot go two levels deep, so they land after the block.
 */
export function insertAtGap(
  items: readonly EditorItem[],
  gap: number,
  added: readonly EditorItem[],
): EditorItem[] {
  const at = Math.max(0, Math.min(gap, items.length))
  const next = items[at]
  if (next && next.parentKey !== null) {
    if (!added.some((i) => i.parentKey !== null)) {
      const asChildren = added.map((i) => ({ ...i, parentKey: next.parentKey }))
      return [...items.slice(0, at), ...asChildren, ...items.slice(at)]
    }
    const [, end] = blockRange(items, indexOfKey(items, next.parentKey))
    return normalize([...items.slice(0, end), ...added, ...items.slice(end)])
  }
  return normalize([...items.slice(0, at), ...added, ...items.slice(at)])
}

export interface DropProjection {
  /** Insert position in the list without the dragged items. */
  index: number
  depth: Depth
  parentKey: string | null
  /** False when the position would break the depth limit (shown as a red marker, M0005-16). */
  allowed: boolean
}

/**
 * M0005-16: where dragged items would land. `index` is the insert position among the items that are not
 * dragged; `desiredDepth` comes from the horizontal pointer offset (drag right → sub-item).
 *
 * The depth is clamped to what the neighbors allow: never deeper than 2, never top-level right before a
 * sub-item (that sub-item would lose its parent), and a block that has sub-items can only stay top-level.
 */
export function projectDrop(
  items: readonly EditorItem[],
  draggedKeys: readonly string[],
  index: number,
  desiredDepth: number,
): DropProjection {
  const dragged = new Set(expandSelection(items, draggedKeys))
  const rest = items.filter((i) => !dragged.has(i.key))
  const at = Math.max(0, Math.min(index, rest.length))
  const prev = rest[at - 1]
  const next = rest[at]

  const maxDepth: Depth = prev ? 2 : 1
  const minDepth: Depth = next ? depthOf(next) : 1
  let depth: Depth = desiredDepth >= 2 ? 2 : 1
  if (depth > maxDepth) depth = maxDepth
  if (depth < minDepth) depth = minDepth

  const draggedHasBlocks = items.some(
    (i) => dragged.has(i.key) && i.parentKey !== null && dragged.has(i.parentKey),
  )
  const allowed = depth === 1 || (!draggedHasBlocks && minDepth <= maxDepth)
  const parentKey = depth === 2 && prev ? (prev.parentKey ?? prev.key) : null
  return { index: at, depth, parentKey, allowed }
}

/** Applies a drop from `projectDrop`. Returns the items unchanged when the drop is not allowed. */
export function moveBlocks(
  items: readonly EditorItem[],
  draggedKeys: readonly string[],
  projection: DropProjection,
): EditorItem[] {
  if (!projection.allowed) return items.slice()
  const dragged = new Set(expandSelection(items, draggedKeys))
  const moving = items.filter((i) => dragged.has(i.key))
  const rest = items.filter((i) => !dragged.has(i.key))
  const placed = moving.map((i) => {
    const isRoot = i.parentKey === null || !dragged.has(i.parentKey)
    if (!isRoot) return i
    return { ...i, parentKey: projection.depth === 2 ? projection.parentKey : null }
  })
  return normalize([...rest.slice(0, projection.index), ...placed, ...rest.slice(projection.index)])
}

/** Body of the item list for `POST/PUT /api/laps` (M0005-23). */
export function toPayload(items: readonly EditorItem[]) {
  return items.map((i) => ({
    key: i.key,
    parentKey: i.parentKey,
    content: i.content,
    durationSec: i.durationSec,
    bgColor: i.bgColor,
    textColor: i.textColor,
  }))
}

/** Characters as people count them (code points), like the server and the DB (5.5). */
export function charCount(text: string): number {
  return [...text].length
}
