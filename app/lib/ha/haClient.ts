/**
 * The `HaClient` on top of `home-assistant-js-websocket` (research R2): sign-in with the OAuth2 code flow and
 * PKCE, tokens in `localStorage`, a socket that reconnects on its own, and the commands of the contract
 * (specs/001-ha-room-dashboard/contracts/ha-websocket.md). Its side effects are injected so tests can run without
 * a browser or a network.
 */
import * as haLibrary from 'home-assistant-js-websocket'
import type { AuthData, Connection } from 'home-assistant-js-websocket'

import { HaAuthError, HaServiceError, HaUnreachableError, type HaClient, type Unsubscribe } from './client'
import type {
  ConnectionStatus,
  RawArea,
  RawDevice,
  RawEntityRegistry,
  RawStates,
  RegistryKind,
} from './types'

export const TOKEN_STORAGE_KEY = 'haexhub.hassTokens'

type Library = Pick<typeof haLibrary, 'getAuth' | 'createConnection' | 'subscribeEntities' | 'callService'>

export interface LibraryDeps {
  library: Library
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  location: { search: string; pathname: string }
  secureContext: boolean
  /** Replaces the address in the address bar without a reload. */
  replaceUrl: (path: string) => void
}

function browserDeps(): LibraryDeps {
  return {
    library: haLibrary,
    storage: window.localStorage,
    location: window.location,
    secureContext: window.isSecureContext,
    replaceUrl: (path) => window.history.replaceState(null, '', path),
  }
}

/** The registry events, in the order they are subscribed, and the registry each one names. */
const REGISTRY_EVENTS: ReadonlyArray<readonly [string, RegistryKind]> = [
  ['area_registry_updated', 'area'],
  ['device_registry_updated', 'device'],
  ['entity_registry_updated', 'entity'],
]

const isAuthRejection = (error: unknown) =>
  error === haLibrary.ERR_INVALID_AUTH || error === haLibrary.ERR_INVALID_AUTH_CALLBACK

export function createHaClient(haUrl: string, deps: LibraryDeps = browserDeps()): HaClient {
  const { library, storage } = deps
  let auth: Awaited<ReturnType<Library['getAuth']>> | undefined
  let connection: Connection | undefined
  const statusListeners = new Set<(status: ConnectionStatus) => void>()
  const lostListeners = new Set<() => void>()

  function loadTokens(): AuthData | null {
    const text = storage.getItem(TOKEN_STORAGE_KEY)
    if (text === null) return null
    try {
      const data = JSON.parse(text) as AuthData
      // Tokens of another Home Assistant must neither be used nor trigger a sign-in there.
      if (data.hassUrl === haUrl) return data
    } catch {
      // Broken text counts as no tokens.
    }
    storage.removeItem(TOKEN_STORAGE_KEY)
    return null
  }

  function saveTokens(data: AuthData | null): void {
    if (data === null) storage.removeItem(TOKEN_STORAGE_KEY)
    else storage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(data))
  }

  const authOptions = {
    hassUrl: haUrl,
    limitHassInstance: true,
    saveTokens,
    loadTokens: async () => loadTokens(),
  }

  function requireConnection(): Connection {
    if (!connection) throw new HaAuthError()
    return connection
  }

  function sessionLost(): void {
    saveTokens(null)
    for (const listener of [...lostListeners]) listener()
  }

  return {
    haUrl,

    async restoreSession() {
      const returning = new URLSearchParams(deps.location.search).has('auth_callback')
      if (!returning && loadTokens() === null) return false
      try {
        auth = await library.getAuth(authOptions)
        return true
      } catch (error) {
        if (isAuthRejection(error)) {
          saveTokens(null)
          return false
        }
        throw new HaUnreachableError(haUrl)
      } finally {
        if (returning) deps.replaceUrl(deps.location.pathname)
      }
    },

    async signIn() {
      if (!deps.secureContext) {
        throw new Error('secure_context_required')
      }
      saveTokens(null)
      // Without tokens the library sends the browser to the Home Assistant login and never returns.
      auth = await library.getAuth(authOptions)
    },

    async signOut() {
      const current = auth
      auth = undefined
      connection?.close()
      connection = undefined
      saveTokens(null)
      try {
        await current?.revoke()
      } catch {
        // Revoking is best effort: the tokens are gone from this browser either way.
      }
      saveTokens(null)
    },

    async connect() {
      if (!auth) throw new HaAuthError()
      try {
        // No retry at the first connect: an unreachable address must show up at once.
        connection = await library.createConnection({ auth, setupRetry: 0 })
      } catch (error) {
        if (error === haLibrary.ERR_INVALID_AUTH) {
          saveTokens(null)
          throw new HaAuthError()
        }
        throw new HaUnreachableError(haUrl)
      }
      connection.addEventListener('disconnected', () => {
        for (const listener of [...statusListeners]) listener('reconnecting')
      })
      connection.addEventListener('ready', () => {
        for (const listener of [...statusListeners]) listener('connected')
      })
      connection.addEventListener('reconnect-error', (_conn, error) => {
        if (error === haLibrary.ERR_INVALID_AUTH) sessionLost()
      })
    },

    onConnectionStatus(listener) {
      statusListeners.add(listener)
      return () => statusListeners.delete(listener)
    },

    onSessionLost(listener) {
      lostListeners.add(listener)
      return () => lostListeners.delete(listener)
    },

    subscribeStates(listener): Unsubscribe {
      return library.subscribeEntities(requireConnection(), (entities) => listener(entities as RawStates))
    },

    fetchEntityRegistry() {
      return requireConnection().sendMessagePromise<RawEntityRegistry>({
        type: 'config/entity_registry/list_for_display',
      })
    },

    fetchAreaRegistry() {
      return requireConnection().sendMessagePromise<RawArea[]>({ type: 'config/area_registry/list' })
    },

    fetchDeviceRegistry() {
      return requireConnection().sendMessagePromise<RawDevice[]>({ type: 'config/device_registry/list' })
    },

    subscribeRegistryUpdates(listener): Unsubscribe {
      const current = requireConnection()
      const subscriptions = REGISTRY_EVENTS.map(([type, kind]) =>
        current.subscribeEvents(() => listener(kind), type),
      )
      return () => {
        for (const subscription of subscriptions) void subscription.then((stop) => stop()).catch(() => {})
      }
    },

    async callService(domain, service, entityId) {
      try {
        await library.callService(requireConnection(), domain, service, undefined, { entity_id: entityId })
      } catch (error) {
        if (error === haLibrary.ERR_CONNECTION_LOST) throw new HaUnreachableError(haUrl)
        const reason =
          typeof error === 'object' && error !== null && 'message' in error
            ? String((error as { message: unknown }).message)
            : 'The action failed.'
        throw new HaServiceError(reason)
      }
    },
  }
}
