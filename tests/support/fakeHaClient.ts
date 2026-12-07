import {
  HaAuthError,
  HaServiceError,
  HaUnreachableError,
  type HaClient,
  type Unsubscribe,
} from '~/lib/ha/client'
import type {
  ConnectionStatus,
  RawArea,
  RawDevice,
  RawEntityRegistry,
  RawState,
  RawStates,
  RegistryKind,
} from '~/lib/ha/types'

/** What the fake Home Assistant holds; the message sequences of a recorded session are built from it. */
export interface HaScenario {
  states: RawState[]
  entityRegistry: RawEntityRegistry
  areas: RawArea[]
  devices: RawDevice[]
}

export interface ServiceCall {
  domain: string
  service: string
  entityId: string
}

export interface FakeOptions {
  /** Tokens from an earlier visit exist. */
  storedTokens?: boolean
  /** Home Assistant cannot be reached at the first connect. */
  unreachable?: boolean
  /** The stored tokens are rejected at the connect (expired and not refreshable). */
  tokensInvalid?: boolean
}

const clone = <T>(value: T): T => structuredClone(value)

/**
 * A scripted Home Assistant behind the `HaClient` interface. A test drives it with `setState`,
 * `emitRegistryChange`, `disconnect`, `reconnect`, `failNextServiceCall` and `invalidateToken`.
 */
export class FakeHaClient implements HaClient {
  readonly haUrl = 'http://ha.test:8123'

  /** Every service call that was attempted, also those that were refused. */
  readonly serviceCalls: ServiceCall[] = []
  /** How often each registry was requested. */
  readonly fetchCount = { entity: 0, area: 0, device: 0 }
  /** How often the sign-in was started. */
  signInCalls = 0
  storedTokens: boolean
  connectionStatus: ConnectionStatus = 'connected'

  private scenario: HaScenario
  private readonly unreachable: boolean
  private readonly tokensInvalid: boolean
  private connected = false
  private serviceFailure: string | undefined
  private registryFailure = false
  private readonly statusListeners = new Set<(status: ConnectionStatus) => void>()
  private readonly lostListeners = new Set<() => void>()
  private readonly stateListeners = new Set<(states: RawStates) => void>()
  private readonly registryListeners = new Set<(kind: RegistryKind) => void>()

  constructor(scenario: HaScenario, options: FakeOptions = {}) {
    this.scenario = clone(scenario)
    this.storedTokens = options.storedTokens ?? false
    this.unreachable = options.unreachable ?? false
    this.tokensInvalid = options.tokensInvalid ?? false
  }

  async restoreSession(): Promise<boolean> {
    return this.storedTokens
  }

  async signIn(): Promise<void> {
    this.signInCalls += 1
    this.storedTokens = true
  }

  async signOut(): Promise<void> {
    this.storedTokens = false
    this.connected = false
  }

  async connect(): Promise<void> {
    if (this.unreachable) throw new HaUnreachableError(this.haUrl)
    if (this.tokensInvalid || !this.storedTokens) {
      this.storedTokens = false
      throw new HaAuthError()
    }
    this.connected = true
    this.connectionStatus = 'connected'
  }

  onConnectionStatus(listener: (status: ConnectionStatus) => void): Unsubscribe {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  onSessionLost(listener: () => void): Unsubscribe {
    this.lostListeners.add(listener)
    return () => this.lostListeners.delete(listener)
  }

  subscribeStates(listener: (states: RawStates) => void): Unsubscribe {
    this.stateListeners.add(listener)
    listener(this.statesByEntityId())
    return () => this.stateListeners.delete(listener)
  }

  async fetchEntityRegistry(): Promise<RawEntityRegistry> {
    this.fetchCount.entity += 1
    this.failIfRegistryBroken()
    return clone(this.scenario.entityRegistry)
  }

  async fetchAreaRegistry(): Promise<RawArea[]> {
    this.fetchCount.area += 1
    this.failIfRegistryBroken()
    return clone(this.scenario.areas)
  }

  async fetchDeviceRegistry(): Promise<RawDevice[]> {
    this.fetchCount.device += 1
    this.failIfRegistryBroken()
    return clone(this.scenario.devices)
  }

  subscribeRegistryUpdates(listener: (kind: RegistryKind) => void): Unsubscribe {
    this.registryListeners.add(listener)
    return () => this.registryListeners.delete(listener)
  }

  async callService(domain: string, service: string, entityId: string): Promise<void> {
    this.serviceCalls.push({ domain, service, entityId })
    if (this.connectionStatus === 'reconnecting') throw new HaUnreachableError(this.haUrl)
    if (this.serviceFailure !== undefined) {
      const reason = this.serviceFailure
      this.serviceFailure = undefined
      throw new HaServiceError(reason)
    }
  }

  // Test controls

  /** Home Assistant reports a new state; subscribers get all states again. */
  setState(entityId: string, state: string, attributes: RawState['attributes'] = {}): void {
    const existing = this.scenario.states.find((s) => s.entity_id === entityId)
    if (existing) {
      existing.state = state
      existing.attributes = { ...existing.attributes, ...attributes }
    } else {
      this.scenario.states.push({ entity_id: entityId, state, attributes })
    }
    if (this.connected) this.emitStates()
  }

  /** Replaces what the registries answer from now on (does not emit an event). */
  setRegistries(change: Partial<Pick<HaScenario, 'entityRegistry' | 'areas' | 'devices'>>): void {
    this.scenario = { ...this.scenario, ...clone(change) }
  }

  /** Home Assistant announces that a registry changed. */
  emitRegistryChange(kind: RegistryKind): void {
    for (const listener of [...this.registryListeners]) listener(kind)
  }

  /** The socket closes; the library starts to reconnect. */
  disconnect(): void {
    this.connected = false
    this.connectionStatus = 'reconnecting'
    for (const listener of [...this.statusListeners]) listener('reconnecting')
  }

  /** The socket is ready again; the library resubscribes the states. */
  reconnect(publishSnapshot = true): void {
    this.connected = true
    this.connectionStatus = 'connected'
    for (const listener of [...this.statusListeners]) listener('connected')
    if (publishSnapshot) this.emitStates()
  }

  /** The next `callService` is refused with this reason. */
  failNextServiceCall(reason: string): void {
    this.serviceFailure = reason
  }

  /** The registry requests are refused until `repairRegistries`. */
  breakRegistries(): void {
    this.registryFailure = true
  }

  repairRegistries(): void {
    this.registryFailure = false
  }

  /** The access token stops being valid and cannot be refreshed. */
  invalidateToken(): void {
    this.storedTokens = false
    this.connected = false
    for (const listener of [...this.lostListeners]) listener()
  }

  /** How many listeners follow the states; zero after the session ended. */
  get stateSubscribers(): number {
    return this.stateListeners.size
  }

  get isConnected(): boolean {
    return this.connected
  }

  private failIfRegistryBroken(): void {
    if (this.registryFailure) throw new Error('registry request failed')
  }

  private statesByEntityId(): RawStates {
    return Object.fromEntries(this.scenario.states.map((s) => [s.entity_id, clone(s)]))
  }

  private emitStates(): void {
    for (const listener of [...this.stateListeners]) listener(this.statesByEntityId())
  }
}

/**
 * A small home: two rooms (the kitchen own area, the living room by device area), a sensor without a room,
 * a hidden light, a diagnostic sensor, an unavailable switch and a climate entity.
 */
export function homeScenario(): HaScenario {
  const state = (entity_id: string, value: string, friendly_name?: string): RawState => ({
    entity_id,
    state: value,
    attributes: friendly_name === undefined ? {} : { friendly_name },
  })
  return {
    states: [
      state('light.kitchen', 'on', 'Kitchen light'),
      state('switch.kitchen_socket', 'unavailable', 'Kitchen socket'),
      state('light.living_room', 'off', 'Living room light'),
      state('sensor.outdoor_temperature', '7.5', 'Outdoor temperature'),
      state('light.attic_spare', 'off', 'Attic spare'),
      state('sensor.router_uptime', '12', 'Router uptime'),
      state('climate.living_room', 'heat', 'Living room heating'),
    ],
    entityRegistry: {
      entity_categories: { '0': 'config', '1': 'diagnostic' },
      entities: [
        { ei: 'light.kitchen', ai: 'kitchen', en: 'Kitchen light' },
        { ei: 'switch.kitchen_socket', ai: 'kitchen', en: 'Kitchen socket' },
        { ei: 'light.living_room', di: 'device-lr', en: 'Living room light' },
        { ei: 'climate.living_room', di: 'device-lr', en: 'Living room heating' },
        { ei: 'sensor.outdoor_temperature', en: 'Outdoor temperature' },
        { ei: 'light.attic_spare', ai: 'kitchen', hb: true, en: 'Attic spare' },
        { ei: 'sensor.router_uptime', ec: 1, en: 'Router uptime' },
      ],
    },
    areas: [
      { area_id: 'kitchen', name: 'Kitchen' },
      { area_id: 'living-room', name: 'Living room' },
    ],
    devices: [{ id: 'device-lr', area_id: 'living-room' }],
  }
}
