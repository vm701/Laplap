import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DialogHost from '@/components/dialog/DialogHost.vue'
import { useDialog } from '../useDialog'
import { installOverlayKeyboard } from '@/stores/overlay'

let wrapper: VueWrapper
let uninstall: () => void

function click(testId: string) {
  const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
  if (!el) throw new Error(`missing ${testId}`)
  el.click()
}

describe('useDialog (COM-05)', () => {
  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(DialogHost, { global: { plugins: [pinia] }, attachTo: document.body })
    uninstall = installOverlayKeyboard()
  })

  afterEach(() => {
    uninstall()
    wrapper.unmount()
    document.body.innerHTML = ''
  })

  it('alert resolves when OK is pressed', async () => {
    const done = vi.fn()
    useDialog().alert('Heads up').then(done)
    await flushPromises()
    expect(document.body.textContent).toContain('Heads up')
    click('dialog-action-0')
    await flushPromises()
    expect(done).toHaveBeenCalledOnce()
    expect(document.querySelector('[data-testid="dialog"]')).toBeNull()
  })

  it('confirm resolves true on confirm and false on cancel', async () => {
    const dialog = useDialog()
    const yes = dialog.confirm('Delete?')
    await flushPromises()
    click('dialog-action-1')
    expect(await yes).toBe(true)

    const no = dialog.confirm('Delete?')
    await flushPromises()
    click('dialog-action-0')
    expect(await no).toBe(false)
  })

  it('ESC dismisses a confirm as false', async () => {
    const result = useDialog().confirm('Leave?')
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(await result).toBe(false)
  })

  it('choose returns the chosen value or the dismiss value', async () => {
    const dialog = useDialog()
    const actions = [
      { label: 'Save', value: 'save' },
      { label: 'Discard', value: 'discard' },
      { label: 'Cancel', value: 'cancel' },
    ]
    const picked = dialog.choose('Unsaved changes', actions, { dismissValue: 'cancel' })
    await flushPromises()
    click('dialog-action-1')
    expect(await picked).toBe('discard')

    const dismissed = dialog.choose('Unsaved changes', actions, { dismissValue: 'cancel' })
    await flushPromises()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(await dismissed).toBe('cancel')
  })

  it('renders user text as text, never HTML (SEC-06)', async () => {
    useDialog().alert('<img src=x onerror=alert(1)>')
    await flushPromises()
    expect(document.querySelector('[data-testid="dialog"] img')).toBeNull()
    expect(document.body.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('toasts disappear after their duration', async () => {
    vi.useFakeTimers()
    const dialog = useDialog()
    dialog.toast('Saved', { duration: 1000 })
    dialog.toast('Sticky', { duration: 0 })
    await flushPromises()
    expect(document.querySelectorAll('[data-testid="toast"]')).toHaveLength(2)
    vi.advanceTimersByTime(1000)
    await flushPromises()
    expect(document.body.textContent).not.toContain('Saved')
    expect(document.body.textContent).toContain('Sticky')
    vi.useRealTimers()
  })
})
