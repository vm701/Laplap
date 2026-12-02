import { describe, expect, it } from 'vitest'
import { resolveAuthRedirect, safeRedirect } from '../redirect'

describe('safeRedirect (M0002-02)', () => {
  it.each(['/app/laps/12', '/app/community?sort=likes', '/app/laps/new#x'])('keeps %s', (path) => {
    expect(safeRedirect(path)).toBe(path)
  })

  it.each([
    'https://evil.example',
    '//evil.example/path',
    '/\\evil.example',
    'javascript:alert(1)',
    'app/laps',
    '/signin',
    '/signup?x=1',
    '/app\n',
    undefined,
    null,
    42,
  ])('rejects %s', (value) => {
    expect(safeRedirect(value)).toBeNull()
  })

  it('uses the first value of a repeated query parameter', () => {
    expect(safeRedirect(['/app/laps/1', '/app/laps/2'])).toBe('/app/laps/1')
  })
})

describe('resolveAuthRedirect (6장 routing rules)', () => {
  const app = { fullPath: '/app/laps/7?x=1', meta: { requiresAuth: true } }
  const signin = { fullPath: '/signin', meta: { guestOnly: true } }
  const landing = { fullPath: '/', meta: {} }

  it('sends signed-out users from /app/** to sign-in and remembers the path', () => {
    expect(resolveAuthRedirect(app, false)).toEqual({
      path: '/signin',
      query: { redirect: '/app/laps/7?x=1' },
    })
  })

  it('lets signed-in users into /app/**', () => {
    expect(resolveAuthRedirect(app, true)).toBe(true)
  })

  it('sends signed-in users away from sign-in and sign-up', () => {
    expect(resolveAuthRedirect(signin, true)).toEqual({ path: '/app/laps/new' })
    expect(resolveAuthRedirect(signin, false)).toBe(true)
  })

  it('leaves public pages alone', () => {
    expect(resolveAuthRedirect(landing, false)).toBe(true)
    expect(resolveAuthRedirect(landing, true)).toBe(true)
  })
})
