import { defineAsyncComponent } from 'vue'
import type { LapDetail } from '@/api/community'
import { useDialog } from '@/composables/useDialog'
import { useModalStore } from '@/stores/modals'

export interface LapDetailCallbacks {
  /** The lap's counters changed in the modal (likes, comments, downloads): lists can update their row. */
  onChange?: (detail: LapDetail) => void
  /** DEL-03: the lap was deleted or hidden meanwhile; the modal already told the user and closed itself. */
  onMissing?: () => void
}

const LapDetailModal = defineAsyncComponent(() => import('@/components/modals/LapDetailModal.vue'))

/**
 * Opens lap details (C0001 / C0002) and, until profiles land in M6, stands in for C0003.
 * Modals stack, so a detail can open another detail (the original of a copy, C0002-07).
 */
export function useLapDetail() {
  const modals = useModalStore()
  const dialog = useDialog()

  function openLap(lapId: number, title: string, callbacks: LapDetailCallbacks = {}) {
    return modals.open(LapDetailModal, { lapId, ...callbacks }, { title, size: 'lg' })
  }

  /** C0003 arrives with M6 (profiles, follows). */
  function openProfile(username: string) {
    dialog.toast(`Profiles are coming soon. (@${username})`, { variant: 'info' })
  }

  return { openLap, openProfile }
}
