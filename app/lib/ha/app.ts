import type { HaClient } from './client'
import { createConnection } from './connection'
import { createEntityControl } from './control'
import { createHome } from './home'
import { createSession } from './session'

/** The session, the connection, the home and the control of one `HaClient`, wired together. */
export function createHaApp(client: HaClient) {
  const session = createSession(client)
  const connection = createConnection(client)
  const home = createHome(client, session, connection)
  const control = createEntityControl(client, home, connection)
  return { session, connection, home, control, start: session.start }
}

export type HaApp = ReturnType<typeof createHaApp>
