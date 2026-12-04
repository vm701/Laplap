import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEditorStore } from '../editor'
import { groupByLocalDate, recentRange } from '../laps'
import { numberLabels, type EditorItem } from '@/lib/itemTree'
import type { Lap } from '@/api/laps'

function lap(items: EditorItem[] = [], extra: Partial<Lap> = {}): Lap {
  return {
    id: 1,
    title: 'Lap',
    visibility: 'PRIVATE',
    publishedAt: null,
    contentUpdatedAt: '2026-11-29T01:00:00.000Z',
    createdAt: '2026-11-29T01:00:00.000Z',
    updatedAt: '2026-11-29T01:00:00.000Z',
    version: 0,
    likeCount: 0,
    commentCount: 0,
    downloadCount: 0,
    sourceLapId: null,
    source: null,
    hasUnpublishedChanges: false,
    items,
    ...extra,
  }
}

describe('editor store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('tracks unsaved changes against the last saved state (M0005-24)', () => {
    const editor = useEditorStore()
    editor.startNew()
    expect(editor.dirty).toBe(false)
    editor.setTitle('Hello')
    expect(editor.dirty).toBe(true)
    editor.setTitle('')
    expect(editor.dirty).toBe(false)
    editor.addItem()
    expect(editor.dirty).toBe(true)
    editor.markSaved(lap(editor.items, { title: 'New Lap', version: 1 }))
    expect(editor.dirty).toBe(false)
    expect(editor.title).toBe('New Lap')
  })

  it('adds after the selection and numbers automatically (M0005-07)', () => {
    const editor = useEditorStore()
    editor.startNew()
    const a = editor.addItem()!
    const b = editor.addItem()!
    editor.select(a)
    const c = editor.addItem()!
    expect(editor.items.map((i) => i.key)).toEqual([a, c, b])
    expect(editor.selection).toEqual([c])
  })

  it('undo and redo cover tree edits; typing in one field is one step (M0005-19)', () => {
    const editor = useEditorStore()
    editor.startNew()
    const a = editor.addItem()!
    editor.updateItem(a, { content: 'H' })
    editor.updateItem(a, { content: 'Hi' })
    editor.select(a)
    editor.deleteSelected()
    expect(editor.items).toHaveLength(0)
    editor.undo()
    expect(editor.items[0]!.content).toBe('Hi')
    editor.undo()
    expect(editor.items[0]!.content).toBe('')
    editor.redo()
    expect(editor.items[0]!.content).toBe('Hi')
  })

  it('copy and paste works across laps with the app clipboard (M0005-17)', () => {
    const editor = useEditorStore()
    editor.startNew()
    const a = editor.addItem()!
    editor.addItem()
    editor.select(a)
    editor.indentSelected() // nothing above a: stays top-level
    editor.selectAll()
    expect(editor.copySelected()).toBe(2)

    editor.loadLap(lap([]))
    expect(editor.paste()).toBe(true)
    expect(editor.items).toHaveLength(2)
    expect(editor.items[0]!.key).not.toBe(a)
  })

  it('refuses to go over 100 items (5.5)', () => {
    const editor = useEditorStore()
    editor.startNew()
    for (let i = 0; i < 100; i++) expect(editor.addItem()).not.toBeNull()
    expect(editor.addItem()).toBeNull()
    editor.select(editor.items[0]!.key)
    editor.copySelected()
    expect(editor.paste()).toBe(false)
    expect(editor.importItems([editor.items[0]!], 'append')).toBe(false)
    expect(editor.importItems([editor.items[0]!], 'replace')).toBe(true)
  })

  it('Tab / Shift+Tab and delete with promotion through the store', () => {
    const editor = useEditorStore()
    editor.startNew()
    const a = editor.addItem()!
    const b = editor.addItem()!
    editor.addItem()
    editor.select(b)
    editor.indentSelected()
    expect(numberLabels(editor.items)).toEqual(['1', '1-1', '2'])
    editor.select(a)
    editor.deleteSelected()
    expect(numberLabels(editor.items)).toEqual(['1', '2'])
  })

  it('moves and extends the selection with arrow keys', () => {
    const editor = useEditorStore()
    editor.startNew()
    const a = editor.addItem()!
    const b = editor.addItem()!
    const c = editor.addItem()!
    editor.clearSelection()
    editor.moveSelection(1)
    expect(editor.selection).toEqual([a])
    editor.moveSelection(1, true)
    editor.moveSelection(1, true)
    expect(editor.selection).toEqual([a, b, c])
    editor.moveSelection(-1)
    expect(editor.selection).toEqual([b])
  })
})

describe('sidebar date groups (SB-04, TZ-04)', () => {
  const originalTz = process.env.TZ
  afterEach(() => {
    process.env.TZ = originalTz
  })

  it('groups by local date, newest first', () => {
    process.env.TZ = 'Asia/Seoul'
    const groups = groupByLocalDate([
      { id: 3, createdAt: '2026-11-29T16:00:00.000Z' }, // Nov 30 01:00 KST
      { id: 2, createdAt: '2026-11-29T01:00:00.000Z' }, // Nov 29 10:00 KST
      { id: 1, createdAt: '2026-11-28T16:00:00.000Z' }, // Nov 29 01:00 KST
    ])
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Nov 30', [3]],
      ['Nov 29', [2, 1]],
    ])
  })

  it('the recent range covers 7 local days up to the end of today', () => {
    const { from, to } = recentRange(7, new Date(2026, 10, 29, 15, 30))
    expect(new Date(from)).toEqual(new Date(2026, 10, 23))
    expect(new Date(to)).toEqual(new Date(2026, 10, 30))
  })
})
