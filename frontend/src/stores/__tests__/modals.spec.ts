import { beforeEach, describe, expect, it } from 'vitest'
import { h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { MAX_MODALS, MAX_ROUTED_MODALS, type ModalRoute } from '@/lib/modalRoute'
import { useModalStore } from '@/stores/modals'

const Dummy = () => h('div')
const routes = () =>
  useModalStore()
    .entries.filter((e) => e.open)
    .map((e) => (e.options.route ? `${e.options.route.kind}.${e.options.route.value}` : 'plain'))
const openRoute = (route: ModalRoute) => useModalStore().openRouted(Dummy, {}, { route })

describe('routed modal stack (FIX-T0002-01, FIX-T0003-01)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('goes back to a screen already in the stack instead of stacking it again', () => {
    openRoute({ kind: 'me', value: 'following' })
    const star = openRoute({ kind: 'user', value: 'sd_star' })
    openRoute({ kind: 'lap', value: '34' })
    useModalStore().open(Dummy) // e.g. a dialog-like modal without a route
    const again = openRoute({ kind: 'user', value: 'sd_star' })
    expect(again.id).toBe(star.id)
    expect(routes()).toEqual(['me.following', 'user.sd_star'])
  })

  it('my profile is one modal: opening it again switches its tab', () => {
    openRoute({ kind: 'me', value: 'laps' })
    openRoute({ kind: 'lap', value: '1' })
    openRoute({ kind: 'me', value: 'notifications' })
    expect(routes()).toEqual(['me.notifications'])
  })

  it('never holds more routed modals than the URL can carry', () => {
    for (let i = 1; i <= MAX_ROUTED_MODALS + 3; i++) openRoute({ kind: 'lap', value: String(i) })
    const open = routes()
    expect(open).toHaveLength(MAX_ROUTED_MODALS)
    expect(open.at(-1)).toBe(`lap.${MAX_ROUTED_MODALS + 3}`)
  })
})

describe('modal stack limit (FIX2-17)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('never keeps more than MAX_MODALS open, of any kind; the bottom ones go first', () => {
    const modals = useModalStore()
    const results: Promise<unknown>[] = []
    for (let i = 1; i <= 40; i++) {
      const opened =
        i % 3 === 0
          ? modals.open(Dummy, {}, { title: `plain ${i}` })
          : modals.openRouted(Dummy, {}, { title: `lap ${i}`, route: { kind: 'lap', value: String(i) } })
      results.push(opened.result)
      expect(modals.entries.filter((e) => e.open).length).toBeLessThanOrEqual(MAX_MODALS)
    }
    expect(modals.entries).toHaveLength(MAX_MODALS) // dropped ones are removed at once, not kept for animation
    expect(modals.entries.at(-1)?.options.title).toBe('lap 40')
    return expect(Promise.all(results.slice(0, 36))).resolves.toBeDefined()
  })

  it('opening and closing many times leaves nothing behind', () => {
    const modals = useModalStore()
    for (let i = 0; i < 50; i++) {
      const { id } = modals.open(Dummy)
      modals.close(id)
      modals.remove(id) // what ModalHost does after the leave animation
    }
    expect(modals.entries).toEqual([])
  })
})
