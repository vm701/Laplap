import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, onUnauthorized } from '../api'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status })
}

function setCookie(value: string) {
  document.cookie = `XSRF-TOKEN=${value}; path=/`
}

beforeEach(() => setCookie('token-1'))
afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

describe('api client CSRF handling (SEC-03)', () => {
  it('sends the XSRF-TOKEN cookie as X-XSRF-TOKEN on state-changing requests only', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(json(200, {})))
    vi.stubGlobal('fetch', fetchMock)

    await api.post('/auth/signin', { username: 'a' })
    await api.get('/auth/me')

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][]
    expect((calls[0]![1].headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('token-1')
    expect((calls[1]![1].headers as Record<string, string>)['X-XSRF-TOKEN']).toBeUndefined()
  })

  it('refreshes the token and retries once after CSRF_INVALID', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() =>
        Promise.resolve(json(403, { code: 'CSRF_INVALID', message: 'x' })),
      )
      .mockImplementationOnce(() => {
        setCookie('token-2') // the GET hands out a new cookie
        return Promise.resolve(json(200, { user: null }))
      })
      .mockImplementationOnce(() => Promise.resolve(json(200, { ok: true })))
    vi.stubGlobal('fetch', fetchMock)

    await expect(api.post('/auth/signout')).resolves.toEqual({ ok: true })
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][]
    expect(calls).toHaveLength(3)
    expect(calls[1]![0]).toBe('/api/auth/me')
    expect((calls[2]![1].headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('token-2')
  })

  it('gives up after one retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(json(403, { code: 'CSRF_INVALID', message: 'Expired' }))),
    )
    const error: unknown = await api.post('/auth/signout').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('CSRF_INVALID')
  })
})

describe('api client 401 handling', () => {
  it('notifies listeners when the session is gone', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(json(401, { code: 'UNAUTHORIZED', message: 'Please sign in.' }))),
    )
    const listener = vi.fn()
    const off = onUnauthorized(listener)
    await api.get('/laps').catch(() => undefined)
    off()
    expect(listener).toHaveBeenCalledOnce()
  })

  it('does not treat a failed sign-in as an ended session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          json(401, { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' }),
        ),
      ),
    )
    const listener = vi.fn()
    const off = onUnauthorized(listener)
    await api.post('/auth/signin', {}).catch(() => undefined)
    off()
    expect(listener).not.toHaveBeenCalled()
  })
})
