import { watch, type WatchStopHandle } from 'vue'
import { useAuthStore } from './auth'
import { useDialogStore } from './dialog'
import { useEditorStore } from './editor'
import { useLapsStore } from './laps'
import { useModalStore } from './modals'
import { useNotificationsStore } from './notifications'

/**
 * FIX2-02: nothing of one account may stay on screen for the next one. Every store that holds per-account data
 * is emptied here, and `installAccountReset` calls this whenever the signed-in user changes — Sign out from the
 * sidebar or the landing page, an ended session (401 / expiry), a sign-in or a sign-up over another account.
 *
 * - sidebar laps (in-flight loads of the old account are dropped too)
 * - notification badge and the real-time stream
 * - open modals (profiles, laps, history, View all) and open dialogs
 * - the editor's app-wide clipboard and the "keep this state on the next screen" flag
 *
 * The editor's own content is not touched here: the editor screen loads the lap again whenever it is opened
 * (FIX-M0005-22), and clearing it under a still-open editor would drop the draft backup written on expiry.
 * Local backups (M0005-22) are keyed by user id; the sidebar's open/width are device settings, not account data.
 */
export function resetAccountState(): void {
  useModalStore().clear()
  useDialogStore().dismissAll()
  useLapsStore().reset()
  useNotificationsStore().reset()
  const editor = useEditorStore()
  editor.clipboard = []
  editor.keepOnNextMount = false
}

/** Runs `resetAccountState` synchronously whenever the signed-in user changes away from someone. */
export function installAccountReset(): WatchStopHandle {
  const auth = useAuthStore()
  return watch(
    () => auth.user?.id ?? null,
    (now, before) => {
      if (before !== null && now !== before) resetAccountState()
    },
    { flush: 'sync' },
  )
}
