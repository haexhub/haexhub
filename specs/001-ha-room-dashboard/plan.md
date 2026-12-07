# Implementation Plan: Room Dashboard for Home Assistant

**Branch**: `001-ha-room-dashboard` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-ha-room-dashboard/spec.md`

## Summary

haexhub is a standalone web frontend that shows a Home Assistant home by room, updates live, lets the user switch lights and switches, and ships together with Home Assistant in one compose file. It is a Nuxt 4 single-page app built on the haex-ui layer. It signs in through Home Assistant's own login page (OAuth 2 with PKCE) and talks to Home Assistant directly over the WebSocket API through the maintained `home-assistant-js-websocket` library. Home Assistant is not changed. The presentation pieces that other haex interfaces would also need (tile, room card, collapsible, alert) are created once in haex-ui first. Details: [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript (strict), Node 22 for build and tests

**Primary Dependencies**: Nuxt 4 (single-page mode), Vue 3, `@haex-space/ui` (haex-ui, as a Nuxt layer pinned by commit), `home-assistant-js-websocket` (Apache-2.0, no dependencies), `@nuxtjs/i18n` (German and English by browser, as in haex-space)

**Storage**: None of its own. Sign-in tokens in browser `localStorage` (research R9). Persistent data of the delivery is only the Home Assistant config volume.

**Testing**: Vitest (unit, component), contract tests against a fake `HaClient`, Playwright (end to end against the compose stack)

**Target Platform**: Modern desktop and mobile browsers; delivery on Linux with Docker

**Project Type**: Web application, frontend only (no backend of our own)

**Performance Goals**: Spec SC-001 (200 entities in 3 s), SC-002 (state change in 2 s), SC-003 (confirmed state in 2 s)

**Constraints**: Home Assistant unchanged (FR-014); no calls to the REST API (`/api/...`; sign-in uses only the `/auth` endpoints of Home Assistant); browser reaches HA directly (research R6); 360 px wide screens (SC-008); source files at most 500 lines

**Scale/Scope**: One home, one to a few users, up to several hundred entities; one dashboard page, one sign-in screen

## Reuse

Sources are given with repository, full commit SHA and path (constitution: no local paths). The haexhub worktree had no code yet; the search covered haextension, haex-vault, haex-space, ansible and hermes.

**Reused as it is**

| Needed | Existing | Where |
|---|---|---|
| Nuxt layer with theme, tokens and components | haex-ui (`@haex-space/ui`), installed as a dev dependency pinned to a git commit and included through `extends: ['@haex-space/ui']` | `haex-space/haextension` @ `93f224e306332a6c9da42c98334a8e46f9e7a991`, `packages/haex-ui/nuxt.config.ts` |
| Room card, switch, state badge, skeleton, toast, buttons | `ShadcnCard`, `ShadcnSwitch`, `ShadcnBadge`, `ShadcnSkeleton`, Toaster (sonner), `ShadcnButton`, `UiButton*` | same repo and SHA, `packages/haex-ui/components/shadcn/{card,switch,badge,skeleton,sonner,button}`, `components/ui/button` |
| Colour, spacing and radius tokens, compact mode, design check | `assets/css/theme.css`, `plugins/ssr-width.ts`, `pnpm check:design` | same repo and SHA, `packages/haex-ui/assets/css/theme.css` |
| HA service definition (image, config volume, `restart: unless-stopped`, timezone) | Compose file of the Ansible role (`lscr.io/linuxserver/homeassistant`, `homeAssistant_config` volume) | `haexhub/ansible` @ `b1fa9869075a8e2e938fe6bd0a5aabf6b9e2f41d`, `roles/homeassistant/files/docker-compose.yml` |

**Extended**

| Artifact | What it gains | Callers affected |
|---|---|---|
| Compose file of the Ansible role (above) | Used as the template for haexhub's own `compose.yaml`, extended by the haexhub service. The Ansible file itself stays unchanged (other repository). | None: a copy as a starting point, not a change to the role. |
| Multi-stage Dockerfile of haex-space (`node:22-alpine`, corepack/pnpm, `pnpm build`, non-root user) | Template for the haexhub image build stage. The runtime stage becomes a static `nginx` image (research R7); no Supabase or GitHub variables. | None: also a copy. Source: `haex-space/haex-space` @ `7bcf85a392d83bc4040203519a359b0d30e46ecb`, `Dockerfile` |

**New**

| What | Candidates looked at, and why none fits | File |
|---|---|---|
| Collapsible region (for `UiRoomCard`) | haex-ui has no Collapsible or Accordion (searched `components/` and `lib/`). `ShadcnCard` has no collapsed state. Belongs in haex-ui (FR-019). | `packages/haex-ui/components/shadcn/collapsible/` in `haex-space/haextension` |
| Non-modal alert (for the connection banner) | `alert-dialog` in haex-ui is modal and cannot become a banner. `RequestBanner.vue` in haex-vault is a chat-specific accept/decline component with its own texts. | `packages/haex-ui/components/shadcn/alert/` in `haex-space/haextension` |
| HA client in TypeScript | No TypeScript code for HA in the searched repositories; `hermes/plugins/platforms/homeassistant/adapter.py` is Python, server side and for messaging. The existing library `home-assistant-js-websocket` replaces writing one (research R2); only a thin `HaClient` wrapper is new. | `app/lib/ha/` |
| `UiEntityTile`, `UiRoomCard`, sign-in screen, dashboard page | Nothing comparable exists. Tile and room card go to haex-ui as presentation components (see UI Building Blocks). | haex-ui and `app/` |
| Delivery `compose.yaml` and Dockerfile | See "Extended": the result is new, the templates are copied. | repository root and `docker/` |

**Notes for the tasks**
- Order: collapsible and alert in haex-ui first (a new commit there, then a new pinned reference in haexhub), then the haexhub components that use them. While the haex-ui pull request is open, haexhub may pin a commit of its branch (it is on the remote); the merge commit replaces it before the haexhub pull request is merged.
- The HA compose of the Ansible role uses `network_mode: host`, so the HA port is on the host; haexhub's port is separate and the browser reaches HA directly (research R6, R8).
- haex-vault pins haex-ui at `b46f67d86ade1c9c3fbe639609e7f6b3d8dcec5b`; this plan pins `93f224e306332a6c9da42c98334a8e46f9e7a991` and raises it when the new components land in haex-ui.

## UI Building Blocks

Checked against `DESIGN.md` and haex-ui @ `93f224e306332a6c9da42c98334a8e46f9e7a991` (`packages/haex-ui`). Decided with the operator: the presentation goes to haex-ui; the HA client and the data stay in haexhub.

**Reused as it is**

| Component / layout | Used for | Path (in `@haex-space/ui`) |
|---|---|---|
| `ShadcnCard` (+ Header, Title, Content, Description) | Base of the room card | `components/shadcn/card/` |
| `ShadcnSwitch` | Light/switch on and off, the "Show all entities" switch | `components/shadcn/switch/index.vue` |
| `ShadcnLabel` | Label of the "Show all entities" switch | `components/shadcn/label/` |
| `ShadcnBadge` | State text of read-only entities (sensor value, `unavailable`) | `components/shadcn/badge/index.vue` |
| `ShadcnSkeleton` | Loading the first state | `components/shadcn/skeleton/Skeleton.vue` |
| Toaster (sonner) | The error of an action | `components/shadcn/sonner/Toaster.vue` |
| `ShadcnButton` / `UiButton*` | Other actions (including the sign-in button) | `components/shadcn/button/Button.vue`, `components/ui/button/` |
| `UiButtonOpenExternal` | Link to the HA interface in the header | `components/ui/button/open-external.vue` |
| `UiButtonIcon` | Collapse control of the room card | `components/ui/button/icon.vue` |
| Tokens, compact mode, design check | Colour, spacing, radius, `pnpm check:design` | `assets/css/theme.css`, `plugins/ssr-width.ts` |

**Extended**: nothing. No existing building block covers the need with one more variant.

**New** (first in haex-ui with a line in its `DESIGN.md`, then used)

| Component | Why nothing existing fits | Lives in (`@haex-space/ui`) | Line it adds |
|---|---|---|---|
| `ShadcnCollapsible` | haex-ui has no Collapsible or Accordion. | `components/shadcn/collapsible/` | "Components" entry: collapsible region |
| `ShadcnAlert` (variant `warning`) | Only the modal `alert-dialog` exists. The connection banner is this alert, not a component of its own. | `components/shadcn/alert/index.vue` | "Components" entry: non-modal notice, `warning` for Home Assistant connection, registry refresh, or secure sign-in problems |
| `UiEntityTile` | Nothing comparable. Presentation only: name, state, kind, operable by props, action by event. | `components/ui/entity-tile/index.vue` | Entry: tile for a single thing with an optional switch |
| `UiRoomCard` | Nothing comparable. Card with title, count and collapsible content (uses `ShadcnCard` and `ShadcnCollapsible`). | `components/ui/room-card/index.vue` | Entry: collapsible group of tiles |

Layouts of haexhub (structure in this repository, not building blocks): `DashboardView` (`app/components/dashboard/DashboardView.vue`) and the standalone shell (`app/layouts/default.vue`).

**Feedback against "Interaction and feedback"**: success (confirmed state), action error (toast), lost connection (alert at the top, states dimmed), loading (skeleton) and empty (one line of text) are covered. Sign-in uses Home Assistant's own login page (research R1), so haexhub has no input form; `DESIGN.md` section 6 "Wrong input" is adjusted in this plan.

## Constitution Check

*GATE: passed before Phase 0 and re-checked after Phase 1.*

| Principle | Status |
| --------- | ------ |
| All work reaches `main` through a pull request from a topic branch (git-workflow) | Pass. Work is on `001-ha-room-dashboard`, authored in a registered worktree. |
| Changes are authored in a repository-local worktree (general-coding) | Pass. Worktree `haexhub-wt-room-dashboard`. |
| Conventional Commits; no squash merge | Pass. Applies to every commit of the tasks. |
| No agent self-reference in commits or files (general-coding) | Pass. No commit message, file or comment refers to an agent. |
| No secrets, no local absolute paths in git (repo-safety) | Pass. Cross-repo references use repository, full SHA and path. The haex-ui commit is pinned, the Home Assistant image tag is pinned in task T008; tokens live only in the browser. |
| Cross-repo references pin immutable revisions (harness-governance) | Pass. haextension, haex-space and ansible are pinned by full SHA (checked: each commit is on a remote branch). |
| Plan checked against the constitution; spec before plan (harness-governance) | Pass. This section. |
| UI built from `DESIGN.md` and shared building blocks (ui-design) | Pass. Missing blocks are created in haex-ui first. The tasks put them before the pages. `DESIGN.md` is updated in the same change. |
| Test code in separate files; tests with behaviour changes; real network not used in unit tests (JS/TS testing) | Pass. See Testing and the layout below. |
| Source files at most 500 lines | Pass by structure: one responsibility per file; no file is expected to approach the limit. |
| Graphify first (graphify-first-authoring) | Not applicable yet. The repository has no code and no graph; the rule starts to apply once code exists. |

**Result**: no violations, so no Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/001-ha-room-dashboard/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/
│   ├── ha-websocket.md
│   ├── runtime-config.md
│   ├── delivery.md
│   └── ui-components.md
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
app/
├── app.vue
├── pages/index.vue                    # sign-in screen or DashboardView
├── layouts/default.vue                # standalone shell: header with the HA link
├── components/dashboard/
│   ├── DashboardView.vue              # banner, toolbar (show-all switch), grid of UiRoomCard
│   └── SignIn.vue                     # one sign-in button, uses UiButton
├── composables/
│   ├── useHaSession.ts                # sign-in, tokens, sign-out (data-model: Session)
│   ├── useHaConnection.ts             # connection status (data-model: Connection)
│   ├── useHome.ts                     # rooms from registries and states (data-model: Room, Entity)
│   └── useEntityControl.ts            # toggle and the error toast
├── lib/ha/
│   ├── client.ts                      # HaClient interface and the library-backed implementation
│   ├── normalize.ts                   # pure: registries + states -> rooms
│   ├── operable.ts                    # pure: operable domains and status rules
│   └── config.ts                      # pure: read and validate /config.json
└── i18n/                              # de.json, en.json
public/config.json                     # default (empty haUrl)
docker/
├── Dockerfile
├── default.conf.template
└── entrypoint.sh
compose.yaml
nuxt.config.ts                         # ssr: false; extends the pinned haex-ui layer; i18n
package.json
tests/
├── unit/                              # normalize, operable, config
├── component/                         # DashboardView, SignIn
├── contract/                          # replayed HA message sequences against the HaClient fake
└── e2e/                               # Playwright against the compose stack
```

The haex-ui components live in the repository `haex-space/haextension` (`packages/haex-ui/`) and are a separate pull request that lands first.

**Structure Decision**: A single-package Nuxt app at the repository root (no backend, so no `backend/` and no monorepo). Pure logic is in `app/lib/ha/` so it is testable without a browser or the network; side effects (the WebSocket, `localStorage`) are in `client.ts` and the composables. The shared presentation lives in haex-ui, not in this repository.

## Complexity Tracking

No violations to justify.
