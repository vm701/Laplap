import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/**
 * One stack for everything that floats above the page: modals (COM-06) and dialogs (COM-05).
 * ESC always closes the top layer only, so a dialog opened over a modal closes first.
 */
export interface OverlayLayer {
  id: number
  close: () => void
}

let nextId = 1

export const useOverlayStore = defineStore('overlay', () => {
  const layers = ref<OverlayLayer[]>([])

  const topId = computed(() => layers.value.at(-1)?.id ?? null)
  const isOpen = computed(() => layers.value.length > 0)

  /** Registers a layer and returns its id. `close` is called when the user dismisses it with ESC. */
  function push(close: () => void): number {
    const id = nextId++
    layers.value.push({ id, close })
    return id
  }

  function remove(id: number) {
    const index = layers.value.findIndex((l) => l.id === id)
    if (index !== -1) layers.value.splice(index, 1)
  }

  function isTop(id: number) {
    return topId.value === id
  }

  /** Closes the top layer. Returns true if something was closed. */
  function closeTop(): boolean {
    const top = layers.value.at(-1)
    if (!top) return false
    top.close()
    return true
  }

  return { layers, topId, isOpen, push, remove, isTop, closeTop }
})

/**
 * Installs the global ESC handler and body scroll lock. Call once from App.vue.
 * Returns a function that removes the handler.
 */
export function installOverlayKeyboard(): () => void {
  const overlay = useOverlayStore()
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.isComposing) return
    if (overlay.closeTop()) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  window.addEventListener('keydown', onKeydown, true)
  const stop = overlay.$subscribe(() => {
    document.body.style.overflow = overlay.isOpen ? 'hidden' : ''
  })
  return () => {
    window.removeEventListener('keydown', onKeydown, true)
    stop()
  }
}
