import type { HaClient } from './client'
import { createConnection } from './connection'
import { createHome } from './home'
import { createSession } from './session'

/** The session, the connection and the home of one `HaClient`, wired together. */
export function createHaApp(client: HaClient) {
  const session = createSession(client)
  const connection = createConnection(client)
  const home = createHome(client, session, connection)
  return { session, connection, home, start: session.start }
}

export type HaApp = ReturnType<typeof createHaApp>
