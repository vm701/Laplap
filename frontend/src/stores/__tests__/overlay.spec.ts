import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { installOverlayKeyboard, useOverlayStore } from '../overlay'

describe('overlay stack (COM-06)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('closes only the top layer on ESC', () => {
    const overlay = useOverlayStore()
    const uninstall = installOverlayKeyboard()
    const closeBottom = vi.fn()
    const closeTop = vi.fn()
    overlay.push(closeBottom)
    const topId = overlay.push(closeTop)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

    expect(closeTop).toHaveBeenCalledOnce()
    expect(closeBottom).not.toHaveBeenCalled()
    overlay.remove(topId)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closeBottom).toHaveBeenCalledOnce()
    uninstall()
  })

  it('ignores ESC while an IME is composing', () => {
    const overlay = useOverlayStore()
    const uninstall = installOverlayKeyboard()
    const close = vi.fn()
    overlay.push(close)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }))
    expect(close).not.toHaveBeenCalled()
    uninstall()
  })

  it('tracks the top layer when a middle layer is removed', () => {
    const overlay = useOverlayStore()
    const a = overlay.push(() => {})
    const b = overlay.push(() => {})
    const c = overlay.push(() => {})
    overlay.remove(b)
    expect(overlay.isTop(c)).toBe(true)
    overlay.remove(c)
    expect(overlay.isTop(a)).toBe(true)
    expect(overlay.closeTop()).toBe(true)
  })

  it('locks body scroll while any layer is open', async () => {
    const overlay = useOverlayStore()
    const uninstall = installOverlayKeyboard()
    const id = overlay.push(() => {})
    await Promise.resolve()
    expect(document.body.style.overflow).toBe('hidden')
    overlay.remove(id)
    await Promise.resolve()
    expect(document.body.style.overflow).toBe('')
    uninstall()
  })
})
