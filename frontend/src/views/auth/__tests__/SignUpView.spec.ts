import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import SignUpView from '../SignUpView.vue'

const apiMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/api')>()),
  api: apiMock,
}))

const CODE = 'ABC-DEFG-HJKLM-NPQRS'

function respond(available: boolean) {
  apiMock.get.mockImplementation((path: string) =>
    Promise.resolve(path === '/auth/security-code' ? { code: CODE } : { available }),
  )
}

async function mountView() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/signup', component: SignUpView },
      { path: '/signin', component: { template: '<div />' } },
      { path: '/reset-password', component: { template: '<div />' } },
      { path: '/app/laps/new', component: { template: '<div />' } },
    ],
  })
  await router.push('/signup')
  const wrapper = mount(SignUpView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}

async function fillValidForm(wrapper: Awaited<ReturnType<typeof mountView>>['wrapper']) {
  await wrapper.find('#signup-username').setValue('new_user')
  await wrapper.find('[data-test="check-username"]').trigger('click')
  await flushPromises()
  await wrapper.find('#signup-password').setValue('Passw0rd!')
  await wrapper.find('#signup-confirm').setValue('Passw0rd!')
  await wrapper.find('[data-test="saved"]').setValue(true)
}

const submit = (w: Awaited<ReturnType<typeof mountView>>['wrapper']) =>
  w.find('[data-test="submit"]').element as HTMLButtonElement

beforeEach(() => {
  setActivePinia(createPinia())
  apiMock.get.mockReset()
  apiMock.post.mockReset()
})

describe('SignUpView (M0003)', () => {
  it('shows the security code from the server (M0003-04)', async () => {
    respond(true)
    const { wrapper } = await mountView()
    expect(wrapper.find('[data-test="security-code"]').text()).toBe(CODE)
  })

  it('enables Create account only when every condition is met', async () => {
    respond(true)
    const { wrapper } = await mountView()
    expect(submit(wrapper).disabled).toBe(true)
    await fillValidForm(wrapper)
    expect(submit(wrapper).disabled).toBe(false)

    await wrapper.find('[data-test="saved"]').setValue(false)
    expect(submit(wrapper).disabled).toBe(true) // M0003-04 checkbox
    await wrapper.find('[data-test="saved"]').setValue(true)

    await wrapper.find('#signup-confirm').setValue('Passw0rd?')
    expect(submit(wrapper).disabled).toBe(true) // M0003-03 confirm
    expect(wrapper.text()).toContain("Passwords don't match.")
  })

  it('requires a new check after the username changes (M0003-02)', async () => {
    respond(true)
    const { wrapper } = await mountView()
    await fillValidForm(wrapper)
    expect(wrapper.text()).toContain('This username is available.')

    await wrapper.find('#signup-username').setValue('new_user2')
    expect(submit(wrapper).disabled).toBe(true)
    expect(wrapper.text()).toContain('Check availability to continue.')
  })

  it('blocks a taken username', async () => {
    respond(false)
    const { wrapper } = await mountView()
    await fillValidForm(wrapper)
    expect(wrapper.text()).toContain('This username is already taken.')
    expect(submit(wrapper).disabled).toBe(true)
  })

  it('lowercases the username while typing', async () => {
    respond(true)
    const { wrapper } = await mountView()
    await wrapper.find('#signup-username').setValue('New User')
    expect((wrapper.find('#signup-username').element as HTMLInputElement).value).toBe('newuser')
  })

  it('signs up and goes to the editor (M0003-05)', async () => {
    respond(true)
    apiMock.post.mockResolvedValue({ user: { id: 1, username: 'new_user', profileImageUrl: null } })
    const { wrapper, router } = await mountView()
    await fillValidForm(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(apiMock.post).toHaveBeenCalledWith('/auth/signup', {
      username: 'new_user',
      password: 'Passw0rd!',
    })
    expect(router.currentRoute.value.path).toBe('/app/laps/new')
  })
})
