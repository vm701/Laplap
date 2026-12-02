/** Community, lap detail, likes, downloads and comments (docs/API.md, M5). */
import { api } from '@/utils/api'
import type { Page, Visibility } from '@/api/laps'
import type { EditorItem } from '@/lib/itemTree'

export type CommunitySort = 'LATEST' | 'LIKES' | 'COMMENTS' | 'DOWNLOADS'
export type DownloadState = 'DOWNLOAD' | 'DOWNLOAD_AGAIN' | 'DOWNLOADED'

export interface UserRef {
  username: string
  profileImageUrl: string | null
}

/** A row of the community list (M0007-05). */
export interface CommunityLap {
  id: number
  title: string
  publishedAt: string
  author: UserRef
  likeCount: number
  commentCount: number
  downloadCount: number
}

export interface CommunitySearch {
  title?: string
  publisher?: string
  from?: string
  to?: string
  sort?: CommunitySort
  cursor?: string | null
  size?: number
}

/** C0002-07: the original of a downloaded copy; only `available` when it is gone or private. */
export interface LapSource {
  available: boolean
  lapId: number | null
  title: string | null
  username: string | null
}

/** C0001 / C0002. `download` is null for the viewer's own lap; `source` is null for a lap that is not a copy. */
export interface LapDetail {
  id: number
  title: string
  visibility: Visibility
  publishedAt: string | null
  createdAt: string
  contentUpdatedAt: string
  author: UserRef
  mine: boolean
  likeCount: number
  commentCount: number
  downloadCount: number
  liked: boolean
  download: { state: DownloadState; copyLapId: number | null } | null
  source: LapSource | null
  items: EditorItem[]
}

export interface LikeResponse {
  liked: boolean
  likeCount: number
}

export interface DownloadResponse {
  copiedLapId: number
  downloadCount: number
  downloadState: DownloadState
}

/**
 * A comment or reply (C0002-06). `mentionedUsername` is shown as `@name` before the content. Roots carry
 * their first replies, `replyCount` and `repliesCursor` (for "View N more replies"); replies have null there.
 */
export interface Comment {
  id: number
  parentId: number | null
  author: UserRef
  mentionedUsername: string | null
  content: string
  createdAt: string
  editedAt: string | null
  mine: boolean
  replyCount: number | null
  replies: Comment[] | null
  repliesCursor: string | null
}

export const communityApi = {
  search: (params: CommunitySearch, signal?: AbortSignal) =>
    api.get<Page<CommunityLap>>('/community/laps', { query: { ...params }, signal }),
  detail: (id: number, signal?: AbortSignal) => api.get<LapDetail>(`/laps/${id}/detail`, { signal }),
  like: (id: number) => api.put<LikeResponse>(`/laps/${id}/like`),
  unlike: (id: number) => api.delete<LikeResponse>(`/laps/${id}/like`),
  download: (id: number) => api.post<DownloadResponse>(`/laps/${id}/download`),
}

export const commentsApi = {
  list: (lapId: number, cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<Comment>>(`/laps/${lapId}/comments`, { query: { cursor }, signal }),
  replies: (rootId: number, cursor: string | null, signal?: AbortSignal) =>
    api.get<Page<Comment>>(`/comments/${rootId}/replies`, { query: { cursor, size: 50 }, signal }),
  create: (lapId: number, content: string, parentId: number | null = null) =>
    api.post<Comment>(`/laps/${lapId}/comments`, { content, parentId }),
  update: (id: number, content: string) => api.patch<Comment>(`/comments/${id}`, { content }),
  remove: (id: number) => api.delete<void>(`/comments/${id}`),
}
