import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ModalHost from '../ModalHost.vue'
import { useModalStore } from '@/stores/modals'
import { useCurrentModal } from '../modalContext'
import { installOverlayKeyboard } from '@/stores/overlay'

const Content = defineComponent({
  props: { label: { type: String, required: true } },
  setup(props) {
    const current = useCurrentModal()
    return () =>
      h('div', [
        h('span', { class: 'label' }, props.label),
        h('input', { class: 'first' }),
        h('button', { class: 'done', onClick: () => current.close('done') }, 'Done'),
      ])
  },
})

let wrapper: VueWrapper
let uninstall: () => void

function visibleLabels() {
  return Array.from(document.querySelectorAll('.label')).map((el) => el.textContent)
}

/** Transitions do not run in jsdom, so finish leave animations by removing closed entries. */
async function settle() {
  await flushPromises()
  const modals = useModalStore()
  for (const entry of [...modals.entries]) if (!entry.open) modals.remove(entry.id)
  await flushPromises()
}

describe('modal stack (COM-06)', () => {
  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(ModalHost, { global: { plugins: [pinia] }, attachTo: document.body })
    uninstall = installOverlayKeyboard()
  })

  afterEach(() => {
    uninstall()
    wrapper.unmount()
    document.body.innerHTML = ''
  })

  it('stacks modals and ESC closes only the top one', async () => {
    const modals = useModalStore()
    modals.open(Content, { label: 'T0002' }, { title: 'Profile' })
    await flushPromises()
    modals.open(Content, { label: 'C0003' }, { title: 'User' })
    await settle()
    expect(visibleLabels()).toEqual(['T0002', 'C0003'])

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await settle()
    expect(visibleLabels()).toEqual(['T0002'])

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await settle()
    expect(visibleLabels()).toEqual([])
  })

  it('closes with the X button and the backdrop', async () => {
    const modals = useModalStore()
    modals.open(Content, { label: 'A' })
    await settle()
    document.querySelector<HTMLElement>('[data-testid="modal-close"]')!.click()
    await settle()
    expect(visibleLabels()).toEqual([])

    modals.open(Content, { label: 'B' })
    await settle()
    const backdrop = document.querySelector<HTMLElement>('[data-testid="modal-backdrop"]')!
    backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await settle()
    expect(visibleLabels()).toEqual([])
  })

  it('backdrop click on a lower modal does not close it while another is on top', async () => {
    const modals = useModalStore()
    modals.open(Content, { label: 'bottom' })
    await flushPromises()
    modals.open(Content, { label: 'top' })
    await settle()
    const [bottomBackdrop] = document.querySelectorAll<HTMLElement>(
      '[data-testid="modal-backdrop"]',
    )
    bottomBackdrop!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await settle()
    expect(visibleLabels()).toEqual(['bottom', 'top'])
  })

  it('content can close its own modal with a result', async () => {
    const modals = useModalStore()
    const { result } = modals.open<string>(Content, { label: 'A' })
    await settle()
    document.querySelector<HTMLElement>('.done')!.click()
    expect(await result).toBe('done')
  })

  it('moves focus into the newest modal and traps Tab inside it', async () => {
    const modals = useModalStore()
    modals.open(Content, { label: 'A' }, { title: 'A' })
    await settle()
    const panel = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(panel.contains(document.activeElement)).toBe(true)

    const done = panel.querySelector<HTMLElement>('.done')!
    done.focus()
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    // Tab from the last focusable wraps to the first (the X button).
    expect(document.activeElement).toBe(panel.querySelector('[data-testid="modal-close"]'))
  })
})
