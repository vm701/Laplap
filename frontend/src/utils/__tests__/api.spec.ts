import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../api'

function mockFetch(response: Response | Error) {
  const fn = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('api client', () => {
  it('sends JSON and parses the response', async () => {
    const fetchMock = mockFetch(new Response(JSON.stringify({ id: 1 }), { status: 200 }))
    await expect(api.post('/laps', { title: 'New Lap' })).resolves.toEqual({ id: 1 })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/laps')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"title":"New Lap"}')
  })

  it('skips empty query values', async () => {
    const fetchMock = mockFetch(new Response('[]', { status: 200 }))
    await api.get('/laps', { query: { title: 'a b', cursor: undefined, visibility: '' } })
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('/api/laps?title=a+b')
  })

  it('turns the common error body into ApiError', async () => {
    mockFetch(
      new Response(JSON.stringify({ code: 'LAP_VERSION_CONFLICT', message: 'Changed elsewhere' }), {
        status: 409,
      }),
    )
    const error = await api.put('/laps/1', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 409,
      code: 'LAP_VERSION_CONFLICT',
      message: 'Changed elsewhere',
    })
  })

  it('handles non-JSON errors and network failures', async () => {
    mockFetch(new Response('<html>Bad gateway</html>', { status: 502 }))
    await expect(api.get('/x')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN' })

    mockFetch(new TypeError('Failed to fetch'))
    await expect(api.get('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('returns undefined for 204', async () => {
    mockFetch(new Response(null, { status: 204 }))
    await expect(api.delete('/laps/1')).resolves.toBeUndefined()
  })
})
