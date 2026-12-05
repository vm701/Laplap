import { describe, expect, it } from 'vitest'
import type { Comment } from '@/api/community'
import {
  addLoadedReplies,
  appendReply,
  downloadButton,
  hiddenReplies,
  prependRoot,
  removeComment,
  replaceComment,
  toggledLike,
} from '@/lib/community'

function comment(id: number, fields: Partial<Comment> = {}): Comment {
  return {
    id,
    parentId: null,
    author: { username: 'bob', profileImageUrl: null },
    mentionedUsername: null,
    content: `c${id}`,
    createdAt: '2026-12-01T00:00:00.000Z',
    editedAt: null,
    mine: false,
    replyCount: fields.parentId ? null : 0,
    replies: fields.parentId ? null : [],
    repliesCursor: null,
    ...fields,
  }
}

describe('downloadButton (C0002-05)', () => {
  it('follows the server state in the order of the rules', () => {
    expect(downloadButton('DOWNLOAD')).toMatchObject({ label: 'Download', disabled: false })
    expect(downloadButton('DOWNLOAD_AGAIN')).toMatchObject({ label: 'Download again (updated)', disabled: false })
    expect(downloadButton('DOWNLOADED')).toMatchObject({ label: 'Downloaded', disabled: true })
  })

  it('is disabled while a download runs', () => {
    expect(downloadButton('DOWNLOAD', true)).toMatchObject({ disabled: true })
  })
})

describe('toggledLike (C0002-04)', () => {
  it('adds and removes one like', () => {
    expect(toggledLike({ liked: false, likeCount: 4 })).toEqual({ liked: true, likeCount: 5 })
    expect(toggledLike({ liked: true, likeCount: 5 })).toEqual({ liked: false, likeCount: 4 })
  })

  it('never goes below zero', () => {
    expect(toggledLike({ liked: true, likeCount: 0 })).toEqual({ liked: false, likeCount: 0 })
  })
})

describe('comment list (C0002-06)', () => {
  it('puts my new root comment on top', () => {
    const roots = [comment(2), comment(1)]
    expect(prependRoot(roots, comment(3)).map((c) => c.id)).toEqual([3, 2, 1])
    expect(prependRoot(roots, comment(2)).map((c) => c.id)).toEqual([2, 1])
  })

  it('appends a reply under its root and counts it', () => {
    const roots = [comment(2), comment(1, { replies: [comment(5, { parentId: 1 })], replyCount: 1 })]
    const next = appendReply(roots, comment(6, { parentId: 1 }))
    expect(next[1]!.replies!.map((c) => c.id)).toEqual([5, 6])
    expect(next[1]!.replyCount).toBe(2)
    expect(next[0]).toBe(roots[0])
  })

  it('keeps replies in writing order when mine was posted before the hidden ones were opened (FIX2-21)', () => {
    const at = (minute: number) => `2026-12-03T15:${String(minute).padStart(2, '0')}:00.000Z`
    const reply = (id: number, minute: number) => comment(id, { parentId: 1, createdAt: at(minute) })
    let roots = [comment(1, { replyCount: 7, replies: [reply(11, 1), reply(12, 2), reply(13, 3)], repliesCursor: 'p2' })]
    roots = appendReply(roots, reply(30, 50)) // posted now, 4 older replies still hidden
    expect(roots[0]!.replies!.map((c) => c.id)).toEqual([11, 12, 13, 30])
    expect(hiddenReplies(roots[0]!)).toBe(4)
    // "View 4 more replies": the next page holds the older ones and (again) mine.
    roots = addLoadedReplies(roots, 1, [reply(14, 4), reply(15, 5), reply(16, 6), reply(17, 7), reply(30, 50)], null)
    expect(roots[0]!.replies!.map((c) => c.id)).toEqual([11, 12, 13, 14, 15, 16, 17, 30])
    expect(hiddenReplies(roots[0]!)).toBe(0)
  })

  it('knows how many replies are still hidden and adds loaded ones without duplicates', () => {
    const root = comment(1, {
      replyCount: 5,
      replies: [1, 2, 3].map((id) => comment(10 + id, { parentId: 1 })),
      repliesCursor: 'abc',
    })
    expect(hiddenReplies(root)).toBe(2)
    const [next] = addLoadedReplies(
      [root],
      1,
      [13, 14, 15].map((id) => comment(id, { parentId: 1 })),
      null,
    )
    expect(next!.replies!.map((c) => c.id)).toEqual([11, 12, 13, 14, 15])
    expect(next!.repliesCursor).toBeNull()
    expect(hiddenReplies(next!)).toBe(0)
  })

  it('replaces only the text and edit time of an edited comment', () => {
    const roots = [comment(1, { replies: [comment(5, { parentId: 1 })], replyCount: 1 })]
    const edited = comment(5, { parentId: 1, content: 'fixed', editedAt: '2026-12-02T00:00:00.000Z', mine: true })
    const [root] = replaceComment(roots, edited)
    expect(root!.replies![0]).toMatchObject({ content: 'fixed', editedAt: '2026-12-02T00:00:00.000Z', mine: false })
    expect(root!.content).toBe('c1')
  })

  it('removes a root with its replies, or a single reply', () => {
    const roots = [comment(2), comment(1, { replies: [comment(5, { parentId: 1 })], replyCount: 4 })]
    expect(removeComment(roots, 1)).toMatchObject({ removed: 5 })
    expect(removeComment(roots, 1).roots.map((c) => c.id)).toEqual([2])
    const reply = removeComment(roots, 5)
    expect(reply.removed).toBe(1)
    expect(reply.roots[1]).toMatchObject({ replies: [], replyCount: 3 })
    expect(removeComment(roots, 99).removed).toBe(0)
  })
})
