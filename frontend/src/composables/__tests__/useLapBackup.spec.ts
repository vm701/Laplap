import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createItem } from '@/lib/itemTree'
import {
  backupDiffers,
  clearBackup,
  createDebouncedWriter,
  readBackup,
  writeBackup,
} from '../useLapBackup'

describe('local backup (M0005-22)', () => {
  beforeEach(() => localStorage.clear())

  it('writes, reads and clears per user and lap', () => {
    const items = [createItem({ content: 'A' })]
    writeBackup(1, 7, 3, { title: 'T', items })
    expect(readBackup(1, 7)).toMatchObject({ lapId: 7, version: 3, title: 'T', items })
    expect(readBackup(2, 7)).toBeNull()
    expect(readBackup(1, null)).toBeNull()
    clearBackup(1, 7)
    expect(readBackup(1, 7)).toBeNull()
  })

  it('ignores broken data', () => {
    localStorage.setItem('laplap:backup:1:new', '{not json')
    expect(readBackup(1, null)).toBeNull()
    localStorage.setItem('laplap:backup:1:new', '{"title":1}')
    expect(readBackup(1, null)).toBeNull()
  })

  it('knows when a backup would change anything', () => {
    const items = [createItem({ content: 'A' })]
    writeBackup(1, null, 0, { title: 'T', items })
    const backup = readBackup(1, null)!
    expect(backupDiffers(backup, { title: 'T', items })).toBe(false)
    expect(backupDiffers(backup, { title: 'T2', items })).toBe(true)
  })
})

describe('createDebouncedWriter', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('writes once per delay and can flush or cancel', () => {
    const write = vi.fn()
    const writer = createDebouncedWriter(write, 3000)
    writer.schedule()
    writer.schedule()
    vi.advanceTimersByTime(2999)
    expect(write).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(write).toHaveBeenCalledTimes(1)
    writer.schedule()
    writer.flush()
    expect(write).toHaveBeenCalledTimes(2)
    writer.schedule()
    writer.cancel()
    vi.advanceTimersByTime(5000)
    expect(write).toHaveBeenCalledTimes(2)
  })
})
