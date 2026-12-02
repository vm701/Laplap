/** Notifications (T0004, SB-02, 12장; docs/API.md). */
import { api } from '@/utils/api'
import type { Page } from '@/api/laps'
import type { UserRef } from '@/api/community'

export type NotificationType =
  | 'FOLLOWEE_PUBLISHED'
  | 'FOLLOWEE_UPDATED'
  | 'LAP_COMMENTED'
  | 'COMMENT_REPLIED'
  | 'LAP_LIKED'
  | 'NEW_FOLLOWER'

/** T0004-03: what the lap is now, for me. The title is null unless I can see the lap or it is mine. */
export type LapState = 'AVAILABLE' | 'DELETED' | 'UNAVAILABLE'

export interface AppNotification {
  id: number
  type: NotificationType
  createdAt: string
  read: boolean
  actor: UserRef
  lap: { id: number; title: string | null; state: LapState } | null
  comment: { preview: string | null; deleted: boolean } | null
}

export const notificationsApi = {
  list: (cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<AppNotification>>('/notifications', { query: { cursor }, signal }),
  unreadCount: () => api.get<{ count: number }>('/notifications/unread-count'),
  readAll: () => api.post<void>('/notifications/read'),
  /** Same origin, so the session cookie goes along. */
  streamUrl: '/api/notifications/stream',
}
