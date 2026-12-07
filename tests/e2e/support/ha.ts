/**
 * Talks to the Home Assistant of the compose stack the way an administrator would, to prepare test data and to
 * change what the dashboard must follow. Used by the end-to-end tests only.
 */
import { compose, e2ePorts } from './stack'

const { haPort, hubPort } = e2ePorts()
export const HA_URL = `http://localhost:${haPort}`
export const HUB_URL = `http://localhost:${hubPort}`
const CLIENT_ID = `${HUB_URL}/`

export interface Credentials {
  admin: string
  viewer: string
  password: string
}

/**
 * Fixed test usernames and the password of this run. The password is made by the global setup for the stack it
 * starts and handed to the workers through the environment; nothing of it is stored.
 */
export function credentials(): Credentials {
  const password = process.env.HAEXHUB_E2E_PASSWORD
  if (!password) throw new Error('HAEXHUB_E2E_PASSWORD is missing: the global setup makes it for the stack it starts.')
  return { admin: 'admin', viewer: 'viewer', password }
}

const json = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export async function waitForHa(timeoutMs = 240_000): Promise<void> {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    try {
      if ((await fetch(`${HA_URL}/api/onboarding`)).ok) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new Error(`Home Assistant did not answer at ${HA_URL}`)
}

async function tokenFromCode(code: string): Promise<string> {
  const response = await fetch(`${HA_URL}/auth/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: CLIENT_ID }),
  })
  return ((await response.json()) as { access_token: string }).access_token
}

export async function login(username: string, password: string): Promise<string> {
  const flow = (await (
    await fetch(`${HA_URL}/auth/login_flow`, json({ client_id: CLIENT_ID, handler: ['homeassistant', null], redirect_uri: CLIENT_ID }))
  ).json()) as { flow_id: string }
  const done = (await (
    await fetch(`${HA_URL}/auth/login_flow/${flow.flow_id}`, json({ username, password, client_id: CLIENT_ID }))
  ).json()) as { result?: string }
  if (!done.result) throw new Error(`Home Assistant refused the login of ${username}`)
  return tokenFromCode(done.result)
}

export interface AdminSocket {
  call: <T = unknown>(message: Record<string, unknown>) => Promise<T>
  close: () => void
}

export async function adminSocket(accessToken: string): Promise<AdminSocket> {
  const socket = new WebSocket(`${HA_URL.replace(/^http/, 'ws')}/api/websocket`)
  const pending = new Map<number, (message: { success: boolean; result: unknown; error?: unknown }) => void>()
  let nextId = 0
  await new Promise<void>((resolve, reject) => {
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data))
      if (message.type === 'auth_required') socket.send(JSON.stringify({ type: 'auth', access_token: accessToken }))
      else if (message.type === 'auth_ok') resolve()
      else if (message.type === 'auth_invalid') reject(new Error('auth_invalid'))
      else if (message.id && pending.has(message.id)) {
        pending.get(message.id)!(message)
        pending.delete(message.id)
      }
    }
    socket.onerror = socket.onclose = () => {
      for (const finish of pending.values()) finish({ success: false, result: null, error: 'socket closed' })
      pending.clear()
      reject(new Error('socket closed before authentication completed'))
    }
  })
  return {
    call: <T>(message: Record<string, unknown>) =>
      new Promise<T>((resolve, reject) => {
        const id = ++nextId
        pending.set(id, (answer) => (answer.success ? resolve(answer.result as T) : reject(new Error(JSON.stringify(answer.error)))))
        try {
          socket.send(JSON.stringify({ id, ...message }))
        } catch (error) {
          pending.delete(id)
          reject(error)
        }
      }),
    close: () => socket.close(),
  }
}

/** Makes the administrator and the viewer on a fresh Home Assistant; does nothing on one that has them. */
async function ensureUsers(): Promise<void> {
  const { admin, viewer, password } = credentials()
  const steps = (await (await fetch(`${HA_URL}/api/onboarding`)).json()) as Array<{ step: string; done: boolean }>
  if (steps.find((step) => step.step === 'user' && !step.done)) {
    await fetch(`${HA_URL}/api/onboarding/users`, json({ client_id: CLIENT_ID, name: 'Admin', username: admin, password, language: 'en' }))
  }
  const socket = await adminSocket(await login(admin, password))
  try {
    const users = await socket.call<Array<{
      id: string
      username: string | null
      name: string
      credentials: Array<{ type: string }>
    }>>({ type: 'config/auth/list' })
    let viewerUser = users.find((user) => user.name === 'Viewer')
    if (!viewerUser) {
      const created = await socket.call<{ user: { id: string } }>({ type: 'config/auth/create', name: 'Viewer', group_ids: ['system-users'] })
      viewerUser = { id: created.user.id, username: null, name: 'Viewer', credentials: [] }
    }
    if (viewerUser.username && viewerUser.username !== viewer) {
      throw new Error(`The existing Viewer account uses username ${viewerUser.username}; the E2E user must be ${viewer}.`)
    }
    if (!viewerUser.credentials.some((credential) => credential.type === 'homeassistant')) {
      await socket.call({ type: 'config/auth_provider/homeassistant/create', user_id: viewerUser.id, username: viewer, password })
    }
  } finally {
    socket.close()
  }
}

/** The demo integration brings lights, switches, devices and entities in every category. */
async function ensureDemo(): Promise<void> {
  const config = compose(['exec', '-T', 'homeassistant', 'cat', '/config/configuration.yaml'])
  if (/^demo:/m.test(config)) return
  compose(['exec', '-T', 'homeassistant', 'sh', '-c', 'printf "\\ndemo:\\n" >> /config/configuration.yaml'])
  compose(['restart', 'homeassistant'])
  await new Promise((resolve) => setTimeout(resolve, 5000))
  await waitForHa()
}

export const ROOMS = { kitchen: 'Kitchen', living: 'Living Room' } as const

/** Rooms, the two demo lights and the demo switch in them, one hidden light, and 200 helpers for the volume check. */
async function ensureHome(): Promise<void> {
  const { admin, password } = credentials()
  const socket = await adminSocket(await login(admin, password))
  try {
    // The demo entities appear a little after Home Assistant answers.
    let entities: Array<{ entity_id: string; device_id: string | null }> = []
    for (let attempt = 0; attempt < 30 && !entities.some((e) => e.entity_id === 'light.kitchen_lights'); attempt++) {
      entities = await socket.call({ type: 'config/entity_registry/list' })
      if (!entities.some((e) => e.entity_id === 'light.kitchen_lights')) await new Promise((resolve) => setTimeout(resolve, 2000))
    }
    const areas = await socket.call<Array<{ area_id: string; name: string }>>({ type: 'config/area_registry/list' })
    const areaOf = async (name: string): Promise<string> =>
      areas.find((area) => area.name === name)?.area_id ??
      (await socket.call<{ area_id: string }>({ type: 'config/area_registry/create', name })).area_id
    const kitchen = await areaOf(ROOMS.kitchen)
    const living = await areaOf(ROOMS.living)
    const deviceOf = (entityId: string) => entities.find((e) => e.entity_id === entityId)!.device_id!
    await socket.call({ type: 'config/device_registry/update', device_id: deviceOf('light.kitchen_lights'), area_id: kitchen })
    await socket.call({ type: 'config/device_registry/update', device_id: deviceOf('light.living_room_rgbww_lights'), area_id: living })
    await socket.call({ type: 'config/device_registry/update', device_id: deviceOf('switch.decorative_lights'), area_id: living })
    await socket.call({ type: 'config/entity_registry/update', entity_id: 'light.bed_light', hidden_by: 'user' })

    const have = new Set(entities.map((e) => e.entity_id))
    for (let n = 1; n <= 200; n++) {
      if (have.has(`input_boolean.e2e_helper_${n}`)) continue
      await socket.call({ type: 'input_boolean/create', name: `E2E helper ${n}` })
    }
  } finally {
    socket.close()
  }
}

/** Prepares an empty Home Assistant for the end-to-end tests; safe to run again. */
export async function prepareHa(): Promise<void> {
  await waitForHa()
  await ensureUsers()
  await ensureDemo()
  await ensureHome()
}

export async function entityState(entityId: string): Promise<string> {
  const { admin, password } = credentials()
  const socket = await adminSocket(await login(admin, password))
  try {
    const states = await socket.call<Array<{ entity_id: string; state: string }>>({ type: 'get_states' })
    return states.find((state) => state.entity_id === entityId)?.state ?? 'missing'
  } finally {
    socket.close()
  }
}

export async function setLight(entityId: string, on: boolean): Promise<void> {
  const { admin, password } = credentials()
  const socket = await adminSocket(await login(admin, password))
  try {
    await socket.call({ type: 'call_service', domain: 'light', service: on ? 'turn_on' : 'turn_off', target: { entity_id: entityId } })
  } finally {
    socket.close()
  }
}
