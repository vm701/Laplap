import { defineAsyncComponent } from 'vue'
import type { LapDetail } from '@/api/community'
import type { ModalRoute, ProfileTab } from '@/lib/modalRoute'
import { useAuthStore } from '@/stores/auth'
import { useModalStore } from '@/stores/modals'

export interface LapDetailCallbacks {
  /** The lap's counters changed in the modal (likes, comments, downloads): lists can update their row. */
  onChange?: (detail: LapDetail) => void
  /** DEL-03: the lap was deleted or hidden meanwhile; the modal already told the user and closed itself. */
  onMissing?: () => void
}

const LapDetailModal = defineAsyncComponent(() => import('@/components/modals/LapDetailModal.vue'))
const UserProfileModal = defineAsyncComponent(() => import('@/components/modals/UserProfileModal.vue'))
const ProfileModal = defineAsyncComponent(() => import('@/components/profile/ProfileModal.vue'))

/**
 * Opens the profile and lap modals: lap details (C0001 / C0002), someone's profile (C0003) and my profile
 * (T0001–T0004). They stack (e.g. C0003 over T0002) and each one is mirrored in the URL (COM-06).
 * A screen that is already in the stack is never opened twice: the stack goes back to it (`openRouted`).
 */
export function useAppModals() {
  const modals = useModalStore()
  const auth = useAuthStore()

  function openLap(lapId: number, title = 'Lap', callbacks: LapDetailCallbacks = {}) {
    return modals.openRouted(
      LapDetailModal,
      { lapId, ...callbacks },
      { title, size: 'lg', route: { kind: 'lap', value: String(lapId) } },
    )
  }

  /** My profile modal on a tab (T0001 My laps by default, T0004 from the unread badge). */
  function openMe(tab: ProfileTab = 'laps') {
    return modals.openRouted(ProfileModal, { initialTab: tab }, { title: 'Profile', size: 'lg', route: { kind: 'me', value: tab } })
  }

  /** C0003 — or T0001 when it is my own username (C0003-04). */
  function openProfile(username: string) {
    const name = username.replace(/^@/, '').toLowerCase()
    if (!name) return
    if (auth.user && auth.user.username.toLowerCase() === name) return openMe('laps')
    return modals.openRouted(UserProfileModal, { username: name }, { title: 'Profile', size: 'md', route: { kind: 'user', value: name } })
  }

  /** Opens what a URL part names (links, reloads, the browser's forward button). */
  function openRoute(route: ModalRoute) {
    if (route.kind === 'lap') return openLap(Number(route.value))
    if (route.kind === 'user') return openProfile(route.value)
    return openMe(route.value as ProfileTab)
  }

  return { openLap, openMe, openProfile, openRoute }
}
