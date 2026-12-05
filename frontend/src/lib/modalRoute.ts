/**
 * COM-06 (SHOULD): the stack of profile and lap modals mirrored in the URL query, so the browser's back button
 * closes the top modal and a link or reload opens the same stack again.
 *
 *   ?m=me.notifications~lap.7~user.alice   →   T0004, then C0002 of lap 7, then C0003 of @alice on top
 *
 * Only T*, C* modals take part; P0001/P0002 and dialogs do not. Anything that does not parse is ignored.
 */
export type ModalRouteKind = 'me' | 'lap' | 'user'

export interface ModalRoute {
  kind: ModalRouteKind
  value: string
}

export const MODAL_QUERY = 'm'

/**
 * FIX2-17: at most this many modals are open at once, of any kind (profiles, laps, history, View all). Opening one
 * more closes the bottom one. A URL never restores a deeper stack either.
 */
export const MAX_MODALS = 4
export const MAX_ROUTED_MODALS = MAX_MODALS

export const PROFILE_TABS = ['laps', 'following', 'followers', 'notifications'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]

const VALUE: Record<ModalRouteKind, RegExp> = {
  me: new RegExp(`^(${PROFILE_TABS.join('|')})$`),
  lap: /^[1-9]\d{0,15}$/,
  user: /^[a-z0-9_]{4,20}$/,
}

function isKind(kind: string): kind is ModalRouteKind {
  return kind in VALUE
}

/** Reads `?m=`; a repeated parameter uses its first value. */
export function parseModalQuery(raw: unknown): ModalRoute[] {
  const text = Array.isArray(raw) ? raw[0] : raw
  if (typeof text !== 'string' || text === '') return []
  const routes: ModalRoute[] = []
  for (const part of text.split('~')) {
    const dot = part.indexOf('.')
    if (dot <= 0) continue
    const kind = part.slice(0, dot)
    const value = part.slice(dot + 1).toLowerCase()
    if (isKind(kind) && VALUE[kind].test(value)) routes.push({ kind, value })
    if (routes.length === MAX_ROUTED_MODALS) break
  }
  return routes
}

/** The `?m=` value for a stack, or undefined for no modal. */
export function serializeModalRoutes(routes: readonly ModalRoute[]): string | undefined {
  if (routes.length === 0) return undefined
  return routes.map((r) => `${r.kind}.${r.value}`).join('~')
}

export function sameRoute(a: ModalRoute | undefined, b: ModalRoute | undefined): boolean {
  return !!a && !!b && a.kind === b.kind && a.value === b.value
}

/** How many modals two stacks share, counted from the bottom. */
export function sharedDepth(a: readonly ModalRoute[], b: readonly ModalRoute[]): number {
  let i = 0
  while (i < a.length && i < b.length && sameRoute(a[i], b[i])) i++
  return i
}

export function sameStack(a: readonly ModalRoute[], b: readonly ModalRoute[]): boolean {
  return a.length === b.length && sharedDepth(a, b) === a.length
}

/** What the URL should do when the open modals change from `url` to `open`. */
export type UrlChange =
  | { action: 'none' }
  | { action: 'push' }
  | { action: 'back'; steps: number }
  | { action: 'replace' }

/**
 * One modal opened on top → push (back closes it again). Modals closed from the top → go back over as many
 * history entries, but only over entries our own pushes created (`pushedDepth`, FIX-T0002-01: going back to a
 * profile deeper in the stack must not leave forward-able duplicates behind), otherwise replace. Anything else
 * (a tab change, a top modal swapped) → replace.
 */
export function urlChange(url: readonly ModalRoute[], open: readonly ModalRoute[], pushedDepth: number): UrlChange {
  if (sameStack(url, open)) return { action: 'none' }
  const shared = sharedDepth(url, open)
  if (shared === url.length && open.length === url.length + 1) return { action: 'push' }
  const closed = url.length - open.length
  if (shared === open.length && closed > 0 && closed <= pushedDepth) return { action: 'back', steps: closed }
  return { action: 'replace' }
}

interface RouteLike {
  path: string
  hash?: string
  query: Record<string, unknown>
}

/** True when a navigation only opens or closes modals (`?m=`): screens must not treat it as leaving. */
export function onlyModalsChanged(to: RouteLike, from: RouteLike): boolean {
  if (to.path !== from.path || (to.hash ?? '') !== (from.hash ?? '')) return false
  const keys = new Set([...Object.keys(to.query), ...Object.keys(from.query)])
  keys.delete(MODAL_QUERY)
  for (const key of keys) {
    if (JSON.stringify(to.query[key]) !== JSON.stringify(from.query[key])) return false
  }
  return true
}
