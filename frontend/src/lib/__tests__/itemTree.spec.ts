import { describe, expect, it } from 'vitest'
import {
  copyBlocks,
  createItem,
  expandSelection,
  indent,
  insertAfter,
  insertAtGap,
  isValidTree,
  moveBlocks,
  numberLabels,
  outdent,
  pasteAfter,
  projectDrop,
  removeWithPromotion,
  selectRange,
  type EditorItem,
} from '../itemTree'

/**
 * Builds items from an outline: `['a', 'b', ' b1', ' b2', 'c']` — a leading space marks a sub-item.
 * Keys are the names, so tests can read the result with `outline()`.
 */
function tree(lines: string[]): EditorItem[] {
  let top: string | null = null
  return lines.map((line) => {
    const key = line.trim()
    if (line.startsWith(' ')) return createItem({ key, parentKey: top, content: key })
    top = key
    return createItem({ key, content: key })
  })
}

function outline(items: EditorItem[]): string[] {
  expect(isValidTree(items)).toBe(true)
  return items.map((i) => (i.parentKey ? ` ${i.key}` : i.key))
}

describe('numberLabels (M0005-11)', () => {
  it('numbers by order and hierarchy', () => {
    expect(numberLabels(tree(['a', 'b', 'c', ' c1', ' c2', 'd']))).toEqual([
      '1',
      '2',
      '3',
      '3-1',
      '3-2',
      '4',
    ])
  })
  it('restarts sub numbers under each parent', () => {
    expect(numberLabels(tree(['a', ' a1', 'b', ' b1']))).toEqual(['1', '1-1', '2', '2-1'])
  })
})

describe('insertAfter (M0005-07)', () => {
  const items = tree(['a', 'b', ' b1', ' b2', 'c'])
  it('appends at the end without a selection', () => {
    expect(outline(insertAfter(items, null, createItem({ key: 'n' })))).toEqual([
      'a', 'b', ' b1', ' b2', 'c', 'n',
    ])
  })
  it('after a top-level item goes after its sub-items, at the same depth', () => {
    expect(outline(insertAfter(items, 'b', createItem({ key: 'n' })))).toEqual([
      'a', 'b', ' b1', ' b2', 'n', 'c',
    ])
  })
  it('after a sub-item becomes a sibling sub-item', () => {
    expect(outline(insertAfter(items, 'b1', createItem({ key: 'n' })))).toEqual([
      'a', 'b', ' b1', ' n', ' b2', 'c',
    ])
  })
})

describe('removeWithPromotion (M0005-18, D-07)', () => {
  it('moves the sub-items of a deleted item up one level', () => {
    const items = tree(['a', 'b', 'c', ' c1', ' c2', 'd'])
    const result = removeWithPromotion(items, ['c'])
    expect(outline(result)).toEqual(['a', 'b', 'c1', 'c2', 'd'])
    expect(numberLabels(result)).toEqual(['1', '2', '3', '4', '5'])
  })
  it('deletes a sub-item and keeps its siblings', () => {
    expect(outline(removeWithPromotion(tree(['a', ' a1', ' a2']), ['a1']))).toEqual(['a', ' a2'])
  })
  it('deletes several at once', () => {
    expect(outline(removeWithPromotion(tree(['a', ' a1', 'b', ' b1']), ['a', 'b1']))).toEqual([
      'a1',
      'b',
    ])
  })
})

describe('indent / outdent (M0005-19)', () => {
  it('indent makes an item a sub-item of the item above', () => {
    expect(outline(indent(tree(['a', 'b', 'c']), ['b']))).toEqual(['a', ' b', 'c'])
    expect(outline(indent(tree(['a', ' a1', 'b']), ['b']))).toEqual(['a', ' a1', ' b'])
  })
  it('never goes deeper than 2 levels (M0005-12)', () => {
    expect(outline(indent(tree(['a', ' a1']), ['a1']))).toEqual(['a', ' a1'])
    // b has sub-items, so it cannot become a sub-item.
    expect(outline(indent(tree(['a', 'b', ' b1']), ['b']))).toEqual(['a', 'b', ' b1'])
    // The first item has nothing above it.
    expect(outline(indent(tree(['a', 'b']), ['a']))).toEqual(['a', 'b'])
  })
  it('outdent turns a sub-item into a top-level item; following siblings follow it', () => {
    expect(outline(outdent(tree(['a', ' a1', ' a2', ' a3']), ['a2']))).toEqual([
      'a', ' a1', 'a2', ' a3',
    ])
    expect(outline(outdent(tree(['a', ' a1']), ['a1']))).toEqual(['a', 'a1'])
  })
})

describe('selection helpers (M0005-15)', () => {
  const items = tree(['a', 'b', ' b1', 'c'])
  it('expands a selected parent with its sub-items', () => {
    expect(expandSelection(items, ['b'])).toEqual(['b', 'b1'])
  })
  it('selects a range in list order', () => {
    expect(selectRange(items, 'c', 'b')).toEqual(['b', 'b1', 'c'])
  })
})

describe('copy / paste (M0005-17)', () => {
  const items = tree(['a', 'b', ' b1', ' b2', 'c'])
  it('copies sub-items with their parent and pastes with new keys', () => {
    const clip = copyBlocks(items, ['b'])
    expect(clip.map((i) => i.key)).toEqual(['b', 'b1', 'b2'])
    const { items: result, pastedKeys } = pasteAfter(items, 'c', clip)
    expect(result).toHaveLength(8)
    expect(isValidTree(result)).toBe(true)
    expect(numberLabels(result)).toEqual(['1', '2', '2-1', '2-2', '3', '4', '4-1', '4-2'])
    expect(pastedKeys).toHaveLength(3)
    expect(pastedKeys).not.toContain('b')
    expect(result.slice(5).map((i) => i.content)).toEqual(['b', 'b1', 'b2'])
  })
  it('a sub-item copied alone pastes as a top-level item at the end', () => {
    const clip = copyBlocks(items, ['b1'])
    const { items: result } = pasteAfter(items, null, clip)
    expect(numberLabels(result)).toEqual(['1', '2', '2-1', '2-2', '3', '4'])
  })
  it('single items pasted after a sub-item join the same parent', () => {
    const { items: result } = pasteAfter(items, 'b1', copyBlocks(items, ['a']))
    expect(numberLabels(result)).toEqual(['1', '2', '2-1', '2-2', '2-3', '3'])
    expect(result[3]!.content).toBe('a')
  })
  it('a block pasted after a sub-item goes after the parent block (depth ≤ 2)', () => {
    const { items: result } = pasteAfter(items, 'b1', copyBlocks(items, ['b']))
    expect(numberLabels(result)).toEqual(['1', '2', '2-1', '2-2', '3', '3-1', '3-2', '4'])
  })
  it('pasting into another lap works with the same clipboard', () => {
    const other = tree(['x'])
    const { items: result } = pasteAfter(other, 'x', copyBlocks(items, ['b']))
    expect(numberLabels(result)).toEqual(['1', '2', '2-1', '2-2'])
  })
})

describe('drag and drop projection (M0005-16)', () => {
  const items = tree(['a', 'b', ' b1', ' b2', 'c', 'd'])

  it('dragging right under an item makes a sub-item', () => {
    // Drag d between c and the end: rest = a b b1 b2 c, index 5 → after c.
    const p = projectDrop(items, ['d'], 5, 2)
    expect(p).toMatchObject({ depth: 2, parentKey: 'c', allowed: true })
    expect(outline(moveBlocks(items, ['d'], p))).toEqual(['a', 'b', ' b1', ' b2', 'c', ' d'])
  })
  it('between a parent and its sub-item the depth is forced to 2', () => {
    const p = projectDrop(items, ['d'], 2, 1)
    expect(p).toMatchObject({ depth: 2, parentKey: 'b', allowed: true })
    expect(outline(moveBlocks(items, ['d'], p))).toEqual(['a', 'b', ' d', ' b1', ' b2', 'c'])
  })
  it('the first position is always top-level', () => {
    expect(projectDrop(items, ['c'], 0, 2)).toMatchObject({ depth: 1, parentKey: null })
  })
  it('a parent moves with its sub-items', () => {
    const p = projectDrop(items, ['b'], 3, 1) // rest = a c d → after d
    expect(outline(moveBlocks(items, ['b'], p))).toEqual(['a', 'c', 'd', 'b', ' b1', ' b2'])
  })
  it('a block with sub-items can never become a sub-item (depth limit)', () => {
    const p = projectDrop(items, ['b'], 2, 2) // after c, dragged right
    expect(p.depth).toBe(2)
    expect(p.allowed).toBe(false)
    expect(moveBlocks(items, ['b'], p)).toEqual(items)
    // Between a parent and its sub-item there is no valid place for a block.
    const tight = tree(['a', ' a1', 'b', ' b1'])
    expect(projectDrop(tight, ['b'], 1, 1).allowed).toBe(false)
  })
  it('dragging a sub-item left makes it top-level', () => {
    const p = projectDrop(items, ['b2'], 4, 1) // rest = a b b1 c d → after c
    expect(outline(moveBlocks(items, ['b2'], p))).toEqual(['a', 'b', ' b1', 'c', 'b2', 'd'])
  })
  it('several selected items move together', () => {
    // rest = b b1 b2 c; index 1 sits between b and b1, so the drop is forced to depth 2.
    expect(projectDrop(items, ['a', 'd'], 1, 1).depth).toBe(2)
    const p2 = projectDrop(items, ['a', 'd'], 4, 1) // after c
    expect(outline(moveBlocks(items, ['a', 'd'], p2))).toEqual(['b', ' b1', ' b2', 'c', 'a', 'd'])
  })
})

describe('insertAtGap (FIX-M0005-15)', () => {
  const tree = () => {
    const a = createItem({ content: 'A' })
    const a1 = createItem({ content: 'A1', parentKey: a.key })
    const a2 = createItem({ content: 'A2', parentKey: a.key })
    const b = createItem({ content: 'B' })
    return [a, a1, a2, b]
  }
  const shape = (items: EditorItem[]) => items.map((i) => `${i.parentKey ? '-' : ''}${i.content}`)

  it('puts items at the start, in the middle and at the end', () => {
    const items = tree()
    expect(shape(insertAtGap(items, 0, [createItem({ content: 'X' })]))).toEqual(['X', 'A', '-A1', '-A2', 'B'])
    expect(shape(insertAtGap(items, 3, [createItem({ content: 'X' })]))).toEqual(['A', '-A1', '-A2', 'X', 'B'])
    expect(shape(insertAtGap(items, 4, [createItem({ content: 'X' })]))).toEqual(['A', '-A1', '-A2', 'B', 'X'])
  })

  it('between sub-items, plain items become sub-items of that block', () => {
    const items = tree()
    const next = insertAtGap(items, 2, [createItem({ content: 'X' }), createItem({ content: 'Y' })])
    expect(shape(next)).toEqual(['A', '-A1', '-X', '-Y', '-A2', 'B'])
    expect(isValidTree(next)).toBe(true)
  })

  it('a block with sub-items never goes two levels deep: it lands after the block', () => {
    const items = tree()
    const p = createItem({ content: 'P' })
    const p1 = createItem({ content: 'P1', parentKey: p.key })
    const next = insertAtGap(items, 2, [p, p1])
    expect(shape(next)).toEqual(['A', '-A1', '-A2', 'P', '-P1', 'B'])
    expect(isValidTree(next)).toBe(true)
  })
})
