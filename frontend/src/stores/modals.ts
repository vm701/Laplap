import { defineStore } from 'pinia'
import { markRaw, ref, type Component } from 'vue'

/**
 * Programmatic modal stack (COM-06). Screens such as P0001, T0001 or C0002 are opened with
 * `useModalStore().open(Component, props)` and rendered by <ModalHost>. A modal can open another
 * modal on top of itself (e.g. C0003 over T0002).
 */
export interface ModalOptions {
  title?: string
  size?: 'sm' | 'md' | 'lg'
  closeOnBackdrop?: boolean
}

export interface ModalEntry {
  id: number
  component: Component
  props: Record<string, unknown>
  options: ModalOptions
  /** false while the leave animation runs, then the entry is removed. */
  open: boolean
  resolve: (result: unknown) => void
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
    const id = nextId++
    let resolve!: (result: unknown) => void
    const result = new Promise<T | undefined>((r) => (resolve = r as (value: unknown) => void))
    entries.value.push({ id, component: markRaw(component), props, options, open: true, resolve })
    return { id, result }
  }

  /** Starts closing a modal. It is removed after its leave animation (see `remove`). */
  function close(id: number, result?: unknown) {
    const entry = entries.value.find((e) => e.id === id)
    if (!entry || !entry.open) return
    entry.open = false
    entry.resolve(result)
  }

  function closeTop(result?: unknown) {
    const top = [...entries.value].reverse().find((e) => e.open)
    if (top) close(top.id, result)
  }

  function closeAll() {
    for (const entry of entries.value) close(entry.id)
  }

  function remove(id: number) {
    const index = entries.value.findIndex((e) => e.id === id)
    if (index !== -1) entries.value.splice(index, 1)
  }

  return { entries, open, close, closeTop, closeAll, remove }
})
