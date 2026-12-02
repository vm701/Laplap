/** Play history API (docs/API.md · Plays). */
import { api } from '@/utils/api'
import type { Page } from '@/api/laps'
import type { PlayedItem, PlayResult, PlayStatus } from '@/lib/playSession'

export interface PlayHistoryItem {
  label: string
  depth: 1 | 2
  content: string
  plannedSec: number
  actualSec: number | null
  result: PlayResult
  timedOut: boolean
}

export interface PlayHistory {
  id: number
  lapId: number
  status: PlayStatus
  startedAt: string
  endedAt: string
  summary: { done: number; failed: number; empty: number }
  items: PlayHistoryItem[]
}

export const playsApi = {
  create: (lapId: number, status: PlayStatus, startedAt: string, items: PlayedItem[]) =>
    api.post<PlayHistory>(`/laps/${lapId}/plays`, { status, startedAt, items }),
  list: (lapId: number, cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<PlayHistory>>(`/laps/${lapId}/plays`, { query: { cursor, size: 20 }, signal }),
  updateResults: (playId: number, results: PlayResult[]) =>
    api.patch<PlayHistory>(`/plays/${playId}`, { results }),
  remove: (playId: number) => api.delete<void>(`/plays/${playId}`),
}
