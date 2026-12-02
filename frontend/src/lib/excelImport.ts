/**
 * Excel / CSV import of lap items (M0005-08, D-09). Files are parsed in the browser; nothing is sent to
 * the server until the lap is saved. This module turns spreadsheet rows into editor items, or into a list
 * of row errors when the file is not valid (nothing is imported then).
 *
 * Columns: number, content, time, background_color (optional), text_color (optional).
 *   number  `1`, `2`, `2-1`, `2-2` (two levels at most)
 *   time    `HH:MM:SS` (00:00:00–99:59:59)
 *   colors  `#RRGGBB`
 */
import { charCount, MAX_CONTENT, MAX_ITEMS, newKey, type EditorItem } from './itemTree'
import { formatDuration, MAX_DURATION_SEC, parseDuration } from '@/utils/time'

export const IMPORT_MAX_BYTES = 1024 * 1024
export const IMPORT_MAX_ROWS = MAX_ITEMS
export const IMPORT_COLUMNS = ['number', 'content', 'time', 'background_color', 'text_color'] as const
const REQUIRED_COLUMNS = ['number', 'content', 'time'] as const

export type CellValue = string | number | boolean | Date | null | undefined

export interface ImportError {
  /** Spreadsheet row number (the header is row 1); 0 for problems with the whole file. */
  row: number
  reason: string
}

export type ImportResult = { ok: true; items: EditorItem[] } | { ok: false; errors: ImportError[] }

/** Excel's day 0 for date/time cells (1899-12-30, UTC). */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30)

function text(value: CellValue): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  return String(value).trim()
}

/**
 * The time cell as seconds. Excel may turn `00:10:00` into a time value: a fraction of a day (number)
 * or a Date counted from 1899-12-30. Text must be `HH:MM:SS` (a 1-digit hour is accepted too).
 */
function timeOf(value: CellValue): number | null {
  if (value instanceof Date) {
    const seconds = Math.round((value.getTime() - EXCEL_EPOCH_MS) / 1000)
    return seconds >= 0 && seconds <= MAX_DURATION_SEC ? seconds : null
  }
  if (typeof value === 'number') {
    const seconds = Math.round(value * 86400)
    return value >= 0 && seconds <= MAX_DURATION_SEC ? seconds : null
  }
  const raw = text(value)
  return parseDuration(/^\d:/.test(raw) ? `0${raw}` : raw)
}

function colorOf(value: CellValue): string | null | undefined {
  const raw = text(value)
  if (raw === '') return null
  const match = /^#?([0-9a-f]{6})$/i.exec(raw)
  return match ? `#${match[1]!.toUpperCase()}` : undefined
}

function isEmptyRow(row: readonly CellValue[]): boolean {
  return row.every((cell) => text(cell) === '')
}

/**
 * Parses the rows of the first sheet (header first). Top-level items keep the order they appear in;
 * sub-items are placed under their parent in the order they appear. Numbers are recomputed afterwards.
 */
export function parseImportRows(rows: readonly (readonly CellValue[])[]): ImportResult {
  const errors: ImportError[] = []
  const header = (rows[0] ?? []).map((cell) => text(cell).replace(/^\uFEFF/, '').toLowerCase())
  const column = new Map<string, number>()
  header.forEach((name, index) => {
    if ((IMPORT_COLUMNS as readonly string[]).includes(name) && !column.has(name)) column.set(name, index)
  })
  const missing = REQUIRED_COLUMNS.filter((name) => !column.has(name))
  if (missing.length > 0) {
    return {
      ok: false,
      errors: [{ row: 1, reason: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.` }],
    }
  }

  const dataRows = rows
    .map((cells, index) => ({ cells, rowNumber: index + 1 }))
    .slice(1)
    .filter((r) => !isEmptyRow(r.cells))
  if (dataRows.length === 0) {
    return { ok: false, errors: [{ row: 0, reason: 'The file has no items.' }] }
  }
  if (dataRows.length > IMPORT_MAX_ROWS) {
    return {
      ok: false,
      errors: [{ row: 0, reason: `A file can have up to ${IMPORT_MAX_ROWS} rows (this one has ${dataRows.length}).` }],
    }
  }

  const cell = (cells: readonly CellValue[], name: string): CellValue => {
    const index = column.get(name)
    return index === undefined ? undefined : cells[index]
  }

  interface Parsed {
    number: string
    parentNumber: string | null
    item: EditorItem
  }
  const parsed: Parsed[] = []
  const topNumbers = new Set<string>()
  const seenNumbers = new Set<string>()

  for (const { cells, rowNumber } of dataRows) {
    const rowErrors: string[] = []
    const number = text(cell(cells, 'number')).replace(/\.$/, '')
    let parentNumber: string | null = null
    if (number === '') {
      rowErrors.push('Number is empty.')
    } else if (/^\d+$/.test(number)) {
      topNumbers.add(number)
    } else if (/^\d+-\d+$/.test(number)) {
      parentNumber = number.split('-')[0]!
      if (!topNumbers.has(parentNumber)) {
        rowErrors.push(`Parent number "${parentNumber}" not found above this row.`)
      }
    } else if (/^\d+(-\d+){2,}$/.test(number)) {
      rowErrors.push(`Number "${number}" is too deep: items can have only two levels (like 2-1).`)
    } else {
      rowErrors.push(`Number "${number}" is invalid. Use 1, 2, 2-1 …`)
    }
    if (number !== '' && seenNumbers.has(number)) rowErrors.push(`Number "${number}" appears twice.`)
    seenNumbers.add(number)

    const content = text(cell(cells, 'content'))
    if (charCount(content) > MAX_CONTENT) {
      rowErrors.push(`Content is longer than ${MAX_CONTENT} characters.`)
    }

    const rawTime = cell(cells, 'time')
    const durationSec = timeOf(rawTime)
    if (durationSec === null) {
      const shown = text(rawTime)
      rowErrors.push(
        shown === ''
          ? 'Time is empty. Use HH:MM:SS.'
          : `Time "${shown}" is invalid. Use HH:MM:SS (00:00:00–99:59:59).`,
      )
    }

    const bgColor = colorOf(cell(cells, 'background_color'))
    if (bgColor === undefined) rowErrors.push('background_color must look like #RRGGBB.')
    const textColor = colorOf(cell(cells, 'text_color'))
    if (textColor === undefined) rowErrors.push('text_color must look like #RRGGBB.')

    if (rowErrors.length > 0) {
      rowErrors.forEach((reason) => errors.push({ row: rowNumber, reason }))
      continue
    }
    parsed.push({
      number,
      parentNumber,
      item: {
        key: newKey(),
        parentKey: null,
        content,
        durationSec: durationSec!,
        bgColor: bgColor ?? null,
        textColor: textColor ?? null,
      },
    })
  }
  if (errors.length > 0) return { ok: false, errors }

  const keyOfTop = new Map(parsed.filter((p) => p.parentNumber === null).map((p) => [p.number, p.item.key]))
  const items: EditorItem[] = []
  for (const top of parsed.filter((p) => p.parentNumber === null)) {
    items.push(top.item)
    for (const child of parsed.filter((p) => p.parentNumber === top.number)) {
      items.push({ ...child.item, parentKey: keyOfTop.get(top.number)! })
    }
  }
  return { ok: true, items }
}

/** CSV text → rows (papaparse). */
export async function parseCsv(textContent: string): Promise<string[][]> {
  const { default: Papa } = await import('papaparse')
  const result = Papa.parse<string[]>(textContent, { skipEmptyLines: 'greedy' })
  return result.data
}

/** Reads a user-picked `.xlsx` or `.csv` file into rows. Throws an Error with a user-facing message. */
export async function readSpreadsheet(file: File): Promise<CellValue[][]> {
  if (file.size > IMPORT_MAX_BYTES) throw new Error('The file is larger than 1 MB.')
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv')) return parseCsv(await file.text())
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser')
    try {
      return (await readSheet(file)) as CellValue[][]
    } catch {
      throw new Error('This file could not be read. Save it as .xlsx or .csv and try again.')
    }
  }
  throw new Error('Choose an .xlsx or .csv file.')
}

/** Rows of the downloadable template (M0005-09). */
export function templateRows(): string[][] {
  return [
    [...IMPORT_COLUMNS],
    ['1', '1-minute self introduction', '00:01:00', '', ''],
    ['2', 'Questions', '00:10:00', '#E3F2FF', '#14151C'],
    ['2-1', 'Why this company?', '00:02:00', '', ''],
    ['2-2', 'Biggest challenge', '00:03:00', '', ''],
    ['3', 'Wrap up', formatDuration(30), '', ''],
  ]
}

/** Downloads the template as `laplap-template.xlsx`. Time cells are text so Excel keeps `HH:MM:SS`. */
export async function downloadTemplate(): Promise<void> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const rows = templateRows().map((row, index) =>
    row.map((value) => ({ value, type: String, fontWeight: index === 0 ? ('bold' as const) : undefined })),
  )
  await writeXlsxFile(rows, {
    columns: [{ width: 10 }, { width: 40 }, { width: 12 }, { width: 18 }, { width: 14 }],
  }).toFile('laplap-template.xlsx')
}
