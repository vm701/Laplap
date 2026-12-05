import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createWebHistory, type Router } from 'vue-router'
import { useModalRouteSync } from '@/composables/useModalRouteSync'
import type { ModalRoute } from '@/lib/modalRoute'
import { useModalStore } from '@/stores/modals'

const Dummy = () => h('div')

function openRoute(route: ModalRoute) {
  useModalStore().openRouted(Dummy, {}, { title: `${route.kind} ${route.value}`, route })
}

const tick = async () => {
  await new Promise((r) => setTimeout(r, 0))
  await flushPromises()
}

/** Waits until the router shows `?m=value` (or no modal) — navigations finish asynchronously. */
async function urlIs(router: Router, value: string | undefined) {
  await vi.waitFor(() => expect(router.currentRoute.value.query.m).toBe(value))
  await tick()
}

async function setup(path = '/app/laps/new') {
  window.history.replaceState(null, '', '/')
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      { path: '/', component: Dummy },
      { path: '/app/laps/new', component: Dummy },
      { path: '/app/community', component: Dummy },
    ],
  })
  await router.push(path)
  const Host = defineComponent({
    setup() {
      useModalRouteSync(openRoute)
      return () => h('div')
    },
  })
  const wrapper = mount(Host, { global: { plugins: [router] } })
  await tick()
  return { router, wrapper, modals: useModalStore() }
}

const titles = () =>
  useModalStore()
    .entries.filter((e) => e.open)
    .map((e) => e.options.title)

describe('modals in the URL (COM-06)', () => {
  beforeEach(() => setActivePinia(createPinia()))
  let unmount: (() => void) | null = null
  afterEach(() => {
    unmount?.()
    vi.restoreAllMocks()
  })

  it('opening pushes, closing goes back over that entry', async () => {
    const { router, wrapper } = await setup()
    unmount = () => wrapper.unmount()
    const push = vi.spyOn(router, 'push')
    const goSpy = vi.spyOn(router, 'go')
    openRoute({ kind: 'lap', value: '7' })
    await urlIs(router, 'lap.7')
    expect(router.currentRoute.value.path).toBe('/app/laps/new')

    openRoute({ kind: 'user', value: 'alice' })
    await urlIs(router, 'lap.7~user.alice')
    expect(push).toHaveBeenCalledTimes(2)

    useModalStore().closeTop()
    await urlIs(router, 'lap.7')
    expect(goSpy).toHaveBeenCalledWith(-1)
    expect(titles()).toEqual(['lap 7'])
  })

  it('profile ↔ lap back and forth never grows the stack, the URL or the history (FIX-T0002-01)', async () => {
    const { router, wrapper } = await setup()
    unmount = () => wrapper.unmount()
    openRoute({ kind: 'me', value: 'following' })
    await urlIs(router, 'me.following')
    openRoute({ kind: 'user', value: 'sd_star' })
    await urlIs(router, 'me.following~user.sd_star')
    const historyLength = window.history.length
    for (let i = 0; i < 4; i++) {
      openRoute({ kind: 'lap', value: '34' })
      await urlIs(router, 'me.following~user.sd_star~lap.34')
      openRoute({ kind: 'user', value: 'sd_star' })
      await urlIs(router, 'me.following~user.sd_star')
    }
    expect(titles()).toEqual(['me following', 'user sd_star'])
    // Going back to the profile went back over the lap's entry instead of adding new ones.
    expect(window.history.length).toBeLessThanOrEqual(historyLength + 1)
    // Back and ESC still walk the stack naturally.
    router.back()
    await urlIs(router, 'me.following')
    expect(titles()).toEqual(['me following'])
    useModalStore().closeTop()
    await urlIs(router, undefined)
  })

  it('closing after the stack limit dropped the bottom modal never brings it back (FIX2-17)', async () => {
    const { router, wrapper } = await setup()
    unmount = () => wrapper.unmount()
    openRoute({ kind: 'user', value: 'alice' })
    await urlIs(router, 'user.alice')
    for (const id of ['1', '2', '3']) openRoute({ kind: 'lap', value: id })
    await urlIs(router, 'user.alice~lap.1~lap.2~lap.3')
    openRoute({ kind: 'lap', value: '4' }) // the fifth: alice is dropped
    await urlIs(router, 'lap.1~lap.2~lap.3~lap.4')
    for (const left of ['lap.1~lap.2~lap.3', 'lap.1~lap.2', 'lap.1', undefined]) {
      useModalStore().closeTop()
      await urlIs(router, left)
    }
    await tick()
    expect(titles()).toEqual([])
  })

  it('opening my profile again returns to it on the asked tab', async () => {
    const { router, wrapper } = await setup()
    unmount = () => wrapper.unmount()
    openRoute({ kind: 'me', value: 'followers' })
    await urlIs(router, 'me.followers')
    openRoute({ kind: 'user', value: 'alice' })
    await urlIs(router, 'me.followers~user.alice')
    openRoute({ kind: 'me', value: 'laps' })
    await urlIs(router, 'me.laps')
    expect(titles()).toEqual(['me followers'])
  })

  it("the browser's back button closes the top modal", async () => {
    const { router, wrapper } = await setup()
    unmount = () => wrapper.unmount()
    openRoute({ kind: 'me', value: 'laps' })
    await urlIs(router, 'me.laps')
    openRoute({ kind: 'lap', value: '3' })
    await urlIs(router, 'me.laps~lap.3')
    router.back()
    await urlIs(router, 'me.laps')
    expect(titles()).toEqual(['me laps'])
    router.back()
    await urlIs(router, undefined)
    expect(titles()).toEqual([])
  })

  it('a link opens the stack it names; closing then replaces instead of leaving the app', async () => {
    const { router, wrapper } = await setup('/app/community?m=me.notifications~lap.12')
    unmount = () => wrapper.unmount()
    expect(titles()).toEqual(['me notifications', 'lap 12'])
    const backSpy = vi.spyOn(router, 'back')
    const replace = vi.spyOn(router, 'replace')
    useModalStore().closeTop()
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/app/community?m=me.notifications'))
    expect(backSpy).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('a tab change replaces the entry', async () => {
    const { router, wrapper, modals } = await setup()
    unmount = () => wrapper.unmount()
    openRoute({ kind: 'me', value: 'laps' })
    await vi.waitFor(() => expect(router.currentRoute.value.query.m).toBe('me.laps'))
    const push = vi.spyOn(router, 'push')
    modals.setRoute(modals.entries[0]!.id, { kind: 'me', value: 'followers' })
    await vi.waitFor(() => expect(router.currentRoute.value.query.m).toBe('me.followers'))
    expect(push).not.toHaveBeenCalled()
  })

  it('closeAllAndGo leaves the new location alone', async () => {
    const { router, wrapper, modals } = await setup()
    unmount = () => wrapper.unmount()
    openRoute({ kind: 'lap', value: '7' })
    await urlIs(router, 'lap.7')
    await modals.closeAllAndGo(() => router.push('/app/community'))
    await tick()
    expect(router.currentRoute.value.fullPath).toBe('/app/community')
    expect(titles()).toEqual([])
  })
})
