import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installAccountReset } from '../accountReset'
import { useAuthStore } from '../auth'
import { useDialogStore } from '../dialog'
import { useEditorStore } from '../editor'
import { useLapsStore } from '../laps'
import { useModalStore } from '../modals'
import { useNotificationsStore } from '../notifications'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }))
vi.mock('@/utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/api')>()),
  api: apiMock,
}))

const alice = { id: 1, username: 'alice', profileImageUrl: null }
const bob = { id: 2, username: 'bob_2', profileImageUrl: null }
const lap = (id: number, title: string) => ({
  id,
  title,
  visibility: 'PRIVATE',
  createdAt: new Date().toISOString(),
  publishedAt: null,
  likeCount: 0,
  commentCount: 0,
  downloadCount: 0,
})

beforeEach(() => {
  setActivePinia(createPinia())
  for (const fn of Object.values(apiMock)) fn.mockReset()
})

/** Fills every per-account store the way a session of alice would. */
function aliceSession() {
  const auth = useAuthStore()
  auth.setUser(alice)
  const laps = useLapsStore()
  laps.recent = [lap(10, "alice's lap")] as never
  laps.loaded = true
  useNotificationsStore().unread = 3
  useModalStore().open({ template: '<div />' }, {}, { title: 'Profile' })
  const answer = useDialogStore().request<string>({ kind: 'confirm', message: 'Delete?', actions: [], dismissValue: 'no' })
  const editor = useEditorStore()
  editor.clipboard = [{ key: 'k', parentKey: null, content: 'secret', durationSec: 60, bgColor: null, textColor: null }]
  return { auth, laps, answer }
}

function expectNothingOfAlice() {
  const laps = useLapsStore()
  expect(laps.recent).toEqual([])
  expect(laps.loaded).toBe(false)
  expect(useNotificationsStore().unread).toBe(0)
  expect(useModalStore().entries).toEqual([])
  expect(useDialogStore().dialogs).toEqual([])
  expect(useEditorStore().clipboard).toEqual([])
}

describe('account switch (FIX2-02)', () => {
  it('signing out anywhere empties every per-account store', async () => {
    installAccountReset()
    const { auth, answer } = aliceSession()
    apiMock.post.mockResolvedValue(undefined)
    await auth.signOut()
    expectNothingOfAlice()
    await expect(answer).resolves.toBe('no')
  })

  it('an ended session (401) does the same', () => {
    installAccountReset()
    const { auth } = aliceSession()
    auth.markSignedOut()
    expectNothingOfAlice()
  })

  it('signing in as someone else over a live session does the same', async () => {
    installAccountReset()
    const { auth } = aliceSession()
    apiMock.post.mockResolvedValue({ user: bob })
    await auth.signIn('bob_2', 'Passw0rd!')
    expect(auth.user?.username).toBe('bob_2')
    expectNothingOfAlice()
  })

  it("drops alice's laps that arrive after she signed out", async () => {
    installAccountReset()
    const auth = useAuthStore()
    auth.setUser(alice)
    let deliver!: (value: unknown) => void
    apiMock.get.mockReturnValue(new Promise((resolve) => (deliver = resolve)))
    const laps = useLapsStore()
    const loading = laps.refresh()
    auth.markSignedOut()
    deliver({ items: [lap(10, "alice's lap")], nextCursor: null })
    await loading
    expect(laps.recent).toEqual([])
    expect(laps.loaded).toBe(false)
  })

  it('does nothing when someone signs in from signed out', () => {
    installAccountReset()
    const laps = useLapsStore()
    laps.loaded = true
    useAuthStore().setUser(bob)
    expect(laps.loaded).toBe(true)
  })
})
