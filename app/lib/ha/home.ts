import { computed, ref, shallowRef, watch } from 'vue'

import type { HaClient, Unsubscribe } from './client'
import type { HaConnection } from './connection'
import { normalize } from './normalize'
import type { HaSession } from './session'
import type { RawArea, RawDevice, RawEntityRegistry, RawStates, RegistryKind } from './types'

const emptyRegistry = (): RawEntityRegistry => ({ entity_categories: {}, entities: [] })

/**
 * The rooms of the dashboard, kept current from Home Assistant while the session is signed in
 * (data-model: Room, Entity). Nothing is held while signed out (spec FR-002).
 */
export function createHome(client: HaClient, session: HaSession, connection: HaConnection) {
  const states = shallowRef<RawStates>({})
  const entityRegistry = shallowRef<RawEntityRegistry>(emptyRegistry())
  const areas = shallowRef<RawArea[]>([])
  const devices = shallowRef<RawDevice[]>([])
  const statesLoaded = ref(false)
  const registriesLoaded = ref(false)

  /** The "Show all entities" switch: off whenever the dashboard opens, never remembered (FR-022). */
  const showAll = ref(false)
  /** A registry request failed: the last good lists stay in use until the next reconnect. */
  const registryError = ref(false)

  const ready = computed(() => statesLoaded.value && registriesLoaded.value)
  const rooms = computed(() =>
    normalize({
      states: states.value,
      entityRegistry: entityRegistry.value,
      areas: areas.value,
      devices: devices.value,
      showAll: showAll.value,
    }),
  )

  let stops: Unsubscribe[] = []

  async function refetch(kinds: RegistryKind[]): Promise<void> {
    const [entity, area, device] = await Promise.allSettled([
      kinds.includes('entity') ? client.fetchEntityRegistry() : undefined,
      kinds.includes('area') ? client.fetchAreaRegistry() : undefined,
      kinds.includes('device') ? client.fetchDeviceRegistry() : undefined,
    ])
    if (entity.status === 'fulfilled' && entity.value) entityRegistry.value = entity.value
    if (area.status === 'fulfilled' && area.value) areas.value = area.value
    if (device.status === 'fulfilled' && device.value) devices.value = device.value
    const failed = [entity, area, device].some((result) => result.status === 'rejected')
    if (failed) registryError.value = true
    else if (kinds.length === 3) registryError.value = false
    if (!failed && kinds.length === 3) registriesLoaded.value = true
  }

  async function begin(): Promise<void> {
    connection.reset()
    stops = [
      client.subscribeStates((next) => {
        states.value = next
        statesLoaded.value = true
      }),
      client.subscribeRegistryUpdates((kind) => void refetch([kind])),
    ]
    await refetch(['entity', 'area', 'device'])
  }

  function end(): void {
    for (const stop of stops) stop()
    stops = []
    states.value = {}
    entityRegistry.value = emptyRegistry()
    areas.value = []
    devices.value = []
    statesLoaded.value = false
    registriesLoaded.value = false
    registryError.value = false
    showAll.value = false
  }

  session.watchStatus((status) => {
    if (status === 'signed-in') void begin()
    else end()
  })

  // After a reconnect the registries may have changed unseen: fetch all three again.
  watch(
    connection.status,
    (next, previous) => {
      if (next === 'connected' && previous === 'reconnecting' && session.status.value === 'signed-in') {
        void refetch(['entity', 'area', 'device'])
      }
    },
    { flush: 'sync' },
  )

  return { rooms, ready, showAll, registryError }
}

export type HaHome = ReturnType<typeof createHome>
