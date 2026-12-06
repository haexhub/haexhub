# Research: Room Dashboard for Home Assistant

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-06

Sources are the Home Assistant developer documentation (authentication API and WebSocket API, fetched 2026-12-06) and the README and licence of `home-assistant-js-websocket`. Where the documentation does not say something, it is marked **verify** and has a check in [quickstart.md](quickstart.md). Nothing marked **verify** is assumed to be true.

## R1. How does the user sign in?

- **Decision**: OAuth 2 authorization code flow with PKCE (S256) against Home Assistant's own login page. haexhub has no password form.
- **Rationale**: FR-001 requires the HA account and forbids a user management of our own. The flow needs `client_id` (the URL of haexhub) and a `redirect_uri` with the same host and port as the `client_id`; haexhub satisfies that by sending users back to its own origin (HA docs, auth API). PKCE is supported with `S256` only. The access token lasts `expires_in` seconds (the example shows 1800), the refresh token expires after 90 days without use, and a failed refresh means the client clears its tokens and starts the flow again (FR-003, edge case "session expires"). HA's login page also handles the HA-side login errors, so haexhub needs no form.
- **Alternatives considered**: (a) Long-lived access token pasted by the user: works, but it is a secret that the user has to create and copy, lasts 10 years and breaks FR-001's "sign in with the account". (b) Own login form posting to HA's login-flow API: more code, and we would handle passwords and multi-factor steps ourselves. Both rejected.
- **Consequence**: The sign-in screen is one button that starts the flow. `DESIGN.md` "Wrong input" is adjusted accordingly.
- **Verify**: that `/auth/token` accepts the cross-origin request from the browser (the documentation does not say; the library is built for exactly this use). Quickstart check Q2.

## R2. Which library talks to Home Assistant?

- **Decision**: Use `home-assistant-js-websocket` (Apache-2.0, no dependencies, maintained for Home Assistant). It provides `getAuth` (the flow of R1, token storage through `saveTokens` / `loadTokens`), `createConnection` (automatic reconnect with resubscribe, events `ready`, `disconnected`, `reconnect-error`), `subscribeEntities` (all readable states, then changes), `callService`, and `getCollection` for our own registry collections.
- **Rationale**: This is the code the "Reuse" step found missing in the haex repositories. Writing our own WebSocket client, reconnect and PKCE flow would duplicate a maintained library (FR-013 comes for free). The library works in a browser single-page app.
- **Alternatives considered**: A hand-written client (rejected: duplicates the library, more to test); the Python adapter in the `hermes` repository (rejected: other language, server side, built for messaging, not a UI).
- **Pinning**: the dependency is pinned by the lock file and by exact version in `package.json`.

## R3. How do we get rooms, devices and entities?

- **Decision**: Three registry lists plus the state subscription.
  - States: `subscribe_entities` through the library (HA docs: sends all states the user can read, then compact `a` added / `c` changed / `r` removed events).
  - Entities of the registry: `config/entity_registry/list_for_display`. The documentation describes a compact list with area (`ai`), device (`di`), entity category (`ec`) and hidden (`hb`); disabled entities are excluded. It is the only registry command the documentation describes in detail.
  - Areas: `config/area_registry/list`. Devices: `config/device_registry/list` (the device gives an entity its area when the entity has none).
- **Rationale**: An entity's room is its own area, otherwise the area of its device (spec "Terms: Room"). `list_for_display` carries the hidden flag and the entity category that FR-021 needs.
- **Consequence for the spec**: Disabled entities are not in `list_for_display` and have no state, so they can never be shown, with or without "Show all entities". The spec text is adjusted to say so (spec Terms, FR-021, FR-022). Hidden entities and entities of the Diagnostic or Configuration category are what the switch reveals.
- **Alternatives considered**: `config/entity_registry/list` (full entries with `disabled_by`): rejected because it needs administrator rights and the dashboard must work for every HA user.
- **Verify**: that `config/area_registry/list` and `config/device_registry/list` work for a non-administrator, and the exact field names of all three (they are not documented on the page). Quickstart check Q3.

## R4. How does the dashboard learn about changes to rooms (FR-007)?

- **Decision**: Subscribe to the events `area_registry_updated`, `device_registry_updated` and `entity_registry_updated` and refetch the matching list when one arrives. After every reconnect, refetch all three lists.
- **Rationale**: This is the way the HA frontend follows registry changes. The documentation says most event types require administrator rights, so the three registry events must be allowed for everyone.
- **Fallback if Q3 shows they are not**: refetch the three lists on reconnect and every 60 seconds; the spec's SC-002 (2 s) applies to state changes, which do not need the events.
- **Verify**: Quickstart check Q3.

## R5. How are entities controlled (FR-008, FR-009)?

- **Decision**: `call_service` with `target.entity_id`. v1 operable domains: `light` and `switch`, service `toggle`. An entity is operable when its domain is in that list and its state is not `unavailable` or `unknown`.
- **Rationale**: Home Assistant has no generic "controllable" flag; the domain decides. The state shown after the call is the one `subscribe_entities` delivers, never the optimistic one (FR-010). A rejected call yields an error from HA that is shown as a toast.
- **Alternatives considered**: `light.turn_on` / `light.turn_off` by current state: rejected, `toggle` avoids a race between our idea of the state and HA's.

## R6. Does the browser reach HA from a different port without changing HA?

- **Decision**: haexhub is served at its own port; the browser talks to HA directly at `<hostname>:8123` over WebSocket. The REST API (`/api/...`) is not used (WebSocket covers everything in R3 to R5), so no CORS entry in HA's configuration is needed.
- **Rationale**: FR-014 and FR-015: HA stays unchanged and haexhub has its own address. A WebSocket handshake is not restricted by CORS, and the token endpoint of R1 is what the library calls cross-origin. The documentation says nothing about an `Origin` check for the WebSocket.
- **Verify**: Quickstart check Q2 covers both the token endpoint and the WebSocket from the haexhub origin. If either is refused, the fallback is a reverse proxy in the haexhub container that forwards `/auth` and `/api/websocket` to HA, so the browser sees one origin. That fallback is not part of this plan unless Q2 fails.
- **HA address**: default is the page's protocol and hostname with port 8123, overridden by `config.json` (see [contracts/runtime-config.md](contracts/runtime-config.md)).

## R7. How is haexhub built and served?

- **Decision**: Nuxt 4 as a single-page app (`ssr: false`), `nuxt generate`, the static output served by an unprivileged `nginx` image (port 8080 inside the container). A small entrypoint writes `config.json` from environment variables at container start.
- **Rationale**: haexhub has no server of its own (spec: no backend as a replacement), so static files are enough. A static image is smaller and has less to maintain than the Node server image of the haex-space Dockerfile, which is only used as a template for the multi-stage build with `corepack` and `pnpm`.
- **Alternatives considered**: Node server (`.output/server/index.mjs`) as in haex-space: rejected, there is no server logic and no secret. Embedding the files into the HA container: rejected, it changes HA (FR-014).

## R8. How is the delivery composed?

- **Decision**: One `compose.yaml` with two services. `homeassistant` follows the service of the Ansible role (`lscr.io/linuxserver/homeassistant`, host network, a named volume for `/config`, `restart: unless-stopped`, time zone from an environment variable); the image tag is pinned. `haexhub` publishes one port (default 8124) and mounts nothing. The HA config volume is the only persistent data (FR-016, SC-006). Updating haexhub means rebuilding or pulling the `haexhub` image only.
- **Consequence for story 3**: On a fresh machine HA shows its own onboarding at port 8123 first; the user creates the account there, and only then can they sign in to haexhub. The spec's story 3 scenario 1 ("reachable after a short time") holds; the first sign-in needs the HA account, which does not exist before onboarding. The quickstart says so.
- **Alternatives considered**: Bridge network with mapped HA port: rejected for the default, because device discovery in HA works best on the host network (as in the existing role).

## R9. Where do tokens live in the browser?

- **Decision**: `localStorage` through the library's `saveTokens` / `loadTokens`, scoped to the HA URL with `limitHassInstance`.
- **Rationale**: FR-003 needs the session to survive a page reload. The risk is that script injected into haexhub could read the tokens; haexhub has no user-generated content and a strict content-security policy in the nginx config reduces the risk. Access is limited to the home network (spec Assumptions).
- **Alternatives considered**: `sessionStorage` (rejected: signs the user out when the tab closes, which contradicts FR-003).

## R10. Test strategy

- **Decision**: Vitest for the pure normalisation code (rooms from registries and states, operable rules, hidden rules) and for component tests; Playwright for the end-to-end journeys against the compose stack with a throwaway HA config. The HA client is wrapped behind one small interface so tests use a fake instead of the network.
- **Rationale**: Constitution (JavaScript/TypeScript testing): test behaviour, keep tests deterministic, no real network in unit tests, tests in their own files.
