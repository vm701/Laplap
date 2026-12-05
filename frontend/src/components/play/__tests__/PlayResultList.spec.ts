import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PlayResultList, { type ResultRow } from '@/components/play/PlayResultList.vue'

const rows: ResultRow[] = [
  { label: '1', depth: 1, content: 'Intro', plannedSec: 60, actualSec: 58, result: 'DONE', timedOut: false },
  { label: '1-1', depth: 2, content: 'Detail', plannedSec: 30, actualSec: 30, result: null, timedOut: true },
  { label: '2', depth: 1, content: 'Count up', plannedSec: 0, actualSec: 75, result: 'FAILED', timedOut: false },
  { label: '3', depth: 1, content: '', plannedSec: 10, actualSec: null, result: null, timedOut: false },
]

describe('PlayResultList (M0006-11, P0001-03)', () => {
  it('shows number, content, actual / planned time, ⏱ and results', () => {
    const wrapper = mount(PlayResultList, { props: { rows } })
    const items = wrapper.findAll('li')
    expect(items).toHaveLength(4)
    expect(items[0]!.text()).toContain('1.')
    expect(items[0]!.text()).toContain('00:00:58')
    expect(items[0]!.text()).toContain('/ 00:01:00')
    expect(items[1]!.classes()).toContain('sub')
    expect(items[1]!.find('[aria-label="Time ran out"]').exists()).toBe(true)
    expect(items[2]!.text()).toContain('no limit')
    expect(items[3]!.text()).toContain('--:--:--')
    expect(items[3]!.text()).toContain('Untitled item')
    expect(wrapper.findAll('[aria-label="Done"]')).toHaveLength(1)
    expect(wrapper.findAll('[aria-label="No result"]')).toHaveLength(2)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('renders content as text, never as HTML (SEC-06)', () => {
    const wrapper = mount(PlayResultList, {
      props: { rows: [{ ...rows[0]!, content: '<img src=x onerror=alert(1)>' }] },
    })
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>')
  })

  it('emits toggles when editable', async () => {
    const wrapper = mount(PlayResultList, { props: { rows, editable: true } })
    const marks = wrapper.findAll('li')[1]!.findAll('button')
    await marks[0]!.trigger('click')
    await marks[1]!.trigger('click')
    expect(wrapper.emitted('toggle')).toEqual([
      [1, 'DONE'],
      [1, 'FAILED'],
    ])
    expect(wrapper.findAll('li')[0]!.find('[aria-pressed="true"]').attributes('aria-label')).toBe('Done')
  })

  it('after an early end, items never reached cannot get a result (FIX2-09)', async () => {
    const wrapper = mount(PlayResultList, { props: { rows, editable: true, lockUnreached: true } })
    const unreached = wrapper.findAll('li')[3]!
    expect(unreached.classes()).toContain('unreached')
    for (const button of unreached.findAll('button')) {
      expect(button.attributes('disabled')).toBeDefined()
      await button.trigger('click')
    }
    expect(wrapper.emitted('toggle')).toBeUndefined()
    // Reached items stay editable.
    await wrapper.findAll('li')[1]!.findAll('button')[0]!.trigger('click')
    expect(wrapper.emitted('toggle')).toEqual([[1, 'DONE']])
  })
})
