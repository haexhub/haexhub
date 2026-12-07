import { ref } from 'vue'

import type { HaClient } from './client'
import type { ConnectionStatus } from './types'

/** The state of the socket (data-model: Connection). */
export function createConnection(client: HaClient) {
  const status = ref<ConnectionStatus>('connected')

  client.onConnectionStatus((next) => {
    status.value = next
  })

  /** A new session starts with a connection that is ready. */
  const reset = () => {
    status.value = 'connected'
  }

  return { status, reset }
}

export type HaConnection = ReturnType<typeof createConnection>
