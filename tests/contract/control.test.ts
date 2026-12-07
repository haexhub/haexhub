import { describe, expect, it } from 'vitest'

import { createHaApp } from '~/lib/ha/app'

import { FakeHaClient, homeScenario } from '../support/fakeHaClient'

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function signedInApp() {
  const client = new FakeHaClient(homeScenario(), { storedTokens: true })
  const app = createHaApp(client)
  const errors: string[] = []
  app.control.onError((reason) => errors.push(reason))
  await app.start()
  await settle()
  return { client, app, errors }
}

const stateOf = (app: Awaited<ReturnType<typeof signedInApp>>['app'], entityId: string) =>
  app.home.rooms.value.flatMap((room) => room.entities).find((entity) => entity.entityId === entityId)?.state

describe('control contract', () => {
  it('calls toggle on a light with the entity as target', async () => {
    const { client, app } = await signedInApp()
    await app.control.toggle('light.kitchen')
    expect(client.serviceCalls).toEqual([{ domain: 'light', service: 'toggle', entityId: 'light.kitchen' }])
  })

  it('calls toggle on a switch', async () => {
    const { client, app } = await signedInApp()
    client.setState('switch.kitchen_socket', 'off')
    await app.control.toggle('switch.kitchen_socket')
    expect(client.serviceCalls).toEqual([{ domain: 'switch', service: 'toggle', entityId: 'switch.kitchen_socket' }])
  })

  it('changes the shown state only when the state event arrives (FR-010)', async () => {
    const { client, app } = await signedInApp()
    await app.control.toggle('light.kitchen')
    expect(stateOf(app, 'light.kitchen')).toBe('on')

    client.setState('light.kitchen', 'off')
    expect(stateOf(app, 'light.kitchen')).toBe('off')
  })

  it('reports the reason Home Assistant gave when a call is refused, and leaves the state unchanged', async () => {
    const { client, app, errors } = await signedInApp()
    client.failNextServiceCall('Entity is not controllable')
    await app.control.toggle('light.kitchen')
    expect(errors).toEqual(['Entity is not controllable'])
    expect(stateOf(app, 'light.kitchen')).toBe('on')
  })

  it('sends nothing for an entity that is not a light or a switch', async () => {
    const { client, app } = await signedInApp()
    await app.control.toggle('sensor.outdoor_temperature')
    await app.control.toggle('climate.living_room')
    expect(client.serviceCalls).toEqual([])
  })

  it('sends nothing for an entity that is unavailable or unknown', async () => {
    const { client, app } = await signedInApp()
    await app.control.toggle('switch.kitchen_socket')
    client.setState('light.kitchen', 'unknown')
    await app.control.toggle('light.kitchen')
    expect(client.serviceCalls).toEqual([])
  })

  it('sends nothing for an entity that is not shown', async () => {
    const { client, app } = await signedInApp()
    await app.control.toggle('light.attic_spare')
    await app.control.toggle('light.does_not_exist')
    expect(client.serviceCalls).toEqual([])
  })

  it('sends nothing while the connection is lost (FR-012), and works again after the reconnect', async () => {
    const { client, app } = await signedInApp()
    client.disconnect()
    await app.control.toggle('light.kitchen')
    expect(client.serviceCalls).toEqual([])

    client.reconnect()
    await settle()
    await app.control.toggle('light.kitchen')
    expect(client.serviceCalls).toHaveLength(1)
  })

  it('drops repeated toggles for an entity while its previous call is pending', async () => {
    const { client, app } = await signedInApp()
    let finishCall!: () => void
    client.callService = async (domain, service, entityId) => {
      client.serviceCalls.push({ domain, service, entityId })
      await new Promise<void>((resolve) => {
        finishCall = resolve
      })
    }

    const first = app.control.toggle('light.kitchen')
    await Promise.resolve()
    await app.control.toggle('light.kitchen')
    expect(client.serviceCalls).toEqual([{ domain: 'light', service: 'toggle', entityId: 'light.kitchen' }])
    finishCall()
    await first
  })
})
