import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const entrypoint = join(process.cwd(), 'docker/entrypoint.sh')
const DEFAULT_CONNECT = "'self' http://*:8123 https://*:8123 ws://*:8123 wss://*:8123"

let dir: string
let stub: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'haexhub-entrypoint-'))
  // Stands in for the nginx image's own entrypoint and reports what it was started with.
  stub = join(dir, 'next.sh')
  writeFileSync(stub, '#!/bin/sh\nprintf "%s\\n" "$HAEXHUB_CSP_CONNECT"\nprintf "%s\\n" "$HAEXHUB_CSP_SCRIPT"\nprintf "%s\\n" "$@"\n')
  chmodSync(stub, 0o755)
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

function run(haUrl: string | undefined, scriptHashes?: string) {
  const hashesFile = join(dir, 'script-hashes.txt')
  if (scriptHashes !== undefined) writeFileSync(hashesFile, scriptHashes)
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '',
    HAEXHUB_WEB_ROOT: dir,
    HAEXHUB_NEXT_ENTRYPOINT: stub,
    HAEXHUB_SCRIPT_HASHES_FILE: hashesFile,
  }
  if (haUrl !== undefined) env.HAEXHUB_HA_URL = haUrl
  const result = spawnSync('sh', [entrypoint, 'nginx', '-g', 'daemon off;'], { env, encoding: 'utf8' })
  const [connect, script, ...args] = result.stdout.split('\n')
  return {
    status: result.status,
    connect,
    script,
    args: args.filter(Boolean),
    config: JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')) as { haUrl: string },
  }
}

describe('docker/entrypoint.sh', () => {
  it('writes the address from HAEXHUB_HA_URL into config.json', () => {
    expect(run('http://homeassistant.local:8123').config).toEqual({ haUrl: 'http://homeassistant.local:8123' })
  })

  it('writes an empty address when HAEXHUB_HA_URL is unset or empty', () => {
    expect(run(undefined).config).toEqual({ haUrl: '' })
    expect(run('').config).toEqual({ haUrl: '' })
  })

  it('removes a trailing slash', () => {
    expect(run('https://ha.example/').config).toEqual({ haUrl: 'https://ha.example' })
  })

  it('accepts a case-insensitive scheme and normalizes it for the WebSocket origin', () => {
    expect(run('HTTPS://ha.example:8123').config).toEqual({ haUrl: 'https://ha.example:8123' })
    expect(run('HTTPS://ha.example:8123').connect).toBe("'self' https://ha.example:8123 wss://ha.example:8123")
  })

  it('rejects invalid ports and IP literals that cannot be represented in a CSP host source', () => {
    for (const bad of ['http://ha.example:65536', 'http://[fd00::1]:8123', 'http://[::1]', 'http://192.168.1.10:8123']) {
      const result = run(bad)
      expect(result.config, bad).toEqual({ haUrl: '' })
      expect(result.connect, bad).toBe(DEFAULT_CONNECT)
    }
    const localhost = run('http://127.0.0.1:8123')
    expect(localhost.config).toEqual({ haUrl: 'http://127.0.0.1:8123' })
    expect(localhost.connect).toBe("'self' http://127.0.0.1:8123 ws://127.0.0.1:8123")
  })

  it('allows that origin and its ws twin in connect-src when the address is set', () => {
    expect(run('http://ha.local:8123').connect).toBe("'self' http://ha.local:8123 ws://ha.local:8123")
    expect(run('https://ha.example').connect).toBe("'self' https://ha.example wss://ha.example")
  })

  it('allows any host on port 8123 when the address is unset or empty', () => {
    expect(run(undefined).connect).toBe(DEFAULT_CONNECT)
    expect(run('').connect).toBe(DEFAULT_CONNECT)
  })

  it('keeps config.json valid and the policy closed for a value with a quote, backslash or directive', () => {
    for (const bad of ['http://ha"x:8123', 'http://ha\\x:8123', "http://ha;script-src *", 'http://ha:8123 http://evil', 'javascript:alert(1)', 'ha.local', 'http://ha:8123/path']) {
      const result = run(bad)
      expect(result.config, bad).toEqual({ haUrl: '' })
      expect(result.connect, bad).toBe(DEFAULT_CONNECT)
    }
  })

  it("allows the page's own files and the hashes the build recorded for its inline scripts", () => {
    expect(run(undefined, "'sha256-aaa=' 'sha256-bbb='\n").script).toBe("'self' 'sha256-aaa=' 'sha256-bbb='")
  })

  it("allows only the page's own files when the build recorded no hashes", () => {
    expect(run(undefined).script).toBe("'self'")
    expect(run(undefined, '\n').script).toBe("'self'")
  })

  it('never lets a hashes file widen the policy beyond sha256 tokens', () => {
    expect(run(undefined, "'sha256-aaa=' *; img-src *\n").script).toBe("'self' 'sha256-aaa='")
  })

  it('hands over to the next entrypoint with its arguments', () => {
    const result = run('http://ha:8123')
    expect(result.status).toBe(0)
    expect(result.args).toEqual(['nginx', '-g', 'daemon off;'])
  })
})
