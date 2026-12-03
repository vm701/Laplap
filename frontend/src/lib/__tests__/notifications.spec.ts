import { describe, expect, it } from 'vitest'
import type { AppNotification } from '@/api/notifications'
import { badgeText, commentLine, lapAction, messageParts } from '@/lib/notifications'

function note(fields: Partial<AppNotification>): AppNotification {
  return {
    id: 1,
    type: 'LAP_LIKED',
    createdAt: '2026-12-01T00:00:00Z',
    read: false,
    actor: { username: 'alice', profileImageUrl: null },
    lap: { id: 7, title: 'Interview prep', state: 'AVAILABLE' },
    comment: null,
    ...fields,
  }
}

const text = (n: AppNotification) =>
  messageParts(n)
    .map((p) => (p.kind === 'user' ? `@${p.username}` : p.text))
    .join('')

describe('notification messages (T0004-02)', () => {
  it('says what happened for every type', () => {
    expect(text(note({ type: 'FOLLOWEE_PUBLISHED' }))).toBe('@alice published @Interview prep.')
    expect(text(note({ type: 'FOLLOWEE_UPDATED' }))).toBe('@alice updated @Interview prep.')
    expect(text(note({ type: 'LAP_COMMENTED' }))).toBe('@alice commented on your lap @Interview prep.')
    expect(text(note({ type: 'COMMENT_REPLIED' }))).toBe('@alice replied to your comment on @Interview prep.')
    expect(text(note({ type: 'LAP_LIKED' }))).toBe('@alice liked your lap @Interview prep.')
    expect(text(note({ type: 'NEW_FOLLOWER', lap: null }))).toBe('@alice started following you.')
  })

  it('does not name a lap I can no longer see, but keeps it pressable (T0004-03, DEL-06)', () => {
    const n = note({ type: 'FOLLOWEE_UPDATED', lap: { id: 7, title: null, state: 'UNAVAILABLE' } })
    expect(text(n)).toBe('@alice updated a lap.')
    expect(messageParts(n)).toContainEqual({ kind: 'lap', text: 'a lap' })
  })

  it('opens an available lap, otherwise only tells why not (T0004-03)', () => {
    expect(lapAction(note({}))).toEqual({ kind: 'open', lapId: 7, title: 'Interview prep' })
    expect(lapAction(note({ lap: { id: 7, title: 'x', state: 'DELETED' } }))).toEqual({
      kind: 'tell',
      message: 'This lap has been deleted.',
    })
    expect(lapAction(note({ lap: { id: 7, title: null, state: 'UNAVAILABLE' } }))).toEqual({
      kind: 'tell',
      message: 'This lap is no longer available.',
    })
    expect(lapAction(note({ lap: null }))).toBeNull()
  })

  it('shows the comment, or says it was deleted', () => {
    expect(commentLine(note({ comment: { preview: 'Nice', deleted: false } }))).toEqual({ text: 'Nice', deleted: false })
    expect(commentLine(note({ comment: { preview: null, deleted: true } }))?.text).toBe('This comment has been deleted.')
    expect(commentLine(note({}))).toBeNull()
  })

  it('caps the badge at 99+ (SB-02)', () => {
    expect(badgeText(0)).toBe('')
    expect(badgeText(7)).toBe('7')
    expect(badgeText(99)).toBe('99')
    expect(badgeText(100)).toBe('99+')
  })
})
