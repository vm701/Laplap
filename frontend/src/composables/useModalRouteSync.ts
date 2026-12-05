import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'
import {
  MODAL_QUERY,
  parseModalQuery,
  sameRoute,
  serializeModalRoutes,
  sharedDepth,
  urlChange,
  type ModalRoute,
} from '@/lib/modalRoute'
import { useModalStore } from '@/stores/modals'

/**
 * Marks history entries created by opening a modal with how many such pushes in a row led there, so closing
 * modals can go back over exactly those entries. (Older entries carry `true`, which counts as one.)
 */
const PUSHED = 'laplapModal'

/**
 * COM-06 (SHOULD): keeps the stack of profile and lap modals and the `?m=` query in step.
 *
 * - Opening a modal pushes a history entry; closing it (ESC, X, backdrop) goes back over that entry.
 * - The browser's back / forward buttons close or reopen modals; a link or a reload opens the stack it names.
 * - A tab change inside my profile replaces the entry (no history noise).
 *
 * Store → URL waits one task and stays out of the way while the router navigates or while a screen closes every
 * modal to go somewhere else (`closeAllAndGo`, e.g. Edit): that navigation decides the new location.
 */
export function useModalRouteSync(open: (route: ModalRoute) => void) {
  const modals = useModalStore()
  const router = useRouter()
  const route = useRoute()
  let navigating = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const openRouted = () => modals.entries.filter((e) => e.open && e.options.route)
  const storeRoutes = () => openRouted().map((e) => e.options.route as ModalRoute)
  const urlRoutes = () => parseModalQuery(route.query[MODAL_QUERY])

  function queryWith(routes: readonly ModalRoute[]): LocationQuery {
    const query: LocationQuery = { ...route.query }
    const value = serializeModalRoutes(routes)
    if (value) query[MODAL_QUERY] = value
    else delete query[MODAL_QUERY]
    return query
  }

  function pushedDepth(): number {
    const mark: unknown = window.history.state?.[PUSHED]
    if (mark === true) return 1
    return typeof mark === 'number' && mark > 0 ? mark : 0
  }

  function syncUrl() {
    timer = null
    if (navigating || modals.leaving) return
    const want = storeRoutes()
    const change = urlChange(urlRoutes(), want, pushedDepth())
    switch (change.action) {
      case 'push':
        void router.push({ query: queryWith(want), state: { [PUSHED]: pushedDepth() + 1 } })
        break
      case 'back':
        router.go(-change.steps)
        break
      case 'replace': {
        // FIX2-17: when the stack limit dropped the bottom modal, the history entries before this one name a stack
        // that no longer exists; closing modals must not go back into them (that would reopen the dropped modal).
        const url = urlRoutes()
        const bottom = url[0]
        const dropped =
          !!bottom && !want.some((r) => sameRoute(r, bottom) || (r.kind === 'me' && bottom.kind === 'me'))
        void router.replace({ query: queryWith(want), state: { [PUSHED]: dropped ? 0 : pushedDepth() } })
        break
      }
      default:
        break
    }
  }

  function schedule() {
    timer ??= setTimeout(syncUrl, 0)
  }

  /** URL → store: close what the URL no longer names, open what it newly names. */
  function applyUrl() {
    const want = urlRoutes()
    const entries = openRouted()
    const have = entries.map((e) => e.options.route as ModalRoute)
    let shared = sharedDepth(have, want)
    // Same profile modal on another tab: switch the tab instead of reopening it.
    const mine = entries[shared]
    if (mine && have[shared]?.kind === 'me' && want[shared]?.kind === 'me' && shared === have.length - 1) {
      modals.setRoute(mine.id, want[shared] as ModalRoute)
      shared++
    }
    for (const entry of entries.slice(shared).reverse()) modals.close(entry.id)
    for (const next of want.slice(shared)) open(next)
  }

  const stopBefore = router.beforeEach(() => {
    navigating = true
  })
  const stopAfter = router.afterEach(() => {
    navigating = false
    schedule()
  })

  watch(() => serializeModalRoutes(storeRoutes()) ?? '', schedule)
  // A navigation away that was cancelled (e.g. "Cancel" on unsaved changes) leaves a stale `?m=` behind.
  watch(
    () => modals.leaving,
    (leaving) => {
      if (!leaving) schedule()
    },
  )
  watch(
    () => route.query[MODAL_QUERY],
    () => {
      if (!navigating) applyUrl()
    },
  )

  onMounted(applyUrl)
  onBeforeUnmount(() => {
    stopBefore()
    stopAfter()
    if (timer !== null) clearTimeout(timer)
  })
}
