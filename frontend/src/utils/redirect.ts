/**
 * Where to go after sign-in (M0002-02, 6장 routing rules). Only paths inside this app are allowed,
 * so a crafted link like `/signin?redirect=https://evil.example` cannot send people elsewhere.
 */
export const HOME_AFTER_SIGN_IN = '/app/laps/new'

export function safeRedirect(raw: unknown): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  if (/[\u0000-\u001F]/.test(value)) return null
  // Never bounce back to the guest-only pages.
  if (/^\/(signin|signup)(?:[/?#]|$)/.test(value)) return null
  return value
}

export interface GuardTarget {
  fullPath: string
  meta: { requiresAuth?: boolean; guestOnly?: boolean }
}

export type GuardResult = true | { path: string; query?: Record<string, string> }

/**
 * Route guard decision (pure, so it is unit-tested):
 * - `/app/**` without a session → `/signin?redirect=<where they wanted to go>`
 * - signed in on `/signin` or `/signup` → the app
 */
export function resolveAuthRedirect(to: GuardTarget, signedIn: boolean): GuardResult {
  if (to.meta.requiresAuth && !signedIn) {
    return { path: '/signin', query: { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && signedIn) {
    return { path: HOME_AFTER_SIGN_IN }
  }
  return true
}
