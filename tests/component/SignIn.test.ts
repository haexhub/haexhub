import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SignIn from '~/components/dashboard/SignIn.vue'

const state = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return {
    unreachableUrl: ref<string | undefined>(undefined),
    signInError: ref<'secure-context-required' | 'failed' | undefined>(undefined),
    status: ref<'signed-out' | 'signing-in' | 'signed-in'>('signed-out'),
    signIn: vi.fn(async () => {}),
  }
})

mockNuxtImport('useHaSession', () => () => ({
  status: state.status,
  unreachableUrl: state.unreachableUrl,
  signInError: state.signInError,
  signIn: state.signIn,
}))

beforeEach(() => {
  state.unreachableUrl.value = undefined
  state.signInError.value = undefined
  state.status.value = 'signed-out'
  state.signIn.mockClear()
})

describe('SignIn', () => {
  it('has one button that starts the sign-in', async () => {
    const wrapper = await mountSuspended(SignIn)
    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(1)
    expect(buttons[0]!.text()).toBe('Sign in with Home Assistant')

    await buttons[0]!.trigger('click')
    expect(state.signIn).toHaveBeenCalledTimes(1)
  })

  it('shows no warning while Home Assistant was not tried and failed', async () => {
    const wrapper = await mountSuspended(SignIn)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('names the address in a warning alert when Home Assistant cannot be reached', async () => {
    state.unreachableUrl.value = 'http://ha.test:8123'
    const wrapper = await mountSuspended(SignIn)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('http://ha.test:8123')
    expect(alert.text()).toContain('cannot be reached')
  })

  it('disables the button while the sign-in is running', async () => {
    state.status.value = 'signing-in'
    const wrapper = await mountSuspended(SignIn)
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
  })

  it('explains why sign-in needs a secure browser context', async () => {
    state.signInError.value = 'secure-context-required'
    const wrapper = await mountSuspended(SignIn)
    expect(wrapper.get('[role="alert"]').text()).toContain('secure sign-in')
    expect(wrapper.text()).toContain('HTTPS')
  })
})
