/** `/api/laps/**` (docs/API.md). */
import { api } from '@/utils/api'
import type { EditorItem } from '@/lib/itemTree'
import { toPayload } from '@/lib/itemTree'
import type { LapSource } from '@/api/community'

export type Visibility = 'PRIVATE' | 'PUBLISHED'

export interface Lap {
  id: number
  title: string
  visibility: Visibility
  publishedAt: string | null
  contentUpdatedAt: string
  createdAt: string
  updatedAt: string
  version: number
  likeCount: number
  commentCount: number
  downloadCount: number
  sourceLapId: number | null
  /** C0002-07 / FIX-C0002-01: where a downloaded lap came from; null for a lap that is not a copy. */
  source: LapSource | null
  /** FIX-M0005-09: published, with saved changes that others do not see until it is re-published. */
  hasUnpublishedChanges: boolean
  items: EditorItem[]
}

export interface LapSummary {
  id: number
  title: string
  visibility: Visibility
  createdAt: string
  publishedAt: string | null
  likeCount: number
  commentCount: number
  downloadCount: number
}

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

/** T0001-02: newest, oldest, or published first then newest. */
export type LapSort = 'LATEST' | 'OLDEST' | 'STATUS'

export interface LapSearch {
  title?: string
  from?: string
  to?: string
  visibility?: Visibility
  sort?: LapSort
  cursor?: string | null
  size?: number
}

export const lapsApi = {
  get: (id: number) => api.get<Lap>(`/laps/${id}`),
  create: (title: string, items: readonly EditorItem[]) =>
    api.post<Lap>('/laps', { title, items: toPayload(items) }),
  save: (id: number, title: string, version: number, items: readonly EditorItem[]) =>
    api.put<Lap>(`/laps/${id}`, { title, version, items: toPayload(items) }),
  setVisibility: (id: number, visibility: Visibility) =>
    api.patch<{ visibility: Visibility; publishedAt: string | null }>(`/laps/${id}/visibility`, {
      visibility,
    }),
  /** FIX-M0005-09: shows the saved changes of a published lap in the Community. */
  republish: (id: number) => api.post<Lap>(`/laps/${id}/republish`),
  remove: (id: number) => api.delete<void>(`/laps/${id}`),
  recent: (from: string, to: string) =>
    api.get<{ items: LapSummary[] }>('/laps/recent', { query: { from, to } }),
  search: (params: LapSearch, signal?: AbortSignal) =>
    api.get<Page<LapSummary>>('/laps', { query: { ...params }, signal }),
}
