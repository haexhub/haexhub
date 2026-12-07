import { computed, ref } from 'vue'

import type { HaClient } from './client'
import type { ConnectionStatus } from './types'

/** The state of the socket (data-model: Connection). */
export function createConnection(client: HaClient) {
  const socketStatus = ref<ConnectionStatus>('connected')
  const recoveryPending = ref(false)
  const status = computed(() => (recoveryPending.value ? 'reconnecting' : socketStatus.value))

  client.onConnectionStatus((next) => {
    if (next === 'reconnecting') recoveryPending.value = true
    socketStatus.value = next
  })

  /** A new session starts with a connection that is ready. */
  const reset = () => {
    recoveryPending.value = false
    socketStatus.value = 'connected'
  }

  const finishRecovery = () => {
    recoveryPending.value = false
  }

  return { status, socketStatus, reset, finishRecovery }
}

export type HaConnection = ReturnType<typeof createConnection>
