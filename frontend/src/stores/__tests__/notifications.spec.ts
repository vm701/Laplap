import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { notificationsApi, type AppNotification } from '@/api/notifications'
import { useNotificationsStore } from '@/stores/notifications'

/** A scriptable EventSource. */
class FakeEventSource {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSED = 2
  static instances: FakeEventSource[] = []
  readyState = FakeEventSource.CONNECTING
  closed = false
  private listeners = new Map<string, ((e: Event) => void)[]>()
  constructor(public url: string) {
    FakeEventSource.instances.push(this)
  }
  addEventListener(type: string, fn: (e: Event) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn])
  }
  close() {
    this.closed = true
    this.readyState = FakeEventSource.CLOSED
  }
  emit(type: string, data?: unknown) {
    const event = data === undefined ? new Event(type) : new MessageEvent(type, { data: JSON.stringify(data) })
    this.listeners.get(type)?.forEach((fn) => fn(event))
  }
}

const note = { id: 5, type: 'LAP_LIKED', actor: { username: 'alice' } } as AppNotification

describe('notifications store (SB-02, RT-03)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('opens one stream, follows unread-count and re-reads the count on every (re)connection', async () => {
    const count = vi.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ count: 4 })
    const store = useNotificationsStore()
    store.connect()
    store.connect()
    expect(FakeEventSource.instances).toHaveLength(1)
    const es = FakeEventSource.instances[0]!
    es.emit('open')
    await vi.runAllTimersAsync()
    expect(count).toHaveBeenCalledTimes(1)
    expect(store.unread).toBe(4)
    es.emit('unread-count', { count: 9 })
    expect(store.unread).toBe(9)
    es.emit('open')
    await vi.runAllTimersAsync()
    expect(count).toHaveBeenCalledTimes(2)
  })

  it('reconnects with backoff when the browser gives up, and not after disconnect', async () => {
    vi.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ count: 0 })
    const store = useNotificationsStore()
    store.connect()
    const first = FakeEventSource.instances[0]!
    first.readyState = FakeEventSource.CLOSED
    first.emit('error')
    expect(store.connected).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(FakeEventSource.instances).toHaveLength(2)

    const second = FakeEventSource.instances[1]!
    second.readyState = FakeEventSource.CLOSED
    second.emit('error')
    store.disconnect()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(FakeEventSource.instances).toHaveLength(2)
  })

  it('keeps the badge at 0 and reads new ones at once while the tab is open (T0004-05)', async () => {
    vi.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ count: 0 })
    const readAll = vi.spyOn(notificationsApi, 'readAll').mockResolvedValue(undefined)
    const store = useNotificationsStore()
    store.connect()
    const es = FakeEventSource.instances[0]!
    const seen: number[] = []
    store.onNotification((n) => seen.push(n.id))

    es.emit('unread-count', { count: 3 })
    await store.openTab()
    expect(store.unread).toBe(0)
    expect(readAll).toHaveBeenCalledTimes(1)

    es.emit('notification', note)
    es.emit('unread-count', { count: 1 })
    expect(seen).toEqual([5])
    expect(readAll).toHaveBeenCalledTimes(2)
    expect(store.unread).toBe(0)

    store.closeTab()
    es.emit('unread-count', { count: 2 })
    expect(store.unread).toBe(2)
  })

  it('forgets everything on sign-out', () => {
    const store = useNotificationsStore()
    store.connect()
    FakeEventSource.instances[0]!.emit('unread-count', { count: 3 })
    store.reset()
    expect(store.unread).toBe(0)
    expect(FakeEventSource.instances[0]!.closed).toBe(true)
  })
})
