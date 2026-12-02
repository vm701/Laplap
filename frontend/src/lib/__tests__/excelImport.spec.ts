import { describe, expect, it } from 'vitest'
import { numberLabels } from '../itemTree'
import { parseCsv, parseImportRows, templateRows, type CellValue } from '../excelImport'

const HEADER = ['number', 'content', 'time', 'background_color', 'text_color']

function rows(...data: CellValue[][]): CellValue[][] {
  return [HEADER, ...data]
}

describe('parseImportRows (M0005-08)', () => {
  it('imports a two-level tree with colors', () => {
    const result = parseImportRows(
      rows(
        ['1', 'Intro', '00:01:00', '', ''],
        ['2', 'Questions', '00:10:00', 'e3f2ff', '#14151c'],
        ['2-1', 'Why us?', '00:02:00', null, null],
      ),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(numberLabels(result.items)).toEqual(['1', '2', '2-1'])
    expect(result.items[1]).toMatchObject({ durationSec: 600, bgColor: '#E3F2FF', textColor: '#14151C' })
    expect(result.items[2]!.parentKey).toBe(result.items[1]!.key)
  })

  it('places sub-items under their parent even when rows are out of order', () => {
    const result = parseImportRows(rows(['1', 'A', '00:00:10'], ['2', 'B', '00:00:10'], ['1-1', 'A1', '00:00:10']))
    expect(result.ok && result.items.map((i) => i.content)).toEqual(['A', 'A1', 'B'])
  })

  it('accepts Excel time values and a header in any column order', () => {
    const result = parseImportRows([
      ['Time', 'Number', 'Content'],
      [10 / 1440, 1, 'Ten minutes'],
      [new Date(Date.UTC(1899, 11, 31, 6, 0, 0)), 2, 'Thirty hours'],
      ['1:02:03', 3, 'One digit hour'],
    ])
    expect(result.ok && result.items.map((i) => i.durationSec)).toEqual([600, 30 * 3600, 3723])
  })

  it('lists every invalid row with a reason and imports nothing', () => {
    const result = parseImportRows(
      rows(
        ['1', 'ok', '00:01:00'],
        ['1-1-1', 'too deep', '00:01:00'],
        ['3-1', 'no parent', '00:01:00'],
        ['2', 'bad time', '1:2'],
        ['4', 'bad color', '00:00:01', 'blue'],
        ['', 'no number', '00:00:01'],
        ['1', 'duplicate', '00:00:01'],
        ['5', 'x'.repeat(501), '00:00:01'],
        ['6', 'too long', '100:00:00'],
      ),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    const byRow = (row: number) => result.errors.filter((e) => e.row === row).map((e) => e.reason)
    expect(byRow(3)[0]).toMatch(/too deep/)
    expect(byRow(4)[0]).toMatch(/Parent number "3" not found/)
    expect(byRow(5)[0]).toMatch(/Time "1:2" is invalid/)
    expect(byRow(6)[0]).toMatch(/background_color/)
    expect(byRow(7)[0]).toMatch(/Number is empty/)
    expect(byRow(8)[0]).toMatch(/appears twice/)
    expect(byRow(9)[0]).toMatch(/longer than 500/)
    expect(byRow(10)[0]).toMatch(/invalid/)
    expect(byRow(2)).toEqual([])
  })

  it('needs the required columns', () => {
    const result = parseImportRows([['number', 'content'], ['1', 'x']])
    expect(result).toEqual({ ok: false, errors: [{ row: 1, reason: 'Missing column: time.' }] })
  })

  it('allows at most 100 rows and skips empty rows', () => {
    const many = Array.from({ length: 101 }, (_, i) => [String(i + 1), 'x', '00:00:01'])
    const tooMany = parseImportRows(rows(...many))
    expect(tooMany.ok).toBe(false)
    const withBlank = parseImportRows(rows(['1', 'x', '00:00:01'], ['', '', ''], [null, null, null]))
    expect(withBlank.ok && withBlank.items).toHaveLength(1)
    expect(parseImportRows(rows()).ok).toBe(false)
  })

  it('the template imports cleanly', () => {
    const result = parseImportRows(templateRows())
    expect(result.ok && numberLabels(result.items)).toEqual(['1', '2', '2-1', '2-2', '3'])
  })

  it('parses CSV with a BOM, quotes and commas', async () => {
    const csv = '﻿number,content,time\r\n1,"Hello, world",00:00:30\r\n\r\n2,"Say ""hi""",00:01:00\r\n'
    const result = parseImportRows(await parseCsv(csv))
    expect(result.ok && result.items.map((i) => i.content)).toEqual(['Hello, world', 'Say "hi"'])
  })
})
