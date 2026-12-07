import { describe, expect, it } from 'vitest'
import { vi } from 'vitest'

import { createHaApp } from '~/lib/ha/app'

import { FakeHaClient, homeScenario } from '../support/fakeHaClient'

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function signedInApp() {
  const client = new FakeHaClient(homeScenario(), { storedTokens: true })
  const app = createHaApp(client)
  await app.start()
  await settle()
  return { client, app }
}

const room = (app: Awaited<ReturnType<typeof signedInApp>>['app'], id: string) =>
  app.home.rooms.value.find((r) => r.id === id)

describe('initial load', () => {
  it('builds the rooms from the registries and the states', async () => {
    const { app } = await signedInApp()
    expect(app.home.ready.value).toBe(true)
    expect(app.home.rooms.value.map((r) => [r.id, r.entities.map((e) => e.entityId)])).toEqual([
      ['kitchen', ['light.kitchen', 'switch.kitchen_socket']],
      ['living-room', ['climate.living_room', 'light.living_room']],
      ['no-room', ['sensor.outdoor_temperature']],
    ])
  })

  it('is not ready before the first complete state', async () => {
    const client = new FakeHaClient(homeScenario(), { storedTokens: true })
    const app = createHaApp(client)
    expect(app.home.ready.value).toBe(false)
    await app.start()
    await settle()
    expect(app.home.ready.value).toBe(true)
  })

  it('has "Show all entities" off and lists the hidden entities when it is turned on (FR-022)', async () => {
    const { app } = await signedInApp()
    expect(app.home.showAll.value).toBe(false)
    expect(room(app, 'kitchen')!.entities.map((e) => e.entityId)).not.toContain('light.attic_spare')
    app.home.showAll.value = true
    expect(room(app, 'kitchen')!.entities.map((e) => e.entityId)).toContain('light.attic_spare')
  })
})

describe('live changes without a reload (FR-007)', () => {
  it('shows a changed state', async () => {
    const { client, app } = await signedInApp()
    client.setState('light.kitchen', 'off')
    expect(room(app, 'kitchen')!.entities.find((e) => e.entityId === 'light.kitchen')!.state).toBe('off')
  })

  it('shows a renamed area', async () => {
    const { client, app } = await signedInApp()
    client.setRegistries({
      areas: [
        { area_id: 'kitchen', name: 'Cooking' },
        { area_id: 'living-room', name: 'Living room' },
      ],
    })
    client.emitRegistryChange('area')
    await settle()
    expect(room(app, 'kitchen')!.name).toBe('Cooking')
  })

  it('shows an entity moved to another area', async () => {
    const { client, app } = await signedInApp()
    const registry = homeScenario().entityRegistry
    registry.entities = registry.entities.map((e) => (e.ei === 'light.kitchen' ? { ...e, ai: 'living-room' } : e))
    client.setRegistries({ entityRegistry: registry })
    client.emitRegistryChange('entity')
    await settle()
    expect(room(app, 'living-room')!.entities.map((e) => e.entityId)).toContain('light.kitchen')
    expect(room(app, 'kitchen')!.entities.map((e) => e.entityId)).not.toContain('light.kitchen')
  })

  it('moves the entities of a deleted area to no-room', async () => {
    const { client, app } = await signedInApp()
    client.setRegistries({ areas: [{ area_id: 'living-room', name: 'Living room' }] })
    client.emitRegistryChange('area')
    await settle()
    expect(room(app, 'kitchen')).toBeUndefined()
    expect(room(app, 'no-room')!.entities.map((e) => e.entityId)).toEqual(
      expect.arrayContaining(['light.kitchen', 'switch.kitchen_socket', 'sensor.outdoor_temperature']),
    )
  })

  it('shows a device moved to another area', async () => {
    const { client, app } = await signedInApp()
    client.setRegistries({ devices: [{ id: 'device-lr', area_id: 'kitchen' }] })
    client.emitRegistryChange('device')
    await settle()
    expect(room(app, 'kitchen')!.entities.map((e) => e.entityId)).toContain('light.living_room')
  })
})

describe('connection', () => {
  it('is reconnecting after a disconnect and fetches the three registries again after the reconnect', async () => {
    const { client, app } = await signedInApp()
    const before = { ...client.fetchCount }
    expect(app.connection.status.value).toBe('connected')

    client.disconnect()
    expect(app.connection.status.value).toBe('reconnecting')
    expect(client.fetchCount).toEqual(before)

    client.reconnect()
    await settle()
    expect(app.connection.status.value).toBe('connected')
    expect(client.fetchCount).toEqual({ entity: before.entity + 1, area: before.area + 1, device: before.device + 1 })
  })

  it('shows what changed in Home Assistant while the connection was lost', async () => {
    const { client, app } = await signedInApp()
    client.disconnect()
    client.setState('light.kitchen', 'off')
    client.setRegistries({ areas: [{ area_id: 'kitchen', name: 'Cooking' }, { area_id: 'living-room', name: 'Living room' }] })
    expect(room(app, 'kitchen')!.entities.find((e) => e.entityId === 'light.kitchen')!.state).toBe('on')
    client.reconnect()
    await settle()
    expect(room(app, 'kitchen')!.name).toBe('Cooking')
    expect(room(app, 'kitchen')!.entities.find((e) => e.entityId === 'light.kitchen')!.state).toBe('off')
  })

  it('keeps the last good lists and reports the problem when a registry request fails, and retries after the next reconnect', async () => {
    const { client, app } = await signedInApp()
    client.breakRegistries()
    client.setRegistries({ areas: [{ area_id: 'kitchen', name: 'Cooking' }, { area_id: 'living-room', name: 'Living room' }] })
    client.emitRegistryChange('area')
    await settle()
    expect(app.home.registryError.value).toBe(true)
    expect(room(app, 'kitchen')!.name).toBe('Kitchen')

    client.repairRegistries()
    client.disconnect()
    client.reconnect()
    await settle()
    expect(app.home.registryError.value).toBe(false)
    expect(room(app, 'kitchen')!.name).toBe('Cooking')
  })

  it('becomes ready when registry lists that failed at startup are later delivered by update events', async () => {
    const client = new FakeHaClient(homeScenario(), { storedTokens: true })
    client.breakRegistries()
    const app = createHaApp(client)
    await app.start()
    await Promise.resolve()
    await Promise.resolve()
    expect(app.home.ready.value).toBe(false)

    client.repairRegistries()
    client.emitRegistryChange('entity')
    client.emitRegistryChange('area')
    client.emitRegistryChange('device')
    await settle()
    expect(app.home.ready.value).toBe(true)
  })

  it('does not publish registry results from a request that finishes after sign-out', async () => {
    const client = new FakeHaClient(homeScenario(), { storedTokens: true })
    let finishAreaRequest!: (areas: Awaited<ReturnType<typeof client.fetchAreaRegistry>>) => void
    client.fetchAreaRegistry = () => new Promise((resolve) => {
      finishAreaRequest = resolve
    })
    const app = createHaApp(client)
    await app.start()
    await Promise.resolve()
    await Promise.resolve()

    await app.session.signOut()
    finishAreaRequest([{ area_id: 'late', name: 'Late room' }])
    await settle()
    expect(app.home.rooms.value).toEqual([])
    expect(app.home.ready.value).toBe(false)
  })

  it('keeps controls stale until both the replacement state snapshot and registries arrive after reconnect', async () => {
    const client = new FakeHaClient(homeScenario(), { storedTokens: true })
    const app = createHaApp(client)
    await app.start()
    await settle()
    client.disconnect()

    let finishAreaRequest!: (areas: Awaited<ReturnType<typeof client.fetchAreaRegistry>>) => void
    client.fetchAreaRegistry = () => new Promise((resolve) => {
      finishAreaRequest = resolve
    })
    client.setState('light.kitchen', 'off')
    client.reconnect(false)
    await Promise.resolve()
    expect(app.connection.status.value).toBe('reconnecting')
    expect(app.home.rooms.value.find((r) => r.id === 'kitchen')!.entities.find((e) => e.entityId === 'light.kitchen')!.state).toBe('on')

    finishAreaRequest(homeScenario().areas)
    await settle()
    expect(app.connection.status.value).toBe('reconnecting')
    client.reconnect()
    await settle()
    expect(app.connection.status.value).toBe('connected')
    expect(app.home.rooms.value.find((r) => r.id === 'kitchen')!.entities.find((e) => e.entityId === 'light.kitchen')!.state).toBe('off')
  })

  it('retries an incomplete initial registry load without waiting for a registry event', async () => {
    vi.useFakeTimers()
    try {
      const client = new FakeHaClient(homeScenario(), { storedTokens: true })
      client.breakRegistries()
      const app = createHaApp(client)
      await app.start()
      await Promise.resolve()
      await Promise.resolve()
      expect(app.home.ready.value).toBe(false)

      client.repairRegistries()
      await vi.advanceTimersByTimeAsync(5000)
      expect(app.home.ready.value).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
