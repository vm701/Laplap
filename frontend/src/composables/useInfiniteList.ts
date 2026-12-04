import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import type { Page } from '@/api/laps'

/**
 * Cursor-based infinite list (COM-07, COM-08). `fetchPage(cursor, signal)` loads one page; `reset()`
 * starts over (e.g. when filters change) and cancels a request that is still running.
 * Bind `sentinel` to an element at the end of the list: it loads the next page when it scrolls into view.
 */
export function useInfiniteList<T>(fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<Page<T>>) {
  const items = shallowRef<T[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const done = ref(false)
  const loadedOnce = ref(false)
  /** A `refresh()` is running: the old rows are still on screen (dimmed by the view) until the new ones arrive. */
  const refreshing = ref(false)
  const sentinel: Ref<HTMLElement | null> = ref(null)
  let cursor: string | null = null
  let controller: AbortController | null = null
  let observer: IntersectionObserver | null = null

  async function loadMore(): Promise<void> {
    if (loading.value || done.value) return
    controller = new AbortController()
    const signal = controller.signal
    loading.value = true
    error.value = null
    try {
      const page = await fetchPage(cursor, signal)
      if (signal.aborted) return
      items.value = [...items.value, ...page.items]
      cursor = page.nextCursor
      done.value = page.nextCursor === null
      loadedOnce.value = true
    } catch (e) {
      if (signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return
      error.value = e instanceof Error ? e.message : 'Could not load the list.'
    } finally {
      if (!signal.aborted) loading.value = false
    }
    // Keep filling while the end of the list is still visible (short pages on tall screens).
    if (!done.value && !error.value && isSentinelVisible()) void loadMore()
  }

  function isSentinelVisible(): boolean {
    const el = sentinel.value
    if (!el || typeof el.getBoundingClientRect !== 'function') return false
    const rect = el.getBoundingClientRect()
    return rect.top < window.innerHeight && rect.bottom >= 0 && rect.height >= 0 && el.isConnected
  }

  function reset(): Promise<void> {
    controller?.abort()
    items.value = []
    cursor = null
    done.value = false
    error.value = null
    loading.value = false
    loadedOnce.value = false
    refreshing.value = false
    return loadMore()
  }

  /**
   * FIX-P0002-03 / FIX-COM-03: like `reset()`, but the rows on screen stay until the first new page has arrived
   * and are then swapped in one step — no flash of skeletons and no collapsing height when a filter changes.
   */
  async function refresh(): Promise<void> {
    if (!loadedOnce.value) return reset()
    controller?.abort()
    const ctl = new AbortController()
    controller = ctl
    refreshing.value = true
    loading.value = true
    error.value = null
    try {
      const page = await fetchPage(null, ctl.signal)
      if (ctl.signal.aborted) return
      items.value = page.items
      cursor = page.nextCursor
      done.value = page.nextCursor === null
    } catch (e) {
      if (ctl.signal.aborted || (e instanceof DOMException && e.name === 'AbortError')) return
      error.value = e instanceof Error ? e.message : 'Could not load the list.'
    } finally {
      if (!ctl.signal.aborted) {
        loading.value = false
        refreshing.value = false
      }
    }
    if (!done.value && !error.value && isSentinelVisible()) void loadMore()
  }

  function retry(): Promise<void> {
    error.value = null
    return loadMore()
  }

  watch(sentinel, (el) => {
    observer?.disconnect()
    if (!el || typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadMore()
    })
    observer.observe(el)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    controller?.abort()
  })

  return { items, loading, error, done, loadedOnce, refreshing, sentinel, loadMore, reset, refresh, retry }
}
