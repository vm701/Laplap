import { computed, inject, type InjectionKey } from 'vue'
import type { ModalRoute } from '@/lib/modalRoute'
import { useModalStore } from '@/stores/modals'

export const MODAL_ID_KEY: InjectionKey<number | null> = Symbol('laplap-modal-id')

/** Inside a modal opened with useModalStore().open(): close it, rename it, or change its URL part. */
export function useCurrentModal() {
  const id = inject(MODAL_ID_KEY, null)
  const modals = useModalStore()
  return {
    id,
    /** This modal's part of the URL (COM-06), if it has one. */
    route: computed(() => modals.entries.find((e) => e.id === id)?.options.route),
    close(result?: unknown) {
      if (id !== null) modals.close(id, result)
    },
    setTitle(title: string) {
      if (id !== null) modals.setTitle(id, title)
    },
    setRoute(route: ModalRoute) {
      if (id !== null) modals.setRoute(id, route)
    },
  }
}
