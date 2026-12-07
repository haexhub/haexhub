import { describe, expect, it } from 'vitest'

import { defaultHaUrl, loadConfig, resolveConfig } from '~/lib/ha/config'

const page = { protocol: 'http:', hostname: 'hub.local' }

describe('defaultHaUrl', () => {
  it("uses the page's protocol and hostname with port 8123", () => {
    expect(defaultHaUrl(page)).toBe('http://hub.local:8123')
    expect(defaultHaUrl({ protocol: 'https:', hostname: 'hub.example' })).toBe('https://hub.example:8123')
  })
})

describe('resolveConfig', () => {
  it('uses the default when the file is missing', () => {
    expect(resolveConfig(undefined, page)).toEqual({ haUrl: 'http://hub.local:8123' })
  })

  it('uses the default when the file is not valid JSON', () => {
    expect(resolveConfig('{ not json', page)).toEqual({ haUrl: 'http://hub.local:8123' })
  })

  it('uses the default when the JSON is not an object', () => {
    expect(resolveConfig('[]', page).haUrl).toBe('http://hub.local:8123')
    expect(resolveConfig('"http://ha:8123"', page).haUrl).toBe('http://hub.local:8123')
    expect(resolveConfig('null', page).haUrl).toBe('http://hub.local:8123')
  })

  it('uses the default when haUrl is absent or empty', () => {
    expect(resolveConfig('{}', page).haUrl).toBe('http://hub.local:8123')
    expect(resolveConfig('{ "haUrl": "" }', page).haUrl).toBe('http://hub.local:8123')
  })

  it('uses the default when haUrl is not an absolute http(s) URL without a path', () => {
    for (const bad of ['homeassistant.local', 'ftp://ha:8123', 'http://', 'javascript:alert(1)', 'http://ha:8123/lovelace', 'http://ha:8123?x=1', 5, null, {}]) {
      expect(resolveConfig(JSON.stringify({ haUrl: bad }), page).haUrl).toBe('http://hub.local:8123')
    }
  })

  it('uses a valid haUrl', () => {
    expect(resolveConfig('{ "haUrl": "http://homeassistant.local:8123" }', page).haUrl).toBe('http://homeassistant.local:8123')
    expect(resolveConfig('{ "haUrl": "https://ha.example" }', page).haUrl).toBe('https://ha.example')
  })

  it('removes a trailing slash', () => {
    expect(resolveConfig('{ "haUrl": "http://ha:8123/" }', page).haUrl).toBe('http://ha:8123')
  })
})

describe('loadConfig', () => {
  const answer = (init: ResponseInit, body: string) => async () => new Response(body, init)

  it('reads /config.json', async () => {
    const requested: string[] = []
    const fetcher = async (url: string) => {
      requested.push(url)
      return new Response('{ "haUrl": "http://ha:8123" }')
    }
    expect(await loadConfig(fetcher, page)).toEqual({ haUrl: 'http://ha:8123' })
    expect(requested).toEqual(['/config.json'])
  })

  it('does not throw when the file is missing, the request fails or the body is broken', async () => {
    const fallback = { haUrl: 'http://hub.local:8123' }
    expect(await loadConfig(answer({ status: 404 }, 'Not found'), page)).toEqual(fallback)
    expect(
      await loadConfig(async () => {
        throw new TypeError('network down')
      }, page),
    ).toEqual(fallback)
    expect(await loadConfig(answer({ status: 200 }, '<html>'), page)).toEqual(fallback)
  })
})
