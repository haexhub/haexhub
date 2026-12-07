/**
 * The one boundary to Home Assistant (specs/001-ha-room-dashboard/contracts/ha-websocket.md).
 * Everything above this interface is testable against a fake; the library-backed class is added
 * below the interface (task T033).
 */
import type {
  ConnectionStatus,
  RawArea,
  RawDevice,
  RawEntityRegistry,
  RawStates,
  RegistryKind,
} from './types'

export type Unsubscribe = () => void

/** Home Assistant could not be reached (first connect or no route). */
export class HaUnreachableError extends Error {
  constructor(
    readonly haUrl: string,
    message = `Home Assistant cannot be reached at ${haUrl}`,
  ) {
    super(message)
    this.name = 'HaUnreachableError'
  }
}

/** The tokens are invalid and cannot be refreshed: the session is gone. */
export class HaAuthError extends Error {
  constructor(message = 'The Home Assistant session is not valid') {
    super(message)
    this.name = 'HaAuthError'
  }
}

/** Home Assistant rejected a service call; `reason` is what it said. */
export class HaServiceError extends Error {
  constructor(readonly reason: string) {
    super(reason)
    this.name = 'HaServiceError'
  }
}

export interface HaClient {
  /** The Home Assistant address in use. */
  readonly haUrl: string

  /**
   * Uses tokens stored by an earlier visit, or finishes a sign-in the browser has just come back from.
   * Resolves `true` when a session exists, `false` when the user has to sign in. Never starts the sign-in.
   */
  restoreSession(): Promise<boolean>
  /** Starts sign-in at Home Assistant's login page; rejects if an insecure page would omit PKCE. */
  signIn(): Promise<void>
  /** Forgets the tokens. */
  signOut(): Promise<void>
  /**
   * Opens the connection with the current session. Rejects with `HaUnreachableError` when Home Assistant
   * cannot be reached and with `HaAuthError` when the tokens are not valid.
   */
  connect(): Promise<void>

  /** Reports `reconnecting` after the connection is lost and `connected` after it is ready again. */
  onConnectionStatus(listener: (status: ConnectionStatus) => void): Unsubscribe
  /** Reports that the session is gone (invalid token, failed refresh); the tokens are already cleared. */
  onSessionLost(listener: () => void): Unsubscribe

  /** Calls the listener with all states at once and again after every change. */
  subscribeStates(listener: (states: RawStates) => void): Unsubscribe
  /** `config/entity_registry/list_for_display` */
  fetchEntityRegistry(): Promise<RawEntityRegistry>
  /** `config/area_registry/list` */
  fetchAreaRegistry(): Promise<RawArea[]>
  /** `config/device_registry/list` */
  fetchDeviceRegistry(): Promise<RawDevice[]>
  /** The `*_registry_updated` events; the listener is told which registry changed. */
  subscribeRegistryUpdates(listener: (kind: RegistryKind) => void): Unsubscribe

  /** `call_service` on one entity. Rejects with `HaServiceError` when Home Assistant refuses. */
  callService(domain: string, service: string, entityId: string): Promise<void>
}
