import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'

import DefaultLayout from '~/layouts/default.vue'

describe('default layout', () => {
  it('has a header link to the Home Assistant interface at the configured address (FR-017)', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { slots: { default: '<p>content</p>' } })
    const link = wrapper.get('header a')
    expect(link.text()).toBe('Open Home Assistant')
    expect(link.attributes('href')).toBe(useNuxtApp().$haConfig.haUrl)
    expect(link.attributes('rel')).toContain('noopener')
  })

  it('shows its content', async () => {
    const wrapper = await mountSuspended(DefaultLayout, { slots: { default: '<p>content</p>' } })
    expect(wrapper.get('main').text()).toBe('content')
  })
})
