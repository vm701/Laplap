/**
 * Pure helpers behind the lap detail (C0002) and its comments: no Vue, no network, unit tested.
 */
import type { Comment, DownloadState } from '@/api/community'

export interface DownloadButton {
  label: string
  disabled: boolean
  /** Shown as the button's tooltip. */
  hint: string
}

/** C0002-05: the button text follows the state the server computed (① no copy ② changed ③ downloaded). */
export function downloadButton(state: DownloadState, busy = false): DownloadButton {
  if (busy) return { label: 'Downloading…', disabled: true, hint: 'Copying this lap into your laps.' }
  switch (state) {
    case 'DOWNLOAD':
      return { label: 'Download', disabled: false, hint: 'Copy this lap into your laps.' }
    case 'DOWNLOAD_AGAIN':
      return {
        label: 'Download again (updated)',
        disabled: false,
        hint: 'The lap changed since your last download. Get a new copy.',
      }
    case 'DOWNLOADED':
      return { label: 'Downloaded', disabled: true, hint: 'You already have the latest version.' }
  }
}

export interface LikeState {
  liked: boolean
  likeCount: number
}

/** C0002-04: the optimistic state after pressing the like button. */
export function toggledLike(state: LikeState): LikeState {
  return state.liked
    ? { liked: false, likeCount: Math.max(0, state.likeCount - 1) }
    : { liked: true, likeCount: state.likeCount + 1 }
}

/** Replies shown under a root before "View N more replies". Matches the server's preview size. */
export const REPLY_PREVIEW = 3

/** Replies of a root that are still hidden behind "View N more replies". */
export function hiddenReplies(root: Comment): number {
  return Math.max(0, (root.replyCount ?? 0) - (root.replies?.length ?? 0))
}

/** C0002-06: my new root comment goes on top without reloading. */
export function prependRoot(roots: readonly Comment[], comment: Comment): Comment[] {
  return [comment, ...roots.filter((r) => r.id !== comment.id)]
}

/** FIX2-21: replies are always shown in the order they were written (oldest first; ids break ties). */
function byWritten(a: Comment, b: Comment): number {
  const at = Date.parse(a.createdAt) - Date.parse(b.createdAt)
  return at !== 0 ? at : a.id - b.id
}

/** Known and new replies together, once each, oldest first. */
function mergeReplies(known: readonly Comment[], added: readonly Comment[]): Comment[] {
  const ids = new Set(added.map((x) => x.id))
  return [...known.filter((x) => !ids.has(x.id)), ...added].sort(byWritten)
}

/** A new reply joins its root in writing order (replies are oldest first) and counts as one more reply. */
export function appendReply(roots: readonly Comment[], reply: Comment): Comment[] {
  return roots.map((r) =>
    r.id === reply.parentId
      ? {
          ...r,
          replies: mergeReplies(r.replies ?? [], [reply]),
          replyCount: (r.replyCount ?? 0) + 1,
        }
      : r,
  )
}

/** "View N more replies": the next page of replies of one root. */
export function addLoadedReplies(
  roots: readonly Comment[],
  rootId: number,
  replies: readonly Comment[],
  nextCursor: string | null,
): Comment[] {
  return roots.map((r) => {
    if (r.id !== rootId) return r
    // FIX2-21: a reply written here before this page was opened takes its place by time, not at the end.
    return {
      ...r,
      replies: mergeReplies(r.replies ?? [], replies),
      repliesCursor: nextCursor,
    }
  })
}

/** An edited comment or reply: only its text and edit time change. */
export function replaceComment(roots: readonly Comment[], edited: Comment): Comment[] {
  const patch = (c: Comment): Comment =>
    c.id === edited.id ? { ...c, content: edited.content, editedAt: edited.editedAt } : c
  return roots.map((r) => ({ ...patch(r), replies: r.replies?.map(patch) ?? r.replies }))
}

/**
 * Removes a deleted comment. A root takes its replies with it (DB-02). Returns how many comments went,
 * so the lap's comment count can follow.
 */
export function removeComment(roots: readonly Comment[], id: number): { roots: Comment[]; removed: number } {
  const root = roots.find((r) => r.id === id)
  if (root) {
    return { roots: roots.filter((r) => r.id !== id), removed: 1 + (root.replyCount ?? 0) }
  }
  let removed = 0
  const next = roots.map((r) => {
    if (!r.replies?.some((x) => x.id === id)) return r
    removed = 1
    return { ...r, replies: r.replies.filter((x) => x.id !== id), replyCount: Math.max(0, (r.replyCount ?? 0) - 1) }
  })
  return { roots: next, removed }
}
