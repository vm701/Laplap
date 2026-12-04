import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/utils/api'

export interface User {
  id: number
  username: string
  profileImageUrl: string | null
}

interface MeResponse {
  user: User | null
}

/** The signed-in user (session cookie, SEC-02). Loaded once when the app starts. */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const ready = ref(false)
  let loading: Promise<void> | null = null

  const signedIn = computed(() => user.value !== null)

  /** Loads the current session once; later calls reuse the result. */
  function ensureLoaded(): Promise<void> {
    if (ready.value) return Promise.resolve()
    loading ??= reload()
    return loading
  }

  async function reload(): Promise<void> {
    try {
      const me = await api.get<MeResponse>('/auth/me')
      user.value = me.user
    } catch {
      // Server unreachable: behave as signed out; protected pages send people to sign in.
      user.value = null
    } finally {
      ready.value = true
      loading = null
    }
  }

  async function signIn(username: string, password: string): Promise<User> {
    const me = await api.post<MeResponse>('/auth/signin', { username, password })
    user.value = me.user
    return me.user as User
  }

  /** M0003-05: a successful sign-up also signs in. */
  async function signUp(username: string, password: string): Promise<User> {
    const me = await api.post<MeResponse>('/auth/signup', { username, password })
    user.value = me.user
    return me.user as User
  }

  async function signOut(): Promise<void> {
    try {
      await api.post('/auth/signout')
    } finally {
      user.value = null
    }
  }

  /**
   * FIX-COM-02: asks whether the sign-in is still valid without counting as activity (the server ends idle
   * sign-ins). False when it has ended; a network error counts as still signed in.
   */
  async function checkSession(): Promise<boolean> {
    try {
      const me = await api.get<MeResponse>('/auth/me', { headers: { 'X-Session-Check': 'passive' } })
      return me.user !== null
    } catch {
      return true
    }
  }

  /** Counts sign-ins that ended by themselves (401 / expiry, not Sign out): screens can save drafts first. */
  const endedTimes = ref(0)

  /** The server said the session is gone (401). */
  function markSignedOut(): void {
    if (user.value) endedTimes.value++ // watchers still see the user here
    user.value = null
  }

  /** The server sent a newer copy of me (e.g. after a profile image change, T-02). */
  function setUser(next: User): void {
    user.value = next
  }

  return {
    user,
    ready,
    signedIn,
    ensureLoaded,
    reload,
    signIn,
    signUp,
    signOut,
    checkSession,
    endedTimes,
    markSignedOut,
    setUser,
  }
})
