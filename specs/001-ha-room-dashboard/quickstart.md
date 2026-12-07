# Quickstart: validating the room dashboard

**Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Runnable checks that prove the feature end to end. Contracts and the data model are referenced, not repeated: [contracts/](contracts/), [data-model.md](data-model.md).

## Prerequisites

- Docker with the compose plugin.
- A machine where ports 8123 and 8124 are free.
- Node 22 and `pnpm` (from the Nix dev shell of the repository) for the tests.

## S1. Start the delivery (story 3, SC-005)

```sh
docker compose up -d
```

Expected: both services run; `http://localhost:8123` shows HA's onboarding on a fresh machine; `http://localhost:8124` shows the haexhub sign-in screen. Create the HA account in the onboarding first.

## S2. Sign in and see rooms (story 1, SC-001)

1. Create two areas and put a light, a switch and a sensor into each; leave one sensor without an area. Mark one entity hidden and give one entity the Diagnostic entity category.
2. Open `http://localhost:8124` and use the sign-in button. HA's login page appears; after the login you are back in the dashboard.

Expected: two room cards with their entities, a "No room" card with the sensor, the hidden and diagnostic entities absent. Turning on "Show all entities" shows them; turning it off hides them again (FR-021, FR-022).

## S3. Live updates and control (stories 1 and 2, SC-002, SC-003)

1. In HA's own interface, switch the light on. Expected: haexhub shows it within 2 seconds, without a reload.
2. In haexhub, operate the switch. Expected: HA shows the new state, and haexhub shows the state HA confirms.
3. Rename an area in HA. Expected: the room card renames without a reload (FR-007).

## S4. Failure and recovery (edge cases, FR-012, FR-013, SC-007)

1. `docker compose stop homeassistant`. Expected: within seconds a warning alert at the top, states dimmed, controls disabled.
2. `docker compose start homeassistant`. Expected: alert gone and states current within 10 seconds of HA answering, with no user action.
3. In HA, revoke the haexhub refresh token (profile page). Expected: haexhub returns to the sign-in screen and shows no states.

## S5. Persistence and update (SC-006)

```sh
docker compose down && docker compose up -d
docker compose up -d --build --no-deps haexhub
```

Expected: the HA account, areas and devices are all still there after both.

## Assumption checks (fill in before the first pull request)

These are the points the HA documentation does not settle (research R1, R3, R4, R6). Record the result next to each; a failure changes the plan, not just the code.

| ID | Check | How | Result |
| -- | ----- | --- | ------ |
| Q1 | The client works on a fresh HA | S1 and S2 | **Passed** (2026-12-07, HA `2026.12.0-ls270`, Chromium 159). On a fresh HA: onboarding, sign-in through the HA login page with PKCE (`code_challenge_method=S256`), return to haexhub, tokens stored, rooms and entities shown. No console error and no content-security-policy violation in the browser. |
| Q2 | From the haexhub origin, `/auth/token` and `/api/websocket` of HA are accepted (CORS and `Origin`) | S2 with the browser's network tab | **Passed.** `GET /.well-known/oauth-authorization-server` and `POST /auth/token` from the origin `http://localhost:8124` answer 200 with `access-control-allow-origin: http://localhost:8124`; the WebSocket at `/api/websocket` accepts the token from that origin. The reverse-proxy fallback of R6 is not needed. |
| Q3 | As a non-administrator HA user, `config/area_registry/list`, `config/device_registry/list`, `config/entity_registry/list_for_display` and `subscribe_events` for the three `*_registry_updated` events succeed, and the field names match [data-model.md](data-model.md), including that the entity category (Diagnostic) is carried by the entity's registry entry | Sign in with a user without administrator rights; compare the messages | **Passed with one correction.** With a user in the group `system-users` (`auth/current_user` says `is_admin: false`) all three list commands, the three `subscribe_events` and `subscribe_entities` succeed. The shapes match: areas `{area_id, name, ...}`, devices `{id, area_id, ...}`, `list_for_display` `{entity_categories: {"0": "config", "1": "diagnostic"}, entities: [{ei, di?, ai?, ec?, hb?, en?}]}`; the category and the hidden flag are in the entity's own entry; disabled entities are not listed. **Correction:** `en` is only the part of the name after the device name ("Next dawn", not "Sun Next dawn"), so the entity name is now `friendly_name` first (data-model, `normalize.ts`). A demo entity has no own area: the area is set on its device, which the rule "own area, else device area" already covers. Not yet exercised: `*_registry_updated` events arriving as a user (only the subscription was). |

## Automated tests

```sh
pnpm install
pnpm test            # Vitest: normalisation, operable rules, config, component tests
pnpm test:contract   # replayed HA message sequences against the HaClient fake
pnpm test:e2e        # Playwright against a stack of its own: compose.yaml plus tests/e2e/compose.e2e.yaml
pnpm test:e2e:all    # the same against the LinuxServer.io and the official Home Assistant image
pnpm check:design    # the design check of haex-ui
```

Each end-to-end run gets its own Compose project and container names, so runs cannot remove each other's stack or
volume. They use ports 18123 and 18124 by default; set `HAEXHUB_E2E_HA_PORT` and `HAEXHUB_E2E_HUB_PORT` to different
ports to run them at the same time. The stack and volume are removed when the run ends; the generated project name is
printed at startup. Setup onboards `admin` and `viewer` with a password made for the run, adds the demo integration,
two rooms and 200 helpers, and restarts Home Assistant. One test also stops and restarts it, and another runs
`docker compose down` and `up`. The run is repeated with `pnpm test:e2e:official` against the official Home Assistant
image.

## Results of the end-to-end run

Run on 2026-12-07 against `docker compose` with Home Assistant `2026.12.0-ls270`, Chromium 159, desktop (1280 px) and narrow (360 px) viewports: `pnpm test:e2e`, 4 delivery tests and the dashboard tests, all passed.

| Scenario | Result |
| -------- | ------ |
| S1, SC-005 | `docker compose up -d` with the images present: the haexhub sign-in page answers after 0.6 s, Home Assistant after 9.7 s (a fresh volume takes longer for its own first start). The download of the images is not counted. Far inside the 5 minutes. |
| S2, SC-001 | Rooms, "No room", hidden (`Bed Light`) and diagnostic (`Sun Next dawn`) entities as expected; "Show all entities" shows them and is off again after a reload. With 200 additional helpers all tiles are shown within 3 seconds of a reload with a signed-in session. |
| S3, SC-002, SC-003 | A light switched in Home Assistant changes in haexhub within 2 seconds. A light operated in haexhub changes in Home Assistant, and haexhub shows the state Home Assistant confirms. Not covered by an end-to-end test: renaming an area (covered by the contract test `load-and-live`). |
| S4, SC-007 | Stopping Home Assistant shows the warning alert and dims the tiles; after it answers again the alert is gone within 10 seconds. Not covered by an end-to-end test: revoking the refresh token (covered by the contract test `session`). |
| S5, SC-006 | After `docker compose down` / `up`, and after replacing only the haexhub container with `docker compose up -d --build --no-deps haexhub`, the Home Assistant areas are unchanged. |
| SC-008 | No sideways scroll at 360 px. |
