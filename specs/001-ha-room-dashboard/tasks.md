---
description: "Task list for the room dashboard for Home Assistant"
---

# Tasks: Room Dashboard for Home Assistant

**Input**: Design documents from `/specs/001-ha-room-dashboard/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Included. The plan sets a test strategy (Vitest, contract tests against a fake `HaClient`, Playwright) and the constitution requires tests with behaviour changes. Tests come before the code they check, and each must fail first.

**Organization**: Grouped by user story. The haex-ui components are in the repository `haex-space/haextension` and land first (plan: "Reuse", "UI Building Blocks"). Paths of haex-ui files are written `haextension:packages/haex-ui/...`; all other paths are in this repository.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3 (maps to the user stories of the spec)
- Every task names its file path

## Working rules for every task

- Work in the worktree, on branch `001-ha-room-dashboard` (haex-ui work: a worktree of `haex-space/haextension` on its own topic branch).
- Conventional Commits; no squash merge; no agent trailer or self-reference in commits or files.
- No local paths and no secrets in committed files; cross-repo references use repository, full commit SHA and path.
- A source file stays below 500 lines; test code lives in test files only.

---

## Phase 1: Setup (shared infrastructure)

**Purpose**: An empty but runnable project with the toolchain and a Home Assistant to develop against.

- [X] T001 Create `package.json` at the repository root: pnpm with the `packageManager` field pinned, scripts `dev`, `build`, `generate`, `test` (`vitest run`), `test:contract`, `test:e2e`, and `check:design`; dependencies `nuxt` (4.x), `vue`, `@nuxtjs/i18n`, `home-assistant-js-websocket` at an exact version (Apache-2.0, research R2), every peer dependency listed in `packages/haex-ui/package.json` of `haex-space/haextension` at commit `93f224e306332a6c9da42c98334a8e46f9e7a991`, and `@haex-space/ui` itself as a dev dependency pinned to that commit (`github:haex-space/haextension#<sha>&path:/packages/haex-ui`), which is the one place the reference lives; dev dependencies `vitest`, `@vue/test-utils`, `@playwright/test`, `typescript`.
- [X] T002 Create `nuxt.config.ts`: `ssr: false`; `extends: ['@haex-space/ui']`, the layer installed as the dev dependency of T001 (one pinned reference in `package.json` instead of a second one in `nuxt.config.ts`; the theme import and the design check need the installed package anyway); the i18n module with locales `en` and `de`, browser detection, files in `app/i18n/`; `typescript.strict: true`.
- [X] T003 [P] Create `tsconfig.json` (strict, as Nuxt 4 generates it) and make sure `.nuxt/` and test output directories are ignored in `.gitignore`.
- [X] T004 [P] Create `vitest.config.ts` with three projects, `tests/unit` and `tests/component` (jsdom) and `tests/contract`, and the directories `tests/unit/`, `tests/component/`, `tests/contract/`, `tests/support/`, `tests/e2e/` with a `.gitkeep` where empty.
- [X] T005 [P] Create `playwright.config.ts` for `tests/e2e/` (base URL from `HAEXHUB_URL`, default `http://localhost:8124`, Chromium, one project with a 1280 px and one with a 360 px wide viewport).
- [X] T006 [P] Create `public/config.json` with `{ "haUrl": "" }` (contract: runtime-config).
- [X] T007 [P] Create `app/i18n/locales/en.json` and `app/i18n/locales/de.json` with the keys used by the dashboard (sign-in button, "Show all entities", "No room", empty text, connection-lost text, action-error text, "Open Home Assistant"), English and German texts.
- [X] T008 Create `compose.yaml` with only the `homeassistant` service, derived from `roles/homeassistant/files/docker-compose.yml` in `haexhub/ansible` at commit `b1fa9869075a8e2e938fe6bd0a5aabf6b9e2f41d`: image `lscr.io/linuxserver/homeassistant` pinned to a tag that exists (check it in the registry before pinning), `network_mode: host`, a named volume at `/config`, `restart: unless-stopped`, `TZ` from the environment with default `UTC`. The `haexhub` service is added in T050.
- [X] T009 Make `check:design` work: read `scripts/check-design.js` and the README of `packages/haex-ui` in `haex-space/haextension` at the pinned commit, then wire `pnpm check:design` to it for this repository (add a `design-check.config.json` at the root if the check needs one). If the check cannot run outside the haex-ui package, say so in `DESIGN.md` section 9 and name the closest check instead; do not skip silently.

**Checkpoint**: `pnpm install`, `pnpm test` (no tests yet, exits cleanly) and `docker compose up -d homeassistant` work.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: The haex-ui building blocks and the shared pure code that every story needs. No user story starts before this phase is done. The plan requires every "New" building block to exist in the shared components, with its `DESIGN.md` line, before the pages that use it.

### haex-ui, repository `haex-space/haextension` (one pull request, lands first)

- [X] T010 [P] Write the component test for `ShadcnCollapsible` in `haextension:packages/haex-ui/tests/collapsible.test.ts`: `v-model:open` toggles the content; the trigger carries `aria-expanded`; Enter and Space operate it (contract: ui-components).
- [X] T011 [P] Write the component test for `ShadcnAlert` in `haextension:packages/haex-ui/tests/alert.test.ts`: `role="status"` for `default`, `role="alert"` for `warning`; the `warning` variant uses the `warning` token and no colour literal (contract: ui-components).
- [X] T012 [P] Implement `ShadcnCollapsible` (Collapsible, CollapsibleTrigger, CollapsibleContent on reka-ui) in `haextension:packages/haex-ui/components/shadcn/collapsible/`, and add its line to the "Components" section of `haextension:packages/haex-ui/DESIGN.md`: "collapsible region".
- [X] T013 [P] Implement `ShadcnAlert` with props `variant` (`default` or `warning`), `title` and the default slot, in `haextension:packages/haex-ui/components/shadcn/alert/index.vue`, and add its line to `haextension:packages/haex-ui/DESIGN.md`: "non-modal notice; `warning` for Home Assistant connection, registry refresh, or secure sign-in problems".
- [X] T014 [P] Write the component test for `UiEntityTile` in `haextension:packages/haex-ui/tests/entity-tile.test.ts`: props `name`, `state`, `status` (`available` | `unavailable` | `unknown`), `operable`, `on`, `stale`; event `toggle` never emitted when `operable` is false; no control for a read-only entity, which shows the state in `ShadcnBadge`; `unavailable` and `unknown` are muted; `on` shows `primary`; `stale` dims the tile.
- [X] T015 Implement `UiEntityTile` in `haextension:packages/haex-ui/components/ui/entity-tile/index.vue` (uses `ShadcnSwitch` and `ShadcnBadge`), and add its line to `haextension:packages/haex-ui/DESIGN.md`: "tile for a single thing with an optional switch". Depends on T014.
- [X] T016 Write the component test for `UiRoomCard` in `haextension:packages/haex-ui/tests/room-card.test.ts`: props `title`, `count`, `v-model:open` (expanded by default), default slot; the collapse control is keyboard operable. Depends on T012.
- [X] T017 Implement `UiRoomCard` in `haextension:packages/haex-ui/components/ui/room-card/index.vue` (uses `ShadcnCard` and `ShadcnCollapsible`; the whole header is the collapse control, so no separate icon button), and add its line to `haextension:packages/haex-ui/DESIGN.md`: "collapsible group of tiles". Depends on T012 and T016.
- [X] T018 In `haex-space/haextension`, run `pnpm check:design` and `pnpm test` in `packages/haex-ui`, fix findings (no new exception), open the pull request and get it merged. Record the merge commit SHA; it is used in T019. Status: merged as 93f224e306332a6c9da42c98334a8e46f9e7a991 (pull request https://github.com/haex-space/haextension/pull/204). Depends on T010 to T017.

### haexhub, this repository

- [X] T019 Raise the haex-ui reference in `package.json` (and `pnpm-lock.yaml`) from `390d6bb5245c257c684b0e1418ca4128deb2b34b` to the commit of T018 (while the haex-ui pull request is open, a commit of its branch may be pinned; the merge commit replaces it before the haexhub pull request is merged), and update `DESIGN.md`: remove "(new)" from the paths of `UiEntityTile`, `UiRoomCard`, `ShadcnAlert`, `ShadcnCollapsible` and update the pinned reference under `Extends`. Depends on T018.
- [X] T020 [P] Define the shared types in `app/lib/ha/types.ts` exactly as in `data-model.md`: `Room` (`id`, `name`, `entities`), `Entity` (`entityId`, `name`, `domain`, `state`, `status`, `roomId`, `hidden`, `operable`), `Session` (`status`: `signed-out` | `signing-in` | `signed-in`; `haUrl`), `Connection` (`status`: `connected` | `reconnecting`), and the raw registry shapes. Field rules to quote in the doc comments: `status` is "`unavailable` and `unknown` from `state`; otherwise `available`"; `roomId` is "The entity's own area id, else the area id of its device, else `no-room`".
- [X] T021 [P] Write `tests/unit/operable.test.ts`: operable only when "`domain` is `light` or `switch` and `status` is `available`"; false for `sensor`, for `unavailable` and for `unknown` (research R5).
- [X] T022 Implement `app/lib/ha/operable.ts` (pure) so T021 passes. Depends on T020 and T021.
- [X] T023 [P] Write `tests/unit/config.test.ts` for `app/lib/ha/config.ts`: missing file, invalid JSON, invalid URL, valid URL, trailing slash removal, and the default "the page's protocol and hostname with port 8123" when `haUrl` is absent or empty (contract: runtime-config). A bad file must never throw.
- [X] T024 Implement `app/lib/ha/config.ts` (pure parsing and validation, plus a small loader for `/config.json`) so T023 passes. Depends on T023.
- [X] T025 [P] Define the `HaClient` interface in `app/lib/ha/client.ts`: sign-in and sign-out, token state, connection status events, subscribe to states, fetch entity registry (`config/entity_registry/list_for_display`), area registry (`config/area_registry/list`), device registry (`config/device_registry/list`), subscribe to the three `*_registry_updated` events, `callService`. Only the interface here; the library-backed class is T033.
- [X] T026 [P] Write the `HaClient` fake in `tests/support/fakeHaClient.ts` that replays recorded message sequences (contract: ha-websocket, "Contract tests") and lets a test emit state changes, registry events, a disconnect, a reconnect, a rejected service call and an invalid token. Depends on T025.

**Checkpoint**: haex-ui components merged and referenced; types, operable rules, config and the client interface exist with passing unit tests.

---

## Phase 3: User Story 1 — See the home by room at a glance (Priority: P1) 🎯 MVP

**Goal**: Sign in with the HA account and see rooms with their entities, live, with hidden entities handled and a clear connection state.

**Independent Test**: Quickstart S2, S4 steps 1 and 2, and the assumption checks Q1 to Q3: against an HA with two rooms, a room-less sensor, a hidden entity and a diagnostic entity, the dashboard shows the right rooms, "No room" and no hidden entities; "Show all entities" reveals them; a state change in HA appears within 2 seconds; stopping HA shows the warning alert and dimmed states.

### Tests for User Story 1 (write first, they must fail)

- [X] T027 [P] [US1] Write `tests/unit/normalize.test.ts` for `app/lib/ha/normalize.ts`. Cases, each quoting the rule: name is `friendly_name`, else the registry display name, else `entityId`; room is "The entity's own area id, else the area id of its device, else `no-room`"; hidden is "True when HA marks the entity hidden, or its entity category is Diagnostic or Configuration (spec FR-021)"; with "Show all entities" off, hidden entities are absent; with it on they are present; disabled entities are never present; "A room with no visible entity is not part of the result"; "The `no-room` section exists only when at least one visible entity has no room"; "Rooms are ordered by name, with `no-room` last"; entities in a room "ordered by name"; an entity with a state but no registry entry is shown with `hidden = false` and `roomId = no-room`; an entity in the registry without a state is not shown; `Entity.operable` follows domain and status only, independent of any connection; an entity of a kind that is not special-cased (for example `climate`) is part of its room with `operable = false` (FR-011).
- [X] T028 [P] [US1] Write `tests/contract/load-and-live.test.ts` against the fake: initial load builds rooms; a state change updates the entity; renaming an area, moving an entity to another area and deleting an area update the rooms without a reload (FR-007); after a disconnect the connection is `reconnecting` and, after the reconnect, the three registry lists are fetched again (data-model: Connection).
- [X] T029 [P] [US1] Write `tests/contract/session.test.ts` against the fake: no data is exposed while `signed-out` (FR-002); `signing-in` to `signed-in`; an invalid token or a failed refresh returns to `signed-out` and clears the tokens (contract: ha-websocket, "Errors haexhub handles"); tokens stored by an earlier visit make the session `signed-in` on start without a new sign-in (FR-003, US1 scenario 5).
- [X] T030 [P] [US1] Write `tests/component/DashboardView.test.ts`: skeleton cards before the first complete state; one `UiRoomCard` per room with its tiles; the "Show all entities" switch is off when the view opens (FR-022) and its state is not remembered; one line of text when no entities are visible; the `ShadcnAlert` `warning` appears while the connection is `reconnecting` and the tiles are dimmed with no controls.
- [X] T031 [P] [US1] Write `tests/component/SignIn.test.ts`: one button that starts the sign-in; when HA cannot be reached the `warning` alert shows the address that was tried.

### Implementation for User Story 1

- [X] T032 [US1] Implement `app/lib/ha/normalize.ts` (pure: registries + states + show-all flag to `Room[]`) so T027 passes. Depends on T020, T022, T027.
- [X] T033 [US1] Implement the library-backed `HaClient` in `app/lib/ha/haClient.ts` (the interface stays in `client.ts`; the side effects are injected so a unit test runs it without a browser: `tests/unit/haClient.test.ts`) using `home-assistant-js-websocket`: `getAuth` with PKCE and `saveTokens` / `loadTokens` on `localStorage`, scoped with `limitHassInstance`; `createConnection` with infinite retry; `subscribeEntities`; the three registry requests; the three registry event subscriptions; `callService`. Keep the file below 500 lines; if it grows, split the registry code into `app/lib/ha/registries.ts`. Depends on T025.
- [X] T034 [US1] Implement the session and connection logic in `app/lib/ha/session.ts` and `app/lib/ha/connection.ts` (plain Vue reactivity, so contract tests run without Nuxt) and the thin composables `app/composables/useHaSession.ts` and `app/composables/useHaConnection.ts` over them, wired by `app/plugins/ha.client.ts` (data-model: Session, Connection) so T029 passes. Depends on T024, T026, T029, T033.
- [X] T035 [US1] Implement `app/lib/ha/home.ts` and the thin composable `app/composables/useHome.ts`: loads the registries, subscribes to states and registry events, refetches on `*_registry_updated` and after every reconnect, exposes `rooms` through `normalize.ts` and the `showAll` flag (default false). Makes T028 pass. Depends on T028, T032, T034.
- [X] T036 [P] [US1] Implement `app/components/dashboard/SignIn.vue` (one `ShadcnButton`; the `ShadcnAlert` `warning` for an unreachable HA) so T031 passes. Depends on T031, T034.
- [X] T037 [US1] Implement `app/components/dashboard/DashboardView.vue` (banner region with `ShadcnAlert` `warning`, toolbar with `ShadcnSwitch` + `ShadcnLabel` "Show all entities", content grid of `UiRoomCard` with `UiEntityTile`, `ShadcnSkeleton` while loading, an empty-state line, `stale` on tiles and `operable` passed to a tile as `entity.operable` and the connection being `connected`; the grid is one column on a narrow screen) so T030 passes. The `toggle` event is wired in T043. Depends on T019, T030, T035.
- [X] T038 [US1] Implement `app/layouts/default.vue` (standalone shell: header and content, no link yet), `app/pages/index.vue` (sign-in screen or `DashboardView` by session status) and `app/app.vue` (mounts the Toaster). Depends on T036, T037.
- [X] T039 [US1] Run the assumption checks Q1 to Q3 of `quickstart.md` against the HA of T008 and record each result in the table in `specs/001-ha-room-dashboard/quickstart.md`. If Q2 fails, stop and re-plan with the reverse-proxy fallback of `research.md` R6; if Q3 fails, apply the polling fallback of R4 and update `data-model.md` and `contracts/ha-websocket.md` before going on. Depends on T038.

**Checkpoint**: User Story 1 is complete and demonstrable on its own (read-only dashboard).

---

## Phase 4: User Story 2 — Control entities directly in the dashboard (Priority: P2)

**Goal**: Switch lights and switches from the dashboard, show the state HA confirms, and show an error when an action fails.

**Independent Test**: Quickstart S3 steps 1 and 2: switch a light from haexhub; HA shows it on and haexhub shows the confirmed state; a rejected call shows a toast and the tile keeps HA's state.

### Tests for User Story 2 (write first, they must fail)

- [X] T040 [P] [US2] Write `tests/contract/control.test.ts` against the fake: `toggle` on a `light` and on a `switch` calls `call_service` with `service` `toggle` and `target.entity_id` (contract: ha-websocket); the displayed state changes only when the state event arrives (no optimistic update, FR-010); a rejected call yields an error and leaves the state unchanged; `toggle` is not sent for a `sensor`, for `unavailable`, for `unknown` or while `reconnecting`.
- [X] T041 [P] [US2] Extend `tests/component/DashboardView.test.ts`: operating the tile of a light emits the control action once; a read-only entity shows no control (FR-009); a failed action shows one toast with HA's reason.

### Implementation for User Story 2

- [X] T042 [US2] Implement `app/composables/useEntityControl.ts`: `toggle(entityId)` checks `operable.ts`, calls `callService`, and on an error shows one toast through the haex-ui Toaster with the reason HA gave. Makes T040 pass. Depends on T022, T033, T040.
- [X] T043 [US2] Wire the `UiEntityTile` `toggle` event in `app/components/dashboard/DashboardView.vue` to `useEntityControl`. Makes T041 pass. Depends on T037, T041, T042.

**Checkpoint**: User Stories 1 and 2 work independently.

---

## Phase 5: User Story 3 — Run HA and haexhub together with one command (Priority: P3)

**Goal**: One compose file starts Home Assistant and haexhub; haexhub is at its own address; the HA interface is unchanged and linked; HA data survives restarts and updates.

**Independent Test**: Quickstart S1 and S5: `docker compose up -d` on a machine with Docker; both addresses answer; after `down` and `up`, and after updating only the `haexhub` image, the HA data is unchanged.

### Tests for User Story 3 (write first, they must fail)

- [X] T044 [P] [US3] Write `tests/unit/entrypoint.test.ts` that runs `docker/entrypoint.sh` in a temporary directory with a stubbed web root: with `HAEXHUB_HA_URL` set, `config.json` holds that `haUrl`; unset or empty, `haUrl` is empty; a value with a quote or backslash does not break the JSON (contract: runtime-config); the exported `HAEXHUB_CSP_CONNECT` is `'self'` plus the origin of `HAEXHUB_HA_URL` and its `ws`/`wss` twin when set, and `'self' http://*:8123 https://*:8123 ws://*:8123 wss://*:8123` when unset or empty.
- [X] T045 [P] [US3] Write `tests/e2e/delivery.spec.ts` (Playwright) for quickstart S1 and S5: the haexhub address answers with the sign-in screen; the HA address answers; after `docker compose down` and `up` the HA account and areas still exist; after pulling only `haexhub` they still exist; following the link in the haexhub header leads to the Home Assistant interface (FR-017, US3 scenario 4).
- [X] T046 [P] [US3] Write `tests/e2e/dashboard.spec.ts` (Playwright) for quickstart S2 to S4 with a 1280 px and a 360 px wide viewport: rooms and "No room" are shown; hidden entities appear only with "Show all entities"; a state change in HA appears within 2 seconds; operating a light works; stopping HA shows the alert and starting it removes it within 10 seconds; at 360 px there is no sideways scroll (SC-008); with a home of 200 entities (created through HA's WebSocket API, for example as `input_boolean` helpers) all rooms and entities are shown within 3 seconds after sign-in (SC-001).

### Implementation for User Story 3

- [X] T047 [US3] Implement `docker/entrypoint.sh`: writes `config.json` into the web root from `HAEXHUB_HA_URL` with correct JSON escaping, computes and exports `HAEXHUB_CSP_CONNECT` (rule in T044), then hands over to the nginx image's own entrypoint, which fills `docker/default.conf.template`. Makes T044 pass. Depends on T044.
- [X] T048 [P] [US3] Implement `docker/default.conf.template`: serves the static files on port 8080 as a single-page app (fallback to `index.html`); sends `Content-Security-Policy` with `default-src 'self'`, `frame-ancestors 'none'` and `connect-src ${HAEXHUB_CSP_CONNECT}`; no caching for `config.json`. Script and style sources are checked against the generated Nuxt output in T052 (inline script or style would need a hash or nonce, not `'unsafe-inline'`). The base image runs without root (research R7, R9).
- [X] T049 [US3] Implement `docker/Dockerfile`: a build stage from the haex-space Dockerfile (`node:22-alpine`, `corepack enable`, `pnpm install --frozen-lockfile`, `pnpm generate`) taken from `haex-space/haex-space` at commit `7bcf85a392d83bc4040203519a359b0d30e46ecb`, `Dockerfile`, and a runtime stage on a pinned `nginxinc/nginx-unprivileged` image that copies `.output/public`, `docker/default.conf.template` and `docker/entrypoint.sh`, runs as a non-root user and holds no secret. Depends on T047 and T048.
- [X] T050 [US3] Add the `haexhub` service to `compose.yaml`: built from `docker/Dockerfile`, port `${HAEXHUB_PORT:-8124}:8080`, environment `HAEXHUB_HA_URL`, no volumes; document the variables `TZ`, `HAEXHUB_PORT`, `HAEXHUB_HA_URL` in comments (contract: delivery). Depends on T049.
- [X] T051 [US3] Add the link to the HA interface in `app/layouts/default.vue` header using `UiButtonOpenExternal`, pointing at the configured `haUrl` (FR-017). Depends on T024 and T038.
- [X] T052 [US3] Run quickstart S1 and S5 and `pnpm test:e2e`; record the results in `specs/001-ha-room-dashboard/quickstart.md` ("Result" column), including the time from `docker compose up -d` to the sign-in screen (SC-005: at most 5 minutes, not counting the image download). Depends on T045, T046, T050, T051.

**Checkpoint**: All three user stories work independently; the delivery runs end to end.

---

## Phase 6: Polish and cross-cutting concerns

- [X] T053 [P] Write `README.md` at the repository root: what haexhub is, `docker compose up -d`, the first-run note (HA onboarding at port 8123 first, then sign in at port 8124), the variables, and how to develop (Nix dev shell, `pnpm dev`, `pnpm test`).
- [X] T054 [P] Update `DESIGN.md` section 9 "Checks" to the real `pnpm check:design` result of T009 and section 4 to match the final component paths.
- [X] T055 Run `pnpm check:design`, `pnpm test`, `pnpm test:contract`, `pnpm test:e2e` and `python3 .code-checks/check.py`; fix findings without adding an exception, and report what was run and what was unavailable.
- [X] T056 Run `/speckit-analyze` for cross-artifact consistency before the pull request.
- [ ] T057 Open the pull request from `001-ha-room-dashboard` to `main` (rebase-merge or merge commit with a Conventional Commits subject; no squash).

---

## Dependencies and execution order

- **Phase 1 → Phase 2 → stories → Polish.** Phase 2 blocks every story.
- **haex-ui first**: T010 to T018 (repository `haex-space/haextension`) must be merged before T019, which unblocks every UI task of haexhub. The haexhub pure-code tasks T020 to T026 do not depend on it and run in parallel with it.
- **US1** (T027 to T039) depends on Phase 2. **US2** (T040 to T043) depends on US1's `DashboardView` (T037) and the client (T033). **US3** (T044 to T052) depends only on the buildable app (T038); its tests and shell scripts can start once Phase 1 is done, but the image build needs the app.
- Inside a story: tests first and failing, then pure code, then composables, then components, then the page.
- The end-to-end tests of US1 and US2 (T046) need the compose stack and therefore live in the US3 phase. Until then US1 and US2 are verified by the unit, contract and component tests and by hand with quickstart S2 to S4 (T039).

### Parallel opportunities

- Phase 1: T003 to T007 in parallel.
- Phase 2, haex-ui: T010, T011, T012, T013, T014 in parallel; haexhub T020, T021, T023, T025 in parallel with the haex-ui work.
- US1 tests T027 to T031 in parallel; T036 in parallel with T037.
- US2 tests T040 and T041 in parallel.
- US3 tests T044 to T046 in parallel; T048 in parallel with T047.

### Parallel example: User Story 1 tests

```text
T027 tests/unit/normalize.test.ts
T028 tests/contract/load-and-live.test.ts
T029 tests/contract/session.test.ts
T030 tests/component/DashboardView.test.ts
T031 tests/component/SignIn.test.ts
```

## Implementation strategy

1. **MVP = Phase 1, Phase 2 and User Story 1**: a read-only live dashboard behind the HA sign-in. Stop and validate with quickstart S2 and the checks Q1 to Q3 (T039) before going on; a failing Q2 changes the plan.
2. Add User Story 2 (control), validate with quickstart S3.
3. Add User Story 3 (delivery), validate with quickstart S1 and S5.
4. Polish, then one pull request. The haex-ui pull request is separate and lands first.

## Notes

- The haex-vault app (the former story 4 of the spec) is not part of these tasks: it is a separate later spec. FR-019 here only requires that shared building blocks are created once in haex-ui.
- Until T039 is done, Q1 to Q3 are open and nothing in `data-model.md` about field names is confirmed.
