import { ref, watch } from 'vue'

import { HaAuthError, HaUnreachableError, type HaClient } from './client'
import type { SessionStatus } from './types'

/**
 * The sign-in state (data-model: Session). `signed-in` only after the connection is open with a valid
 * session; it ends when the session is lost or on request.
 */
export function createSession(client: HaClient) {
  const status = ref<SessionStatus>('signed-out')
  /** Set when Home Assistant could not be reached: the address that was tried. */
  const unreachableUrl = ref<string | undefined>(undefined)
  const signInError = ref<'secure-context-required' | 'failed' | undefined>(undefined)

  async function enter(): Promise<void> {
    status.value = 'signing-in'
    try {
      await client.connect()
      status.value = 'signed-in'
    } catch (error) {
      if (error instanceof HaUnreachableError) unreachableUrl.value = error.haUrl
      else if (error instanceof HaAuthError) await client.signOut()
      else throw error
      status.value = 'signed-out'
    }
  }

  /** Uses the tokens of an earlier visit, if any. */
  async function start(): Promise<void> {
    try {
      if (await client.restoreSession()) await enter()
    } catch (error) {
      if (!(error instanceof HaUnreachableError)) throw error
      unreachableUrl.value = error.haUrl
      status.value = 'signed-out'
    }
  }

  /** Starts the sign-in; with the real client this leaves the page for the Home Assistant login. */
  async function signIn(): Promise<void> {
    unreachableUrl.value = undefined
    signInError.value = undefined
    status.value = 'signing-in'
    try {
      await client.signIn()
    } catch (error) {
      status.value = 'signed-out'
      signInError.value = error instanceof Error && error.message === 'secure_context_required' ? 'secure-context-required' : 'failed'
      return
    }
    await enter()
  }

  async function signOut(): Promise<void> {
    status.value = 'signed-out'
    await client.signOut()
  }

  client.onSessionLost(() => {
    status.value = 'signed-out'
  })

  /** Calls the listener for every change of the status; returns a function that stops it. */
  const watchStatus = (listener: (status: SessionStatus) => void) =>
    watch(status, listener, { flush: 'sync' })

  return { status, unreachableUrl, signInError, haUrl: client.haUrl, start, signIn, signOut, watchStatus }
}

export type HaSession = ReturnType<typeof createSession>
