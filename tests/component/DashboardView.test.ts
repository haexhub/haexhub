import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { toast } from 'vue-sonner'

import DashboardView from '~/components/dashboard/DashboardView.vue'
import type { Room } from '~/lib/ha/types'

vi.mock('vue-sonner', async (original) => ({
  ...(await original<typeof import('vue-sonner')>()),
  toast: { error: vi.fn() },
}))

const state = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  const errorListeners = new Set<(reason: string) => void>()
  return {
    toggle: vi.fn(async (_entityId: string) => {}),
    errorListeners,
    rooms: ref<unknown[]>([]),
    ready: ref(true),
    showAll: ref(false),
    registryError: ref(false),
    connection: ref<'connected' | 'reconnecting'>('connected'),
  }
})

mockNuxtImport('useHome', () => () => ({
  rooms: state.rooms,
  ready: state.ready,
  showAll: state.showAll,
  registryError: state.registryError,
}))
mockNuxtImport('useHaConnection', () => () => ({ status: state.connection }))
mockNuxtImport('useHaApp', () => () => ({
  control: {
    toggle: state.toggle,
    onError: (listener: (reason: string) => void) => {
      state.errorListeners.add(listener)
      return () => state.errorListeners.delete(listener)
    },
  },
}))

const entity = (entityId: string, name: string, overrides: Record<string, unknown> = {}) => ({
  entityId,
  name,
  domain: entityId.split('.')[0],
  state: 'on',
  status: 'available',
  roomId: 'kitchen',
  hidden: false,
  operable: true,
  ...overrides,
})

const rooms = (): Room[] =>
  [
    { id: 'kitchen', name: 'Kitchen', entities: [entity('light.kitchen', 'Kitchen light'), entity('sensor.t', 'Temperature', { state: '21', operable: false })] },
    { id: 'no-room', name: '', entities: [entity('sensor.out', 'Outdoor', { state: '7', operable: false, roomId: 'no-room' })] },
  ] as Room[]

beforeEach(() => {
  state.toggle.mockClear()
  state.errorListeners.clear()
  vi.mocked(toast.error).mockClear()
  state.rooms.value = rooms()
  state.ready.value = true
  state.showAll.value = false
  state.registryError.value = false
  state.connection.value = 'connected'
})

describe('DashboardView', () => {
  it('shows skeleton cards until the first complete state', async () => {
    state.ready.value = false
    const wrapper = await mountSuspended(DashboardView)
    expect(wrapper.findAll('[data-slot="skeleton"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-slot="room-card"]').exists()).toBe(false)
  })

  it('shows one room card per room with its tiles, and the derived section as "No room"', async () => {
    const wrapper = await mountSuspended(DashboardView)
    const cards = wrapper.findAll('[data-slot="room-card"]')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.text()).toContain('Kitchen')
    expect(cards[0]!.findAll('[data-slot="entity-tile"]')).toHaveLength(2)
    expect(cards[0]!.get('[data-slot="room-card-count"]').text()).toBe('2')
    expect(cards[1]!.text()).toContain('No room')
    expect(wrapper.findAll('[data-slot="skeleton"]')).toHaveLength(0)
  })

  it('has the "Show all entities" switch off when it opens, and passes its state on', async () => {
    const wrapper = await mountSuspended(DashboardView)
    const toggle = wrapper.get('[data-testid="show-all"] [role="switch"]')
    expect(toggle.attributes('aria-checked')).toBe('false')
    expect(wrapper.text()).toContain('Show all entities')

    await toggle.trigger('click')
    expect(state.showAll.value).toBe(true)
  })

  it('shows one line of text when Home Assistant has no rooms and no entities', async () => {
    state.rooms.value = []
    const wrapper = await mountSuspended(DashboardView)
    expect(wrapper.find('[data-slot="room-card"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="empty"]').text()).toBe('Home Assistant has no rooms and no entities yet.')
  })

  it('has no warning while the connection is up', async () => {
    const wrapper = await mountSuspended(DashboardView)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-stale="true"]')).toHaveLength(0)
  })

  it('shows the warning alert while reconnecting, dims the tiles and offers no controls', async () => {
    state.connection.value = 'reconnecting'
    const wrapper = await mountSuspended(DashboardView)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('connection to Home Assistant is lost')
    const tiles = wrapper.findAll('[data-slot="entity-tile"]')
    expect(tiles.length).toBeGreaterThan(0)
    for (const tile of tiles) expect(tile.attributes('data-stale')).toBe('true')
    expect(wrapper.find('[data-slot="entity-tile"] [role="switch"]').exists()).toBe(false)

    state.connection.value = 'connected'
    await nextTick()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('[data-slot="entity-tile"] [role="switch"]').exists()).toBe(true)
  })

  it('shows a warning when a registry could not be refreshed and keeps showing the rooms', async () => {
    state.registryError.value = true
    const wrapper = await mountSuspended(DashboardView)
    expect(wrapper.get('[role="alert"]').text()).toContain('could not be refreshed')
    expect(wrapper.findAll('[data-slot="room-card"]')).toHaveLength(2)
  })
})

describe('DashboardView: operating entities', () => {
  it('passes the control action once when the tile of a light is operated', async () => {
    const wrapper = await mountSuspended(DashboardView)
    await wrapper.get('[role="switch"][aria-label="Kitchen light"]').trigger('click')
    expect(state.toggle).toHaveBeenCalledTimes(1)
    expect(state.toggle).toHaveBeenCalledWith('light.kitchen')
  })

  it('offers no control for a read-only entity (FR-009)', async () => {
    const wrapper = await mountSuspended(DashboardView)
    const sensor = wrapper.findAll('[data-slot="entity-tile"]').find((tile) => tile.text().includes('Temperature'))!
    expect(sensor.find('[role="switch"]').exists()).toBe(false)
    await sensor.trigger('click')
    expect(state.toggle).not.toHaveBeenCalled()
  })

  it('shows one toast with the reason Home Assistant gave when an action fails', async () => {
    await mountSuspended(DashboardView)
    for (const listener of state.errorListeners) listener('Entity is not controllable')
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(vi.mocked(toast.error).mock.calls[0]![0]).toContain('Entity is not controllable')
  })

  it('stops listening for failed actions when the dashboard is closed', async () => {
    const wrapper = await mountSuspended(DashboardView)
    expect(state.errorListeners.size).toBe(1)
    wrapper.unmount()
    expect(state.errorListeners.size).toBe(0)
  })
})
