/**
 * The stack the end-to-end tests run against: the shipped `compose.yaml` plus `tests/e2e/compose.e2e.yaml`, under
 * its own compose project, on its own ports and with a volume that is thrown away. It never touches a stack the
 * person runs. Which Home Assistant image it runs is chosen with `HAEXHUB_E2E_HA`.
 */
import { execFileSync } from 'node:child_process'

type Env = Record<string, string | undefined>

/** The official image, pinned to the release of the image in `compose.yaml`; raise both on purpose. */
export const OFFICIAL_HA_IMAGE = 'ghcr.io/home-assistant/home-assistant:2026.12.0'

const VARIANTS = ['linuxserver', 'official'] as const
export type HaVariant = (typeof VARIANTS)[number]

export const E2E_PROJECT = 'haexhub-e2e'

function port(env: Env, name: string, fallback: number): number {
  const raw = env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`${name} must be a port from 1 to 65535, not "${raw}".`)
  return value
}

/** Ports away from 8123 and 8124, so that a stack the person runs can stay up. */
export function e2ePorts(env: Env = process.env): { haPort: number; hubPort: number } {
  return { haPort: port(env, 'HAEXHUB_E2E_HA_PORT', 18123), hubPort: port(env, 'HAEXHUB_E2E_HUB_PORT', 18124) }
}

export interface Stack {
  variant: HaVariant
  haImage: string
  haPort: number
  hubPort: number
  haUrl: string
  hubUrl: string
  project: string
  /** Arguments of `docker`, up to the compose command. */
  composeArgs: string[]
  /** The variables the compose files read; the rest of the environment is passed on unchanged. */
  composeEnv: Record<string, string>
}

export function resolveStack(env: Env, shippedHaImage: string): Stack {
  const requested = env.HAEXHUB_E2E_HA ?? 'linuxserver'
  if (!(VARIANTS as readonly string[]).includes(requested)) {
    throw new Error(`HAEXHUB_E2E_HA must be one of ${VARIANTS.join(', ')}, not "${requested}".`)
  }
  const variant = requested as HaVariant
  const haImage = variant === 'official' ? OFFICIAL_HA_IMAGE : shippedHaImage
  const { haPort, hubPort } = e2ePorts(env)
  const project = env.HAEXHUB_E2E_PROJECT ?? E2E_PROJECT
  const haUrl = `http://localhost:${haPort}`
  return {
    variant,
    haImage,
    haPort,
    hubPort,
    haUrl,
    hubUrl: `http://localhost:${hubPort}`,
    project,
    composeArgs: ['compose', '-p', project, '-f', 'compose.yaml', '-f', 'tests/e2e/compose.e2e.yaml'],
    composeEnv: {
      HAEXHUB_PORT: String(hubPort),
      HAEXHUB_HA_URL: haUrl,
      HAEXHUB_E2E_HA_IMAGE: haImage,
      HAEXHUB_E2E_HA_PORT: String(haPort),
      HAEXHUB_E2E_CONTAINER_PREFIX: project,
    },
  }
}

/** The Home Assistant image that `compose.yaml` ships, as compose reads it. */
function shippedHaImage(): string {
  const config = JSON.parse(
    execFileSync('docker', ['compose', '-f', 'compose.yaml', 'config', '--format', 'json'], { encoding: 'utf8' }),
  ) as { services: { homeassistant: { image: string } } }
  return config.services.homeassistant.image
}

let cached: Stack | undefined

export function currentStack(): Stack {
  cached ??= resolveStack(process.env, shippedHaImage())
  return cached
}

export function compose(args: string[], options: { stdio?: 'inherit' | 'pipe' } = {}): string {
  const stack = currentStack()
  return execFileSync('docker', [...stack.composeArgs, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...stack.composeEnv },
    stdio: options.stdio ?? ['ignore', 'pipe', 'inherit'],
  })
}

/** Builds and starts a fresh stack and returns the function that removes it. */
export function startStack(): () => void {
  const clear = () => compose(['down', '--volumes', '--remove-orphans'])
  try {
    compose(['up', '-d', '--build'])
  } catch (error) {
    try {
      clear()
    } catch {
      // Preserve the startup error; Compose can fail again while removing partial resources.
    }
    throw error
  }

  return clear
}
