import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '../auth'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/utils/api', () => ({ api: apiMock }))

const alice = { id: 1, username: 'alice', profileImageUrl: null }

beforeEach(() => {
  setActivePinia(createPinia())
  apiMock.get.mockReset()
  apiMock.post.mockReset()
})

describe('auth store', () => {
  it('loads the session once, even when asked twice at the same time', async () => {
    apiMock.get.mockResolvedValue({ user: alice })
    const auth = useAuthStore()
    await Promise.all([auth.ensureLoaded(), auth.ensureLoaded()])
    await auth.ensureLoaded()
    expect(apiMock.get).toHaveBeenCalledTimes(1)
    expect(auth.signedIn).toBe(true)
    expect(auth.user?.username).toBe('alice')
  })

  it('treats an unreachable server as signed out', async () => {
    apiMock.get.mockRejectedValue(new Error('offline'))
    const auth = useAuthStore()
    await auth.ensureLoaded()
    expect(auth.ready).toBe(true)
    expect(auth.signedIn).toBe(false)
  })

  it('signs in, signs up and signs out', async () => {
    const auth = useAuthStore()
    apiMock.post.mockResolvedValueOnce({ user: alice })
    await auth.signIn('alice', 'Passw0rd!')
    expect(apiMock.post).toHaveBeenLastCalledWith('/auth/signin', {
      username: 'alice',
      password: 'Passw0rd!',
    })
    expect(auth.user).toEqual(alice)

    apiMock.post.mockResolvedValueOnce(undefined)
    await auth.signOut()
    expect(auth.user).toBeNull()

    apiMock.post.mockResolvedValueOnce({ user: alice })
    await auth.signUp('alice', 'Passw0rd!')
    expect(apiMock.post).toHaveBeenLastCalledWith('/auth/signup', {
      username: 'alice',
      password: 'Passw0rd!',
    })
    expect(auth.signedIn).toBe(true)
  })

  it('is signed out locally even if the sign-out request fails', async () => {
    const auth = useAuthStore()
    auth.user = alice
    apiMock.post.mockRejectedValueOnce(new Error('offline'))
    await auth.signOut().catch(() => undefined)
    expect(auth.user).toBeNull()
  })

  it('checks the session passively and tells an expiry from a sign-out (FIX-COM-02)', async () => {
    const auth = useAuthStore()
    apiMock.post.mockResolvedValueOnce({ user: alice })
    await auth.signIn('alice', 'Passw0rd!')
    apiMock.get.mockResolvedValueOnce({ user: null })
    expect(await auth.checkSession()).toBe(false)
    expect(apiMock.get).toHaveBeenLastCalledWith('/auth/me', { headers: { 'X-Session-Check': 'passive' } })
    apiMock.get.mockRejectedValueOnce(new Error('offline'))
    expect(await auth.checkSession()).toBe(true)

    auth.markSignedOut()
    expect(auth.endedTimes).toBe(1)
    expect(auth.signedIn).toBe(false)
    // Already signed out: nothing more ended.
    auth.markSignedOut()
    expect(auth.endedTimes).toBe(1)
  })
})
