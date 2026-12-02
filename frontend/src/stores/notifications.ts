import { defineStore } from 'pinia'
import { ref } from 'vue'
import { notificationsApi, type AppNotification } from '@/api/notifications'

const MAX_RETRY_DELAY = 30_000

/**
 * The unread badge (SB-02) and the real-time stream (12장). One `EventSource` per tab while the app screens are
 * open: `unread-count` sets the badge, `notification` goes to whoever listens (the open Notifications tab).
 * The browser reconnects by itself; when it gives up, we retry with backoff. Every (re)connection starts with
 * the current count, and we fetch it again on open as well (RT-03).
 *
 * While the Notifications tab is open the badge stays at 0 and new notifications are read at once (T0004-05).
 */
export const useNotificationsStore = defineStore('notifications', () => {
  const unread = ref(0)
  const tabOpen = ref(false)
  const connected = ref(false)
  const listeners = new Set<(n: AppNotification) => void>()
  let source: EventSource | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let attempts = 0
  let wanted = false

  function setCount(count: number) {
    unread.value = tabOpen.value ? 0 : count
  }

  async function refreshCount(): Promise<void> {
    try {
      setCount((await notificationsApi.unreadCount()).count)
    } catch {
      // A 401 signs the app out (and disconnects); anything else waits for the next event.
    }
  }

  function connect(): void {
    wanted = true
    if (source || typeof EventSource === 'undefined') return
    const es = new EventSource(notificationsApi.streamUrl, { withCredentials: true })
    source = es
    es.addEventListener('open', () => {
      attempts = 0
      connected.value = true
      void refreshCount()
    })
    es.addEventListener('unread-count', (event) => {
      setCount(parse<{ count: number }>(event)?.count ?? unread.value)
    })
    es.addEventListener('notification', (event) => {
      const n = parse<AppNotification>(event)
      if (!n) return
      listeners.forEach((listener) => listener(n))
      if (tabOpen.value) void notificationsApi.readAll().catch(() => undefined)
    })
    es.addEventListener('error', () => {
      connected.value = false
      // CONNECTING: the browser retries by itself. CLOSED: it gave up (e.g. a server error), so we retry.
      if (es.readyState === EventSource.CLOSED) {
        source = null
        retryLater()
      }
    })
  }

  function retryLater() {
    if (!wanted || retryTimer !== null) return
    const delay = Math.min(MAX_RETRY_DELAY, 1000 * 2 ** attempts) + Math.random() * 500
    attempts++
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (wanted) connect()
    }, delay)
  }

  function disconnect(): void {
    wanted = false
    source?.close()
    source = null
    connected.value = false
    if (retryTimer !== null) clearTimeout(retryTimer)
    retryTimer = null
    attempts = 0
  }

  /** Sign-out: nothing of the previous user stays. */
  function reset(): void {
    disconnect()
    unread.value = 0
    tabOpen.value = false
  }

  /** T0004-05: opening the tab reads everything and clears the badge. */
  async function openTab(): Promise<void> {
    tabOpen.value = true
    unread.value = 0
    await notificationsApi.readAll()
  }

  function closeTab(): void {
    tabOpen.value = false
  }

  function onNotification(listener: (n: AppNotification) => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { unread, tabOpen, connected, connect, disconnect, reset, refreshCount, openTab, closeTab, onNotification }
})

function parse<T>(event: Event): T | null {
  try {
    return JSON.parse((event as MessageEvent<string>).data) as T
  } catch {
    return null
  }
}
