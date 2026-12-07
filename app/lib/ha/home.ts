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
  const registryLoaded = { entity: false, area: false, device: false }

  /** The "Show all entities" switch: off whenever the dashboard opens, never remembered (FR-022). */
  const showAll = ref(false)
  /** A registry request failed: keep the last good lists while retrying. */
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
  let generation = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let recoverySnapshot = false
  let recoveryRegistries = false

  async function refetch(kinds: RegistryKind[], requestGeneration = generation): Promise<void> {
    const [entity, area, device] = await Promise.allSettled([
      kinds.includes('entity') ? client.fetchEntityRegistry() : undefined,
      kinds.includes('area') ? client.fetchAreaRegistry() : undefined,
      kinds.includes('device') ? client.fetchDeviceRegistry() : undefined,
    ])
    if (requestGeneration !== generation || session.status.value !== 'signed-in') return
    if (entity.status === 'fulfilled' && entity.value) {
      entityRegistry.value = entity.value
      registryLoaded.entity = true
    }
    if (area.status === 'fulfilled' && area.value) {
      areas.value = area.value
      registryLoaded.area = true
    }
    if (device.status === 'fulfilled' && device.value) {
      devices.value = device.value
      registryLoaded.device = true
    }
    const failed = [entity, area, device].some((result) => result.status === 'rejected')
    if (failed) registryError.value = true
    else if (registryLoaded.entity && registryLoaded.area && registryLoaded.device) registryError.value = false
    registriesLoaded.value = registryLoaded.entity && registryLoaded.area && registryLoaded.device

    if (kinds.length === 3 && !failed && connection.socketStatus.value === 'connected' && connection.status.value === 'reconnecting') {
      recoveryRegistries = true
      if (recoverySnapshot) connection.finishRecovery()
    }

    const recovering = connection.socketStatus.value === 'connected' && connection.status.value === 'reconnecting'
    const needsRegistryRetry = !registriesLoaded.value || (recovering && !recoveryRegistries)
    if (needsRegistryRetry && retryTimer === undefined) {
      retryTimer = setTimeout(() => {
        retryTimer = undefined
        void refetch(['entity', 'area', 'device'])
      }, 5000)
    } else if (!needsRegistryRetry && retryTimer !== undefined) {
      clearTimeout(retryTimer)
      retryTimer = undefined
    }
  }

  async function begin(): Promise<void> {
    generation += 1
    if (retryTimer !== undefined) clearTimeout(retryTimer)
    retryTimer = undefined
    registryLoaded.entity = false
    registryLoaded.area = false
    registryLoaded.device = false
    recoverySnapshot = false
    recoveryRegistries = false
    connection.reset()
    stops = [
      client.subscribeStates((next) => {
        states.value = next
        statesLoaded.value = true
        if (connection.socketStatus.value === 'connected' && connection.status.value === 'reconnecting') {
          recoverySnapshot = true
          if (recoveryRegistries) connection.finishRecovery()
        }
      }),
      client.subscribeRegistryUpdates((kind) => void refetch([kind], generation)),
    ]
    await refetch(['entity', 'area', 'device'])
  }

  function end(): void {
    generation += 1
    if (retryTimer !== undefined) clearTimeout(retryTimer)
    retryTimer = undefined
    for (const stop of stops) stop()
    stops = []
    states.value = {}
    entityRegistry.value = emptyRegistry()
    areas.value = []
    devices.value = []
    statesLoaded.value = false
    registriesLoaded.value = false
    registryLoaded.entity = false
    registryLoaded.area = false
    registryLoaded.device = false
    registryError.value = false
    recoverySnapshot = false
    recoveryRegistries = false
    showAll.value = false
  }

  session.watchStatus((status) => {
    if (status === 'signed-in') void begin()
    else end()
  })

  // After a reconnect the registries may have changed unseen: fetch all three again.
  watch(
    connection.socketStatus,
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
