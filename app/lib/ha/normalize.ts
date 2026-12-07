import { isOperable } from './operable'
import {
  NO_ROOM_ID,
  type Entity,
  type EntityStatus,
  type RawArea,
  type RawDevice,
  type RawEntityRegistry,
  type RawStates,
  type Room,
} from './types'

export interface NormalizeInput {
  states: RawStates
  entityRegistry: RawEntityRegistry
  areas: RawArea[]
  devices: RawDevice[]
  /** The "Show all entities" switch. */
  showAll: boolean
}

/** Entity categories that mark an entity as not part of the everyday view (spec FR-021). */
const HIDDEN_CATEGORIES: ReadonlySet<string> = new Set(['diagnostic', 'config'])

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)

function statusOf(state: string): EntityStatus {
  return state === 'unavailable' || state === 'unknown' ? state : 'available'
}

/**
 * Builds the rooms of the dashboard from the registries and the states
 * (specs/001-ha-room-dashboard/data-model.md, Room and Entity).
 * An entity without a state is not shown: that is also how a disabled entity stays out.
 */
export function normalize({ states, entityRegistry, areas, devices, showAll }: NormalizeInput): Room[] {
  const registry = new Map(entityRegistry.entities.map((entry) => [entry.ei, entry]))
  const deviceArea = new Map(devices.map((device) => [device.id, device.area_id ?? undefined]))
  const areaName = new Map(areas.map((area) => [area.area_id, area.name]))

  const roomEntities = new Map<string, Entity[]>()
  for (const state of Object.values(states)) {
    const entry = registry.get(state.entity_id)
    const category = entry?.ec == null ? undefined : (entityRegistry.entity_categories[String(entry.ec)] ?? 'other')
    const hidden = entry?.hb === true || (category !== undefined && (HIDDEN_CATEGORIES.has(category) || category === 'other'))
    if (hidden && !showAll) continue

    const ownArea = entry?.ai ?? undefined
    const areaId = ownArea ?? (entry?.di ? deviceArea.get(entry.di) : undefined)
    const roomId = areaId !== undefined && areaName.has(areaId) ? areaId : NO_ROOM_ID

    const status = statusOf(state.state)
    const domain = state.entity_id.slice(0, state.entity_id.indexOf('.'))
    const friendly = state.attributes.friendly_name
    const entity: Entity = {
      entityId: state.entity_id,
      name: entry?.en || friendly || state.entity_id,
      domain,
      state: state.state,
      status,
      roomId,
      hidden,
      operable: isOperable(domain, status),
    }
    const list = roomEntities.get(roomId)
    if (list) list.push(entity)
    else roomEntities.set(roomId, [entity])
  }

  const rooms: Room[] = []
  for (const [id, entities] of roomEntities) {
    rooms.push({ id, name: id === NO_ROOM_ID ? '' : areaName.get(id)!, entities: entities.sort(byName) })
  }
  const named = rooms.filter((room) => room.id !== NO_ROOM_ID).sort(byName)
  const noRoom = rooms.find((room) => room.id === NO_ROOM_ID)
  return noRoom ? [...named, noRoom] : named
}
