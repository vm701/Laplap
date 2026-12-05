import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PasswordField from '../PasswordField.vue'

function field(noPaste: boolean) {
  return mount(PasswordField, { props: { id: 'pw', label: 'Confirm password', modelValue: '', noPaste } })
}

describe('PasswordField (FIX2-01)', () => {
  it('ignores paste and dropped text when it is a confirm field', async () => {
    const input = field(true).get('input')
    for (const type of ['paste', 'drop']) {
      const event = new Event(type, { cancelable: true })
      input.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
  })

  it('still takes paste in other password fields', () => {
    const input = field(false).get('input')
    const event = new Event('paste', { cancelable: true })
    input.element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })
})
