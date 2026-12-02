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
  useModalStore().open(Dummy, {}, { title: `${route.kind} ${route.value}`, route })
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
    const backSpy = vi.spyOn(router, 'back')
    openRoute({ kind: 'lap', value: '7' })
    await urlIs(router, 'lap.7')
    expect(router.currentRoute.value.path).toBe('/app/laps/new')

    openRoute({ kind: 'user', value: 'alice' })
    await urlIs(router, 'lap.7~user.alice')
    expect(push).toHaveBeenCalledTimes(2)

    useModalStore().closeTop()
    await urlIs(router, 'lap.7')
    expect(backSpy).toHaveBeenCalledTimes(1)
    expect(titles()).toEqual(['lap 7'])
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
