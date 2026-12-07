/** Runtime configuration from `/config.json` (specs/001-ha-room-dashboard/contracts/runtime-config.md). */

export interface AppConfig {
  /** The Home Assistant address the browser uses; an absolute http(s) origin without a trailing slash. */
  haUrl: string
}

export interface PageLocation {
  protocol: string
  hostname: string
}

/** The page's protocol and hostname with port 8123. */
export function defaultHaUrl(location: PageLocation): string {
  return `${location.protocol}//${location.hostname}:8123`
}

/** An absolute http(s) URL without a path, query or fragment, as its origin; otherwise `undefined`. */
function parseHaUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value === '') return undefined
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  if (url.hostname === '') return undefined
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') return undefined
  return url.origin
}

/**
 * Reads the text of `config.json`. A text that is missing, not valid JSON or without a valid
 * `haUrl` counts as absent and the default applies; this never throws.
 */
export function resolveConfig(text: string | undefined, location: PageLocation): AppConfig {
  let haUrl: string | undefined
  if (text !== undefined) {
    try {
      const data: unknown = JSON.parse(text)
      if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
        haUrl = parseHaUrl((data as Record<string, unknown>).haUrl)
      }
    } catch {
      haUrl = undefined
    }
  }
  return { haUrl: haUrl ?? defaultHaUrl(location) }
}

/** Loads `/config.json`; a failing request is the same as an absent file. */
export async function loadConfig(
  fetcher: (url: string) => Promise<Response>,
  location: PageLocation,
): Promise<AppConfig> {
  let text: string | undefined
  try {
    const response = await fetcher('/config.json')
    if (response.ok) text = await response.text()
  } catch {
    text = undefined
  }
  return resolveConfig(text, location)
}
