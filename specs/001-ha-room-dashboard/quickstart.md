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
docker compose pull haexhub && docker compose up -d haexhub
```

Expected: the HA account, areas and devices are all still there after both.

## Assumption checks (fill in before the first pull request)

These are the points the HA documentation does not settle (research R1, R3, R4, R6). Record the result next to each; a failure changes the plan, not just the code.

| ID | Check | How | Result |
| -- | ----- | --- | ------ |
| Q1 | The client works on a fresh HA | S1 and S2 | open |
| Q2 | From the haexhub origin, `/auth/token` and `/api/websocket` of HA are accepted (CORS and `Origin`) | S2 with the browser's network tab | open |
| Q3 | As a non-administrator HA user, `config/area_registry/list`, `config/device_registry/list`, `config/entity_registry/list_for_display` and `subscribe_events` for the three `*_registry_updated` events succeed, and the field names match [data-model.md](data-model.md), including that the entity category (Diagnostic) is carried by the entity's registry entry | Sign in with a user without administrator rights; compare the messages | open |

## Automated tests

```sh
pnpm test            # Vitest: normalisation, operable rules, config, component tests
pnpm test:contract   # replayed HA message sequences against the HaClient fake
pnpm test:e2e        # Playwright against the compose stack
pnpm check:design    # the design check of haex-ui
```
