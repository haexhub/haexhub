import { describe, expect, it, vi } from 'vitest'

import {
  ERR_CANNOT_CONNECT,
  ERR_CONNECTION_LOST,
  ERR_INVALID_AUTH,
  ERR_INVALID_AUTH_CALLBACK,
} from 'home-assistant-js-websocket'

import { HaAuthError, HaServiceError, HaUnreachableError } from '~/lib/ha/client'
import { createHaClient, TOKEN_STORAGE_KEY, type LibraryDeps } from '~/lib/ha/haClient'

const HA_URL = 'http://ha.test:8123'
const tokens = (hassUrl = HA_URL) => ({
  hassUrl,
  clientId: 'http://hub.test/',
  expires: Date.now() + 1000,
  refresh_token: 'r',
  access_token: 'a',
  expires_in: 1800,
})

type Listener = (conn: unknown, data?: unknown) => void

function fakeConn() {
  const listeners = new Map<string, Listener>()
  return {
    listeners,
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    sendMessagePromise: vi.fn(async (_message: { type: string }) => ({}) as unknown),
    subscribeEvents: vi.fn(async (_cb: (event: unknown) => void, _type: string) => async () => {}),
    emit: (type: string, data?: unknown) => listeners.get(type)?.({}, data),
  }
}

function setup(overrides: { search?: string; stored?: unknown; secureContext?: boolean } = {}) {
  const data = new Map<string, string>()
  if (overrides.stored !== undefined) data.set(TOKEN_STORAGE_KEY, JSON.stringify(overrides.stored))
  const conn = fakeConn()
  const auth = { data: tokens(), accessToken: 'a' }
  const library = {
    getAuth: vi.fn(async (_options: unknown) => auth),
    createConnection: vi.fn(async (_options: unknown) => conn),
    subscribeEntities: vi.fn((_conn: unknown, _cb: (entities: unknown) => void) => () => {}),
    callService: vi.fn(async (..._args: unknown[]) => ({})),
  }
  const replaceUrl = vi.fn()
  const deps: LibraryDeps = {
    library: library as unknown as LibraryDeps['library'],
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    },
    location: { search: overrides.search ?? '', pathname: '/' },
    secureContext: overrides.secureContext ?? true,
    replaceUrl,
  }
  return { client: createHaClient(HA_URL, deps), data, conn, library, replaceUrl }
}

describe('restoreSession', () => {
  it('is false without tokens and without a returning sign-in, and never starts the sign-in', async () => {
    const { client, library } = setup()
    expect(await client.restoreSession()).toBe(false)
    expect(library.getAuth).not.toHaveBeenCalled()
  })

  it('is true with tokens of an earlier visit (FR-003)', async () => {
    const { client, library } = setup({ stored: tokens() })
    expect(await client.restoreSession()).toBe(true)
    expect(library.getAuth).toHaveBeenCalledWith(expect.objectContaining({ hassUrl: HA_URL, limitHassInstance: true }))
  })

  it('ignores and removes tokens that belong to another Home Assistant address', async () => {
    const { client, data, library } = setup({ stored: tokens('http://other:8123') })
    expect(await client.restoreSession()).toBe(false)
    expect(library.getAuth).not.toHaveBeenCalled()
    expect(data.has(TOKEN_STORAGE_KEY)).toBe(false)
  })

  it('finishes a sign-in the browser has come back from and removes the sign-in query from the address', async () => {
    const { client, library, replaceUrl } = setup({ search: '?auth_callback=1&code=c&state=s' })
    expect(await client.restoreSession()).toBe(true)
    expect(library.getAuth).toHaveBeenCalledTimes(1)
    expect(replaceUrl).toHaveBeenCalledWith('/')
  })

  it('is false and forgets the tokens when they are rejected', async () => {
    const { client, data, library } = setup({ stored: tokens() })
    library.getAuth.mockRejectedValueOnce(ERR_INVALID_AUTH)
    expect(await client.restoreSession()).toBe(false)
    expect(data.has(TOKEN_STORAGE_KEY)).toBe(false)
  })

  it('is false when a returning sign-in is not valid', async () => {
    const { client, library } = setup({ search: '?auth_callback=1&state=forged' })
    library.getAuth.mockRejectedValueOnce(ERR_INVALID_AUTH_CALLBACK)
    expect(await client.restoreSession()).toBe(false)
  })
})

describe('signIn', () => {
  it('forgets old tokens and hands over to the Home Assistant login', async () => {
    const { client, data, library } = setup({ stored: tokens() })
    await client.signIn()
    expect(data.has(TOKEN_STORAGE_KEY)).toBe(false)
    expect(library.getAuth).toHaveBeenCalledWith(expect.objectContaining({ hassUrl: HA_URL, limitHassInstance: true }))
  })

  it('stores the tokens the library hands over', async () => {
    const { client, data, library } = setup()
    await client.signIn()
    const options = library.getAuth.mock.calls[0]![0] as { saveTokens: (t: unknown) => void }
    options.saveTokens(tokens())
    expect(JSON.parse(data.get(TOKEN_STORAGE_KEY)!)).toMatchObject({ hassUrl: HA_URL, refresh_token: 'r' })
    options.saveTokens(null)
    expect(data.has(TOKEN_STORAGE_KEY)).toBe(false)
  })

  it('does not start an OAuth flow without a secure browser context', async () => {
    const { client, library } = setup({ secureContext: false })
    await expect(client.signIn()).rejects.toThrow('secure_context_required')
    expect(library.getAuth).not.toHaveBeenCalled()
  })
})

describe('connect', () => {
  it('rejects with HaUnreachableError naming the address when Home Assistant cannot be reached', async () => {
    const { client, library } = setup({ stored: tokens() })
    await client.restoreSession()
    library.createConnection.mockRejectedValue(ERR_CANNOT_CONNECT)
    await expect(client.connect()).rejects.toMatchObject({ name: 'HaUnreachableError', haUrl: HA_URL })
    await expect(client.connect()).rejects.toBeInstanceOf(HaUnreachableError)
  })

  it('rejects with HaAuthError and forgets the tokens when they are not valid', async () => {
    const { client, data, library } = setup({ stored: tokens() })
    await client.restoreSession()
    library.createConnection.mockRejectedValueOnce(ERR_INVALID_AUTH)
    await expect(client.connect()).rejects.toBeInstanceOf(HaAuthError)
    expect(data.has(TOKEN_STORAGE_KEY)).toBe(false)
  })

  it('rejects with HaAuthError when there is no session to connect with', async () => {
    const { client } = setup()
    await expect(client.connect()).rejects.toBeInstanceOf(HaAuthError)
  })

  it('reports reconnecting on disconnected and connected on ready', async () => {
    const { client, conn } = setup({ stored: tokens() })
    const seen: string[] = []
    client.onConnectionStatus((status) => seen.push(status))
    await client.restoreSession()
    await client.connect()
    conn.emit('disconnected')
    conn.emit('ready')
    expect(seen).toEqual(['reconnecting', 'connected'])
  })

  it('reports a lost session and forgets the tokens when the reconnect finds them invalid', async () => {
    const { client, conn, data } = setup({ stored: tokens() })
    const lost = vi.fn()
    client.onSessionLost(lost)
    await client.restoreSession()
    await client.connect()
    conn.emit('reconnect-error', ERR_INVALID_AUTH)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(data.has(TOKEN_STORAGE_KEY)).toBe(false)
  })
})

describe('requests', () => {
  async function connected() {
    const ctx = setup({ stored: tokens() })
    await ctx.client.restoreSession()
    await ctx.client.connect()
    return ctx
  }

  it('asks the three registries with their commands', async () => {
    const { client, conn } = await connected()
    await client.fetchEntityRegistry()
    await client.fetchAreaRegistry()
    await client.fetchDeviceRegistry()
    expect(conn.sendMessagePromise.mock.calls.map(([message]) => message.type)).toEqual([
      'config/entity_registry/list_for_display',
      'config/area_registry/list',
      'config/device_registry/list',
    ])
  })

  it('subscribes to the three registry update events and names the registry that changed', async () => {
    const { client, conn } = await connected()
    const seen: string[] = []
    client.subscribeRegistryUpdates((kind) => seen.push(kind))
    await Promise.resolve()
    expect(conn.subscribeEvents.mock.calls.map(([, type]) => type)).toEqual([
      'area_registry_updated',
      'device_registry_updated',
      'entity_registry_updated',
    ])
    for (const [callback] of conn.subscribeEvents.mock.calls) callback({})
    expect(seen).toEqual(['area', 'device', 'entity'])
  })

  it('calls a service on one entity as the target', async () => {
    const { client, library, conn } = await connected()
    await client.callService('light', 'toggle', 'light.kitchen')
    expect(library.callService).toHaveBeenCalledWith(conn, 'light', 'toggle', undefined, { entity_id: 'light.kitchen' })
  })

  it('turns a refusal by Home Assistant into HaServiceError with its reason', async () => {
    const { client, library } = await connected()
    library.callService.mockRejectedValueOnce({ code: 'not_found', message: 'Service not found.' })
    await expect(client.callService('light', 'toggle', 'light.x')).rejects.toMatchObject({
      name: 'HaServiceError',
      reason: 'Service not found.',
    })
    library.callService.mockRejectedValueOnce(ERR_CONNECTION_LOST)
    await expect(client.callService('light', 'toggle', 'light.x')).rejects.toBeInstanceOf(HaUnreachableError)
    library.callService.mockRejectedValueOnce(new Error('boom'))
    await expect(client.callService('light', 'toggle', 'light.x')).rejects.toBeInstanceOf(HaServiceError)
  })

  it('hands the library states to the listener as they are', async () => {
    const { client, library } = await connected()
    const listener = vi.fn()
    client.subscribeStates(listener)
    const [, callback] = library.subscribeEntities.mock.calls[0]!
    const states = { 'light.a': { entity_id: 'light.a', state: 'on', attributes: {} } }
    callback(states)
    expect(listener).toHaveBeenCalledWith(states)
  })
})
