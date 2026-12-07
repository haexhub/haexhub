import type { EntityStatus } from './types'

/** The domains the dashboard can switch (research R5). */
const OPERABLE_DOMAINS: ReadonlySet<string> = new Set(['light', 'switch'])

/**
 * An entity is operable when its domain is `light` or `switch` and it is `available`.
 * While the connection is lost the view disables every control; that is not decided here.
 */
export function isOperable(domain: string, status: EntityStatus): boolean {
  return OPERABLE_DOMAINS.has(domain) && status === 'available'
}
