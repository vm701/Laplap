import { inject, type InjectionKey } from 'vue'
import { useModalStore } from '@/stores/modals'

export const MODAL_ID_KEY: InjectionKey<number | null> = Symbol('laplap-modal-id')

/** Inside a modal opened with useModalStore().open(), closes that modal. */
export function useCurrentModal() {
  const id = inject(MODAL_ID_KEY, null)
  const modals = useModalStore()
  return {
    id,
    close(result?: unknown) {
      if (id !== null) modals.close(id, result)
    },
  }
}
