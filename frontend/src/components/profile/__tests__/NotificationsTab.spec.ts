import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import NotificationsTab from '@/components/profile/NotificationsTab.vue'
import { notificationsApi, type AppNotification } from '@/api/notifications'
import { useNotificationsStore } from '@/stores/notifications'

type ListPage = Awaited<ReturnType<typeof notificationsApi.list>>

describe('NotificationsTab (T0004-05)', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('opening the tab marks it open and reads all', async () => {
    vi.spyOn(notificationsApi, 'list').mockResolvedValue({ items: [] as AppNotification[], nextCursor: null })
    const readAll = vi.spyOn(notificationsApi, 'readAll').mockResolvedValue(undefined as never)
    const store = useNotificationsStore()
    const wrapper = mount(NotificationsTab)
    await flushPromises()
    expect(store.tabOpen).toBe(true)
    expect(readAll).toHaveBeenCalledOnce()
    wrapper.unmount()
    expect(store.tabOpen).toBe(false)
  })

  it('closed before the list loaded: the tab does not stay open and reads nothing', async () => {
    let resolve!: (page: ListPage) => void
    vi.spyOn(notificationsApi, 'list').mockReturnValue(new Promise<ListPage>((r) => (resolve = r)))
    const readAll = vi.spyOn(notificationsApi, 'readAll').mockResolvedValue(undefined as never)
    const store = useNotificationsStore()
    const wrapper = mount(NotificationsTab)
    wrapper.unmount()
    resolve({ items: [], nextCursor: null })
    await flushPromises()
    expect(store.tabOpen).toBe(false)
    expect(readAll).not.toHaveBeenCalled()
  })
})
