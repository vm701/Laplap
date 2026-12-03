/**
 * T0004-02/03: what a notification says and what happens when its lap is pressed. Pure, so it is unit-tested;
 * the tab renders the parts as text and buttons (never HTML, SEC-06).
 */
import type { AppNotification, NotificationType } from '@/api/notifications'

export type MessagePart =
  | { kind: 'text'; text: string }
  | { kind: 'user'; username: string }
  | { kind: 'lap'; text: string }

const VERB: Record<NotificationType, [string, string]> = {
  FOLLOWEE_PUBLISHED: [' published ', '.'],
  FOLLOWEE_UPDATED: [' updated ', '.'],
  LAP_COMMENTED: [' commented on your lap ', '.'],
  COMMENT_REPLIED: [' replied to your comment on ', '.'],
  LAP_LIKED: [' liked your lap ', '.'],
  NEW_FOLLOWER: [' started following you.', ''],
}

/**
 * `@alice published @Interview prep.` — a lap I can no longer see has no title: "a lap", still pressable so it
 * can say the lap is gone or private (T0004-03, DEL-06).
 */
export function messageParts(n: AppNotification): MessagePart[] {
  const [before, after] = VERB[n.type]
  const parts: MessagePart[] = [{ kind: 'user', username: n.actor.username }, { kind: 'text', text: before }]
  if (n.lap) {
    parts.push(n.lap.title === null ? { kind: 'lap', text: 'a lap' } : { kind: 'lap', text: `@${n.lap.title}` })
  }
  if (after) parts.push({ kind: 'text', text: after })
  return parts
}

/** The comment line under LAP_COMMENTED / COMMENT_REPLIED, or null for other types. */
export function commentLine(n: AppNotification): { text: string; deleted: boolean } | null {
  if (!n.comment) return null
  if (n.comment.deleted || n.comment.preview === null) return { text: 'This comment has been deleted.', deleted: true }
  return { text: n.comment.preview, deleted: false }
}

export type LapAction = { kind: 'open'; lapId: number; title: string } | { kind: 'tell'; message: string }

/** T0004-03: open an available lap; otherwise only say why not (no navigation). */
export function lapAction(n: AppNotification): LapAction | null {
  if (!n.lap) return null
  switch (n.lap.state) {
    case 'DELETED':
      return { kind: 'tell', message: 'This lap has been deleted.' }
    case 'UNAVAILABLE':
      return { kind: 'tell', message: 'This lap is no longer available.' }
    default:
      return { kind: 'open', lapId: n.lap.id, title: n.lap.title ?? 'Lap' }
  }
}

/** SB-02: `99+` above 99, nothing at 0. */
export function badgeText(count: number): string {
  if (count <= 0) return ''
  return count > 99 ? '99+' : String(count)
}
