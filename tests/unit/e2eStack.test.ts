import { describe, expect, it } from 'vitest'

import { OFFICIAL_HA_IMAGE, resolveStack } from '../e2e/support/stack'

const shipped = 'lscr.io/linuxserver/homeassistant:2026.12.0-ls270'

describe('resolveStack', () => {
  it('tests the image of compose.yaml by default', () => {
    const stack = resolveStack({}, shipped)
    expect(stack.variant).toBe('linuxserver')
    expect(stack.haImage).toBe(shipped)
  })

  it('tests the official Home Assistant image on request', () => {
    const stack = resolveStack({ HAEXHUB_E2E_HA: 'official' }, shipped)
    expect(stack.variant).toBe('official')
    expect(stack.haImage).toBe(OFFICIAL_HA_IMAGE)
    expect(OFFICIAL_HA_IMAGE).toMatch(/^ghcr\.io\/home-assistant\/home-assistant:\d{4}\.\d+\.\d+$/)
  })

  it('refuses a variant it does not know instead of testing something else', () => {
    expect(() => resolveStack({ HAEXHUB_E2E_HA: 'stable' }, shipped)).toThrow(/linuxserver.*official/)
  })

  it('uses ports that are not the ones of a stack the person runs', () => {
    const stack = resolveStack({}, shipped)
    expect([stack.haPort, stack.hubPort]).not.toContain(8123)
    expect([stack.haPort, stack.hubPort]).not.toContain(8124)
    expect(stack.haUrl).toBe(`http://localhost:${stack.haPort}`)
    expect(stack.hubUrl).toBe(`http://localhost:${stack.hubPort}`)
  })

  it('takes other ports from the environment and rejects values that are not ports', () => {
    const stack = resolveStack({ HAEXHUB_E2E_HA_PORT: '28123', HAEXHUB_E2E_HUB_PORT: '28124' }, shipped)
    expect([stack.haPort, stack.hubPort]).toEqual([28123, 28124])
    expect(() => resolveStack({ HAEXHUB_E2E_HA_PORT: 'eight' }, shipped)).toThrow(/HAEXHUB_E2E_HA_PORT/)
    expect(() => resolveStack({ HAEXHUB_E2E_HUB_PORT: '70000' }, shipped)).toThrow(/HAEXHUB_E2E_HUB_PORT/)
  })

  it('names its own compose project so that it never touches the stack of the person', () => {
    const stack = resolveStack({}, shipped)
    expect(stack.project).toBe('haexhub-e2e')
    expect(stack.composeArgs).toEqual(['compose', '-p', 'haexhub-e2e', '-f', 'compose.yaml', '-f', 'tests/e2e/compose.e2e.yaml'])
  })

  it('uses the project identity supplied by the Playwright run for all Compose resources', () => {
    const stack = resolveStack({ HAEXHUB_E2E_PROJECT: 'haexhub-e2e-test-run' }, shipped)
    expect(stack.project).toBe('haexhub-e2e-test-run')
    expect(stack.composeArgs).toContain('haexhub-e2e-test-run')
    expect(stack.composeEnv).toMatchObject({
      HAEXHUB_E2E_CONTAINER_PREFIX: 'haexhub-e2e-test-run',
    })
  })

  it('hands the compose files the values they need and nothing of the surrounding environment that decides the stack', () => {
    const stack = resolveStack({ HAEXHUB_PORT: '9999', HAEXHUB_HA_URL: 'http://elsewhere:8123' }, shipped)
    expect(stack.composeEnv).toMatchObject({
      HAEXHUB_PORT: String(stack.hubPort),
      HAEXHUB_HA_URL: stack.haUrl,
      HAEXHUB_E2E_HA_IMAGE: shipped,
      HAEXHUB_E2E_HA_PORT: String(stack.haPort),
    })
  })
})
