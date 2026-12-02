import {
  useDialogStore,
  type ButtonVariant,
  type DialogAction,
  type ToastVariant,
} from '@/stores/dialog'

/**
 * App-wide dialogs (COM-05). Never use window.alert / confirm / prompt (REQUIREMENTS 4장 규칙 2).
 *
 *   const dialog = useDialog()
 *   await dialog.alert("This lap doesn't exist or has been deleted.")
 *   if (await dialog.confirm('Delete this lap?', { confirmText: 'Delete', danger: true })) { ... }
 *   const choice = await dialog.choose('You have unsaved changes.', [
 *     { label: 'Save', value: 'save', variant: 'primary' },
 *     { label: 'Discard', value: 'discard', variant: 'danger' },
 *     { label: 'Cancel', value: 'cancel', variant: 'ghost' },
 *   ], { dismissValue: 'cancel' })
 *   dialog.toast('Saved to your laps', { variant: 'success', action: { label: 'Open', onClick } })
 */
export interface AlertOptions {
  title?: string
  okText?: string
}

export interface ConfirmOptions {
  title?: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

export interface ChooseOptions<T> {
  title?: string
  /** Returned when the user presses ESC or clicks the backdrop. Defaults to null. */
  dismissValue?: T | null
}

export interface ToastOptions {
  variant?: ToastVariant
  /** Milliseconds before the toast disappears. 0 keeps it until closed. Default 4000. */
  duration?: number
  action?: { label: string; onClick: () => void }
}

export function useDialog() {
  const store = useDialogStore()

  function alert(message: string, options: AlertOptions = {}): Promise<void> {
    return store.request<void>({
      kind: 'alert',
      title: options.title,
      message,
      actions: [{ label: options.okText ?? 'OK', value: undefined, variant: 'primary' }],
      dismissValue: undefined,
    })
  }

  function confirm(message: string, options: ConfirmOptions = {}): Promise<boolean> {
    const confirmVariant: ButtonVariant = options.danger ? 'danger' : 'primary'
    return store.request<boolean>({
      kind: 'confirm',
      title: options.title,
      message,
      actions: [
        { label: options.cancelText ?? 'Cancel', value: false, variant: 'secondary' },
        { label: options.confirmText ?? 'OK', value: true, variant: confirmVariant },
      ],
      dismissValue: false,
    })
  }

  function choose<T>(
    message: string,
    actions: DialogAction<T>[],
    options: ChooseOptions<T> = {},
  ): Promise<T | null> {
    return store.request<T | null>({
      kind: 'choose',
      title: options.title,
      message,
      actions,
      dismissValue: options.dismissValue ?? null,
    })
  }

  function toast(message: string, options: ToastOptions = {}): number {
    return store.showToast(
      { message, variant: options.variant ?? 'info', action: options.action },
      options.duration ?? 4000,
    )
  }

  return { alert, confirm, choose, toast, dismissToast: store.removeToast }
}
