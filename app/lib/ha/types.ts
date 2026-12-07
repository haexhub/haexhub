/** Shared types of the dashboard (specs/001-ha-room-dashboard/data-model.md). */

/** The id of the derived section for entities without a room. */
export const NO_ROOM_ID = 'no-room'

/** `unavailable` and `unknown` from `state`; otherwise `available`. */
export type EntityStatus = 'available' | 'unavailable' | 'unknown'

export interface Entity {
  /** Unique identity, e.g. `light.kitchen`. */
  entityId: string
  /** `friendly_name`, else the registry display name, else `entityId`. */
  name: string
  /** The part of `entityId` before the dot. */
  domain: string
  /** Exactly what HA reports. */
  state: string
  /** `unavailable` and `unknown` from `state`; otherwise `available`. */
  status: EntityStatus
  /** The entity's own area id, else the area id of its device, else `no-room`. */
  roomId: string
  /** True when HA marks the entity hidden, or its entity category is Diagnostic or Configuration (spec FR-021). */
  hidden: boolean
  /** True when `domain` is `light` or `switch` and `status` is `available` (research R5; spec FR-009). */
  operable: boolean
}

export interface Room {
  /** The area id from HA; `no-room` for the derived section (spec FR-005). */
  id: string
  /** The area name from HA; the interface text "No room" is set by the view for `no-room`. */
  name: string
  /** Entities visible under the current "Show all entities" setting, ordered by name. */
  entities: Entity[]
}

export type SessionStatus = 'signed-out' | 'signing-in' | 'signed-in'

export interface Session {
  /** `signed-in` only while the access token is valid or can be refreshed. */
  status: SessionStatus
  /** The Home Assistant address in use (runtime config, research R6). */
  haUrl: string
}

export type ConnectionStatus = 'connected' | 'reconnecting'

export interface Connection {
  /** `reconnecting` after the library reports `disconnected`; `connected` after `ready`. */
  status: ConnectionStatus
}

/**
 * Raw shapes from Home Assistant. Their field names are the input of the normaliser and
 * are confirmed in quickstart check Q3.
 */

/** One entry of `subscribe_entities`, reduced to what haexhub reads. */
export interface RawState {
  entity_id: string
  state: string
  attributes: { friendly_name?: string } & Record<string, unknown>
}

/** States by entity id. */
export type RawStates = Record<string, RawState>

/** One entry of `config/entity_registry/list_for_display`. */
export interface RawEntityRegistryEntry {
  /** Entity id. */
  ei: string
  /** Area id of the entity itself. */
  ai?: string | null
  /** Device id. */
  di?: string | null
  /** Entity category, an index into `entity_categories`. */
  ec?: number | null
  /** Hidden flag. */
  hb?: boolean
  /** Display name: only the part of the name that follows the device name, so `friendly_name` comes first. */
  en?: string | null
}

/** The answer of `config/entity_registry/list_for_display`. */
export interface RawEntityRegistry {
  /** Index to category name: `config` or `diagnostic`. */
  entity_categories: Record<string, string>
  entities: RawEntityRegistryEntry[]
}

/** One entry of `config/area_registry/list`. */
export interface RawArea {
  area_id: string
  name: string
}

/** One entry of `config/device_registry/list`. */
export interface RawDevice {
  id: string
  area_id?: string | null
}

/** The three registries that change what the dashboard shows. */
export type RegistryKind = 'area' | 'device' | 'entity'
