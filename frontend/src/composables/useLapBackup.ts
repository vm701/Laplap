import type { EditorItem } from '@/lib/itemTree'
import type { Snapshot } from '@/stores/editor'

/**
 * Local backup of unsaved editor content (M0005-22, D-08): written to localStorage every few seconds
 * while there are unsaved changes, removed when the lap is saved or the changes are discarded. A backup
 * found when a lap is opened therefore means the page was closed unexpectedly.
 */
export const BACKUP_DELAY_MS = 3000

export interface LapBackup {
  lapId: number | null
  /** Server version the edits were based on: saving a stale backup gives the usual 409 (DB-05). */
  version: number
  title: string
  items: EditorItem[]
  savedAt: string
}

export function backupKey(userId: number, lapId: number | null): string {
  return `laplap:backup:${userId}:${lapId ?? 'new'}`
}

function isBackup(value: unknown): value is LapBackup {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<LapBackup>
  return typeof v.title === 'string' && Array.isArray(v.items) && typeof v.version === 'number'
}

export function readBackup(userId: number, lapId: number | null): LapBackup | null {
  try {
    const raw = localStorage.getItem(backupKey(userId, lapId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isBackup(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function writeBackup(userId: number, lapId: number | null, version: number, s: Snapshot): void {
  const backup: LapBackup = {
    lapId,
    version,
    title: s.title,
    items: s.items,
    savedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(backupKey(userId, lapId), JSON.stringify(backup))
  } catch {
    // Storage full or disabled (private mode): the backup is best effort only.
  }
}

export function clearBackup(userId: number, lapId: number | null): void {
  try {
    localStorage.removeItem(backupKey(userId, lapId))
  } catch {
    // ignore
  }
}

/** True when the backup holds something other than `current` (so restoring it would change anything). */
export function backupDiffers(backup: LapBackup, current: Snapshot): boolean {
  return JSON.stringify([backup.title, backup.items]) !== JSON.stringify([current.title, current.items])
}

/** Calls `write` at most once per `delay` while changes keep coming (trailing debounce). */
export function createDebouncedWriter(write: () => void, delay = BACKUP_DELAY_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    schedule() {
      if (timer !== null) return
      timer = setTimeout(() => {
        timer = null
        write()
      }, delay)
    },
    flush() {
      if (timer === null) return
      clearTimeout(timer)
      timer = null
      write()
    },
    cancel() {
      if (timer !== null) clearTimeout(timer)
      timer = null
    },
  }
}
