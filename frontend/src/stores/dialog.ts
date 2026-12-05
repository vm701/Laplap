import { defineStore } from 'pinia'
import { ref } from 'vue'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'

export interface DialogAction<T = string> {
  label: string
  value: T
  variant?: ButtonVariant
}

export interface DialogRequest {
  id: number
  kind: 'alert' | 'confirm' | 'choose'
  title?: string
  message: string
  actions: DialogAction<unknown>[]
  /** Value returned when the dialog is dismissed (ESC, backdrop). */
  dismissValue: unknown
  resolve: (value: unknown) => void
}

export type ToastVariant = 'info' | 'success' | 'error'

export interface Toast {
  id: number
  message: string
  variant: ToastVariant
  action?: { label: string; onClick: () => void }
}

let nextId = 1

/** State behind useDialog(). Use the composable from components; this store is rendered by DialogHost. */
export const useDialogStore = defineStore('dialog', () => {
  const dialogs = ref<DialogRequest[]>([])
  const toasts = ref<Toast[]>([])
  const timers = new Map<number, ReturnType<typeof setTimeout>>()

  function request<T>(input: Omit<DialogRequest, 'id' | 'resolve'>): Promise<T> {
    return new Promise<T>((resolve) => {
      dialogs.value.push({ ...input, id: nextId++, resolve: resolve as (v: unknown) => void })
    })
  }

  function settle(id: number, value: unknown) {
    const index = dialogs.value.findIndex((d) => d.id === id)
    if (index === -1) return
    const [dialog] = dialogs.value.splice(index, 1)
    dialog!.resolve(value)
  }

  function dismiss(id: number) {
    const dialog = dialogs.value.find((d) => d.id === id)
    if (dialog) settle(id, dialog.dismissValue)
  }

  /** FIX2-02: the account changed; questions asked for the old one are answered with their dismiss value. */
  function dismissAll() {
    for (const dialog of [...dialogs.value]) settle(dialog.id, dialog.dismissValue)
  }

  function showToast(toast: Omit<Toast, 'id'>, durationMs: number): number {
    const id = nextId++
    toasts.value.push({ ...toast, id })
    if (durationMs > 0)
      timers.set(
        id,
        setTimeout(() => removeToast(id), durationMs),
      )
    return id
  }

  function removeToast(id: number) {
    const timer = timers.get(id)
    if (timer) clearTimeout(timer)
    timers.delete(id)
    const index = toasts.value.findIndex((t) => t.id === id)
    if (index !== -1) toasts.value.splice(index, 1)
  }

  return { dialogs, toasts, request, settle, dismiss, dismissAll, showToast, removeToast }
})
