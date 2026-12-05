import { defineStore } from 'pinia'
import { markRaw, ref, type Component } from 'vue'
import { MAX_MODALS, sameRoute, type ModalRoute } from '@/lib/modalRoute'

/**
 * Programmatic modal stack (COM-06). Screens such as P0001, T0001 or C0002 are opened with
 * `useModalStore().open(Component, props)` and rendered by <ModalHost>. A modal can open another
 * modal on top of itself (e.g. C0003 over T0002).
 */
export interface ModalOptions {
  title?: string
  size?: 'sm' | 'md' | 'lg'
  closeOnBackdrop?: boolean
  /** COM-06: profile and lap modals appear in the URL (`?m=`), see useModalRouteSync. */
  route?: ModalRoute
}

export interface ModalEntry {
  id: number
  component: Component
  props: Record<string, unknown>
  options: ModalOptions
  /** false while the leave animation runs, then the entry is removed. */
  open: boolean
  resolve: (result: unknown) => void
  result: Promise<unknown>
}

export interface OpenedModal<T = unknown> {
  id: number
  /** Resolves when the modal closes, with the value passed to close(), or undefined. */
  result: Promise<T | undefined>
}

let nextId = 1

export const useModalStore = defineStore('modals', () => {
  const entries = ref<ModalEntry[]>([])

  function open<T = unknown>(
    component: Component,
    props: Record<string, unknown> = {},
    options: ModalOptions = {},
  ): OpenedModal<T> {
    // FIX2-17: never more than MAX_MODALS open; the bottom ones (hidden under the others) go first, at once.
    const live = entries.value.filter((e) => e.open)
    for (const old of live.slice(0, Math.max(0, live.length - MAX_MODALS + 1))) drop(old.id)
    const id = nextId++
    let resolve!: (result: unknown) => void
    const result = new Promise<T | undefined>((r) => (resolve = r as (value: unknown) => void))
    entries.value.push({ id, component: markRaw(component), props, options, open: true, resolve, result })
    return { id, result }
  }

  /**
   * FIX-T0002-01 / FIX-T0003-01: opens a profile or lap modal without letting the stack repeat itself.
   * - The same screen is already open somewhere in the stack (same `kind.value`; my profile on any tab) → go back
   *   to it: everything above it closes, and my profile switches to the asked tab. Profile → lap → profile → lap
   *   therefore never grows the stack or the URL.
   * - Otherwise it opens on top. FIX2-17: like every modal, at most `MAX_MODALS` stay open — the bottom one closes.
   */
  function openRouted<T = unknown>(
    component: Component,
    props: Record<string, unknown>,
    options: ModalOptions & { route: ModalRoute },
  ): OpenedModal<T> {
    const want = options.route
    const live = entries.value.filter((e) => e.open)
    const routed = live.filter((e) => e.options.route)
    const existing = routed.find((e) => {
      const route = e.options.route as ModalRoute
      return want.kind === 'me' ? route.kind === 'me' : sameRoute(route, want)
    })
    if (existing) {
      closeAbove(live, existing)
      if (want.kind === 'me') setRoute(existing.id, want)
      return { id: existing.id, result: existing.result as Promise<T | undefined> }
    }
    return open<T>(component, props, options)
  }

  /** Closes, top first, every open modal stacked above `entry`. */
  function closeAbove(live: ModalEntry[], entry: ModalEntry) {
    const above = live.slice(live.indexOf(entry) + 1)
    for (const e of above.reverse()) close(e.id)
  }

  /** Starts closing a modal. It is removed after its leave animation (see `remove`). */
  function close(id: number, result?: unknown) {
    const entry = entries.value.find((e) => e.id === id)
    if (!entry || !entry.open) return
    entry.open = false
    entry.resolve(result)
  }

  /** FIX2-17: removes a covered modal at once (no leave animation: nobody can see it). */
  function drop(id: number) {
    const index = entries.value.findIndex((e) => e.id === id)
    if (index === -1) return
    const [entry] = entries.value.splice(index, 1)
    if (entry!.open) entry!.resolve(undefined)
  }

  function closeTop(result?: unknown) {
    const top = [...entries.value].reverse().find((e) => e.open)
    if (top) close(top.id, result)
  }

  function closeAll() {
    for (const entry of entries.value) close(entry.id)
  }

  /** FIX2-02: the account changed — every modal goes at once, without its leave animation. */
  function clear() {
    const all = entries.value
    entries.value = []
    for (const entry of all) if (entry.open) entry.resolve(undefined)
  }

  /** True while `closeAllAndGo` navigates: the URL sync (COM-06) leaves the location to that navigation. */
  const leaving = ref(false)

  /** Closes every modal and goes somewhere else (e.g. Edit → the editor). */
  async function closeAllAndGo(go: () => Promise<unknown>): Promise<void> {
    leaving.value = true
    closeAll()
    try {
      await go()
    } finally {
      leaving.value = false
    }
  }

  /** A modal whose URL part changes while it stays open (a profile tab). */
  function setRoute(id: number, route: ModalRoute) {
    const entry = entries.value.find((e) => e.id === id)
    if (entry?.options.route) entry.options.route = route
  }

  function setTitle(id: number, title: string) {
    const entry = entries.value.find((e) => e.id === id)
    if (entry) entry.options.title = title
  }

  function remove(id: number) {
    const index = entries.value.findIndex((e) => e.id === id)
    if (index !== -1) entries.value.splice(index, 1)
  }

  return { entries, leaving, open, openRouted, close, closeTop, closeAll, clear, closeAllAndGo, setRoute, setTitle, remove }
})
