import { HaServiceError, HaUnreachableError, type HaClient } from './client'
import type { HaConnection } from './connection'
import type { HaHome } from './home'

/**
 * Operates entities (spec US2). A call goes out only for an entity that is shown, operable and while the connection
 * is up. The shown state never changes because of a call: it changes when Home Assistant reports the new state
 * (FR-010). A refusal is reported with the reason Home Assistant gave.
 */
export function createEntityControl(client: HaClient, home: HaHome, connection: HaConnection) {
  const errorListeners = new Set<(reason: string) => void>()
  const inFlight = new Set<string>()

  const onError = (listener: (reason: string) => void) => {
    errorListeners.add(listener)
    return () => errorListeners.delete(listener)
  }

  async function toggle(entityId: string): Promise<void> {
    if (connection.status.value !== 'connected' || inFlight.has(entityId)) return
    const entity = home.rooms.value.flatMap((room) => room.entities).find((candidate) => candidate.entityId === entityId)
    if (!entity?.operable) return
    inFlight.add(entityId)
    try {
      await client.callService(entity.domain, 'toggle', entity.entityId)
    } catch (error) {
      if (!(error instanceof HaServiceError || error instanceof HaUnreachableError)) throw error
      const reason = error instanceof HaServiceError ? error.reason : error.message
      for (const listener of [...errorListeners]) listener(reason)
    } finally {
      inFlight.delete(entityId)
    }
  }

  return { toggle, onError }
}

export type HaControl = ReturnType<typeof createEntityControl>
