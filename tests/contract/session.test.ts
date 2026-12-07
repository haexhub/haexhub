import { describe, expect, it } from 'vitest'

import { createHaApp } from '~/lib/ha/app'

import { FakeHaClient, homeScenario, type FakeOptions } from '../support/fakeHaClient'

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function startApp(options: FakeOptions = {}) {
  const client = new FakeHaClient(homeScenario(), options)
  const app = createHaApp(client)
  await app.start()
  await settle()
  return { client, app }
}

describe('session contract', () => {
  it('exposes no data while signed out (FR-002)', async () => {
    const { client, app } = await startApp()
    expect(app.session.status.value).toBe('signed-out')
    expect(app.home.rooms.value).toEqual([])
    expect(client.stateSubscribers).toBe(0)
    expect(client.fetchCount).toEqual({ entity: 0, area: 0, device: 0 })
  })

  it('goes from signed-out through signing-in to signed-in', async () => {
    const { client, app } = await startApp()
    const seen: string[] = [app.session.status.value]
    const stop = app.session.watchStatus((status) => seen.push(status))
    await app.session.signIn()
    await settle()
    stop()
    expect(seen).toEqual(['signed-out', 'signing-in', 'signed-in'])
    expect(client.signInCalls).toBe(1)
    expect(app.home.rooms.value.length).toBeGreaterThan(0)
  })

  it('returns to signed-out and clears the tokens when the token becomes invalid', async () => {
    const { client, app } = await startApp({ storedTokens: true })
    expect(app.session.status.value).toBe('signed-in')

    client.invalidateToken()
    await settle()

    expect(app.session.status.value).toBe('signed-out')
    expect(client.storedTokens).toBe(false)
    expect(app.home.rooms.value).toEqual([])
    expect(client.stateSubscribers).toBe(0)
  })

  it('returns to signed-out and clears the tokens when stored tokens are rejected at the connect', async () => {
    const { client, app } = await startApp({ storedTokens: true, tokensInvalid: true })
    expect(app.session.status.value).toBe('signed-out')
    expect(client.storedTokens).toBe(false)
    expect(app.session.unreachableUrl.value).toBeUndefined()
  })

  it('is signed in on start from tokens of an earlier visit, without a new sign-in (FR-003)', async () => {
    const { client, app } = await startApp({ storedTokens: true })
    expect(app.session.status.value).toBe('signed-in')
    expect(client.signInCalls).toBe(0)
    expect(app.home.rooms.value.map((room) => room.id)).toEqual(['kitchen', 'living-room', 'no-room'])
  })

  it('stays signed out and names the address when Home Assistant cannot be reached', async () => {
    const { client, app } = await startApp({ storedTokens: true, unreachable: true })
    expect(app.session.status.value).toBe('signed-out')
    expect(app.session.unreachableUrl.value).toBe(client.haUrl)
    expect(app.home.rooms.value).toEqual([])
  })

  it('signs out on request, forgets the tokens and removes the data', async () => {
    const { client, app } = await startApp({ storedTokens: true })
    await app.session.signOut()
    await settle()
    expect(app.session.status.value).toBe('signed-out')
    expect(client.storedTokens).toBe(false)
    expect(app.home.rooms.value).toEqual([])
    expect(client.stateSubscribers).toBe(0)
  })

  it('clears the visible session before waiting for remote token revocation', async () => {
    const { client, app } = await startApp({ storedTokens: true })
    let finishRevocation!: () => void
    client.signOut = async () => {
      await new Promise<void>((resolve) => {
        finishRevocation = resolve
      })
      await FakeHaClient.prototype.signOut.call(client)
    }

    const signingOut = app.session.signOut()
    expect(app.session.status.value).toBe('signed-out')
    expect(app.home.rooms.value).toEqual([])
    finishRevocation()
    await signingOut
  })
})
