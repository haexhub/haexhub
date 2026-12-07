import { describe, expect, it } from 'vitest'

import { normalize, type NormalizeInput } from '~/lib/ha/normalize'
import { NO_ROOM_ID, type RawState } from '~/lib/ha/types'

import { homeScenario } from '../support/fakeHaClient'

function inputOf(overrides: Partial<NormalizeInput> = {}): NormalizeInput {
  const scenario = homeScenario()
  return {
    states: Object.fromEntries(scenario.states.map((s) => [s.entity_id, s])),
    entityRegistry: scenario.entityRegistry,
    areas: scenario.areas,
    devices: scenario.devices,
    showAll: false,
    ...overrides,
  }
}

const state = (entity_id: string, value: string, friendly_name?: string): RawState => ({
  entity_id,
  state: value,
  attributes: friendly_name === undefined ? {} : { friendly_name },
})

const entityIds = (rooms: ReturnType<typeof normalize>, roomId: string) =>
  rooms.find((r) => r.id === roomId)?.entities.map((e) => e.entityId)

describe('normalize: names', () => {
  it('uses friendly_name, else the registry display name, else the entity id', () => {
    const rooms = normalize(
      inputOf({
        states: {
          'light.a': state('light.a', 'on', 'Friendly A'),
          'light.b': state('light.b', 'on'),
          'light.c': state('light.c', 'on'),
        },
        entityRegistry: {
          entity_categories: {},
          entities: [{ ei: 'light.a', en: 'Display A' }, { ei: 'light.b', en: 'Display B' }],
        },
      }),
    )
    const names = Object.fromEntries(rooms[0]!.entities.map((e) => [e.entityId, e.name]))
    expect(names).toEqual({ 'light.a': 'Friendly A', 'light.b': 'Display B', 'light.c': 'light.c' })
  })

  it('prefers friendly_name because the registry name is only the part of the name that follows the device name', () => {
    const rooms = normalize(
      inputOf({
        states: { 'sensor.sun_next_dawn': state('sensor.sun_next_dawn', '1', 'Sun Next dawn') },
        entityRegistry: { entity_categories: {}, entities: [{ ei: 'sensor.sun_next_dawn', en: 'Next dawn' }] },
      }),
    )
    expect(rooms[0]!.entities[0]!.name).toBe('Sun Next dawn')
  })
})

describe('normalize: rooms', () => {
  it("takes the entity's own area id, else the area id of its device, else no-room", () => {
    const rooms = normalize(inputOf())
    expect(entityIds(rooms, 'kitchen')).toContain('light.kitchen')
    expect(entityIds(rooms, 'living-room')).toEqual(['climate.living_room', 'light.living_room'])
    expect(entityIds(rooms, NO_ROOM_ID)).toEqual(['sensor.outdoor_temperature'])
  })

  it('prefers the own area of an entity over the area of its device', () => {
    const rooms = normalize(
      inputOf({
        states: { 'light.x': state('light.x', 'on', 'X') },
        entityRegistry: { entity_categories: {}, entities: [{ ei: 'light.x', ai: 'kitchen', di: 'device-lr' }] },
      }),
    )
    expect(entityIds(rooms, 'kitchen')).toEqual(['light.x'])
    expect(entityIds(rooms, 'living-room')).toBeUndefined()
  })

  it('puts an entity whose device has no area, or whose area is unknown, into no-room', () => {
    const rooms = normalize(
      inputOf({
        states: { 'light.x': state('light.x', 'on', 'X'), 'light.y': state('light.y', 'on', 'Y') },
        entityRegistry: {
          entity_categories: {},
          entities: [
            { ei: 'light.x', di: 'device-none' },
            { ei: 'light.y', ai: 'deleted-area' },
          ],
        },
        devices: [{ id: 'device-none', area_id: null }],
      }),
    )
    expect(rooms.map((r) => r.id)).toEqual([NO_ROOM_ID])
    expect(entityIds(rooms, NO_ROOM_ID)).toEqual(['light.x', 'light.y'])
  })

  it('leaves out a room with no visible entity', () => {
    const rooms = normalize(inputOf({ areas: [...homeScenario().areas, { area_id: 'cellar', name: 'Cellar' }] }))
    expect(rooms.map((r) => r.id)).not.toContain('cellar')
  })

  it('has the no-room section only when a visible entity has no room', () => {
    const rooms = normalize(
      inputOf({
        states: { 'light.kitchen': state('light.kitchen', 'on', 'Kitchen light') },
        entityRegistry: { entity_categories: {}, entities: [{ ei: 'light.kitchen', ai: 'kitchen' }] },
      }),
    )
    expect(rooms.map((r) => r.id)).toEqual(['kitchen'])
  })

  it('orders rooms by name with no-room last, and entities by name', () => {
    const rooms = normalize(inputOf())
    expect(rooms.map((r) => r.id)).toEqual(['kitchen', 'living-room', NO_ROOM_ID])
    expect(rooms.find((r) => r.id === 'kitchen')!.entities.map((e) => e.name)).toEqual(['Kitchen light', 'Kitchen socket'])
  })
})

describe('normalize: hidden and disabled entities (FR-021)', () => {
  it('leaves out hidden entities and diagnostic or configuration entities while "Show all entities" is off', () => {
    const all = normalize(inputOf()).flatMap((r) => r.entities.map((e) => e.entityId))
    expect(all).not.toContain('light.attic_spare')
    expect(all).not.toContain('sensor.router_uptime')
  })

  it('treats the configuration category like the diagnostic one', () => {
    const rooms = normalize(
      inputOf({
        states: { 'sensor.cfg': state('sensor.cfg', '1', 'Cfg') },
        entityRegistry: { entity_categories: { '0': 'config', '1': 'diagnostic' }, entities: [{ ei: 'sensor.cfg', ec: 0 }] },
      }),
    )
    expect(rooms).toEqual([])
  })

  it('returns no visible rooms when all current entities are hidden', () => {
    const rooms = normalize(inputOf({
      states: { 'sensor.cfg': state('sensor.cfg', '1', 'Cfg') },
      entityRegistry: { entity_categories: { '0': 'config' }, entities: [{ ei: 'sensor.cfg', ec: 0 }] },
    }))
    expect(rooms).toEqual([])
  })

  it('shows them, flagged hidden, while "Show all entities" is on', () => {
    const rooms = normalize(inputOf({ showAll: true }))
    const all = rooms.flatMap((r) => r.entities)
    expect(all.find((e) => e.entityId === 'light.attic_spare')?.hidden).toBe(true)
    expect(all.find((e) => e.entityId === 'sensor.router_uptime')?.hidden).toBe(true)
    expect(all.find((e) => e.entityId === 'light.kitchen')?.hidden).toBe(false)
  })

  it('never shows an entity that has no state, which is how a disabled entity reaches us', () => {
    const rooms = normalize(
      inputOf({
        showAll: true,
        entityRegistry: {
          entity_categories: {},
          entities: [...homeScenario().entityRegistry.entities, { ei: 'light.disabled', ai: 'kitchen' }],
        },
      }),
    )
    expect(rooms.flatMap((r) => r.entities.map((e) => e.entityId))).not.toContain('light.disabled')
  })
})

describe('normalize: entities', () => {
  it('shows an entity with a state but no registry entry with hidden = false in no-room', () => {
    const rooms = normalize(
      inputOf({ states: { 'sensor.template': state('sensor.template', '3', 'Template') }, entityRegistry: { entity_categories: {}, entities: [] } }),
    )
    const entity = rooms.find((r) => r.id === NO_ROOM_ID)!.entities[0]!
    expect(entity).toMatchObject({ entityId: 'sensor.template', hidden: false, roomId: NO_ROOM_ID, name: 'Template' })
  })

  it('derives domain and status from the entity id and state', () => {
    const rooms = normalize(inputOf())
    const byId = Object.fromEntries(rooms.flatMap((r) => r.entities).map((e) => [e.entityId, e]))
    expect(byId['light.kitchen']).toMatchObject({ domain: 'light', state: 'on', status: 'available' })
    expect(byId['switch.kitchen_socket']).toMatchObject({ domain: 'switch', state: 'unavailable', status: 'unavailable' })
  })

  it('derives unknown status from the state', () => {
    const rooms = normalize(inputOf({ states: { 'light.x': state('light.x', 'unknown', 'X') }, entityRegistry: { entity_categories: {}, entities: [] } }))
    expect(rooms[0]!.entities[0]).toMatchObject({ status: 'unknown', operable: false })
  })

  it('sets operable from domain and status only', () => {
    const byId = Object.fromEntries(normalize(inputOf()).flatMap((r) => r.entities).map((e) => [e.entityId, e.operable]))
    expect(byId['light.kitchen']).toBe(true)
    expect(byId['switch.kitchen_socket']).toBe(false)
    expect(byId['sensor.outdoor_temperature']).toBe(false)
  })

  it('shows an entity of a kind that is not special-cased as read-only in its room (FR-011)', () => {
    const climate = normalize(inputOf()).find((r) => r.id === 'living-room')!.entities.find((e) => e.entityId === 'climate.living_room')
    expect(climate).toMatchObject({ domain: 'climate', state: 'heat', operable: false, roomId: 'living-room' })
  })
})
