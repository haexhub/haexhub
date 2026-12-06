# Feature Specification: Room Dashboard for Home Assistant

**Feature Branch**: `001-ha-room-dashboard`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description (translated from German): "haexhub: a new, better frontend for Home Assistant. The Home Assistant backend stays unchanged and runs in a Docker container; the UI is built completely new with Nuxt/Vue on top of haex-ui. For now the UI keeps talking directly to the existing Home Assistant WebSocket and REST API (no backend of our own as a replacement). First version: a dashboard with entities, grouped by rooms (areas). The UI components and logic should be built so that they can also be reused as an extension in haex-vault. Everything is delivered together: a Docker setup in which Home Assistant runs including the new frontend." (The reuse statement was refined in the Clarifications below.)

## Terms

- **Home Assistant (HA)**: the existing home automation system that manages devices, states and rooms. It stays the backend and is not modified.
- **Entity**: a single readable or controllable thing in HA, such as a light, a switch, a temperature sensor or a roller shutter. An entity has a name, a state and possibly actions.
- **Room**: an area of the home (an "Area" in HA), such as "Living room". Each entity belongs to at most one room, either directly or through the device it belongs to.
- **Hidden entity**: an entity that is marked as hidden in HA, or that belongs to the Diagnostic or Configuration category. It appears only when the user switches on "Show all entities". An entity that is disabled in HA has no state and is never shown, with or without the switch.
- **Dashboard**: the main view of haexhub, showing all rooms with their entities.
- **haexhub**: the new, fully standalone web frontend of this spec, running in the browser next to HA.
- **Delivery**: the combined package with which HA and haexhub run together on one machine.
- **haex-vault app**: a possible later app in haex-vault that would show Home Assistant with its own, second interface. It is separate from haexhub and not part of this spec (see Clarifications).

## Clarifications

### Session 2026-12-06

- Q: Should the dashboard also show entities that are hidden or disabled in HA, or that belong to the Diagnostic or Configuration categories? → A: Like HA: hidden by default, and a "Show all entities" switch reveals them. (Planning refined this: disabled entities have no state in HA and are never shown; see Terms.)
- Q: At which address does the user open haexhub after the start, and how do they reach the normal HA interface? → A: Two addresses: haexhub at its own address or port, HA at its usual one. A link in haexhub leads to the HA interface.
- Q: How does the haex-vault app relate to the standalone web frontend? → A: They are two separate interfaces. haexhub is a fully standalone web frontend that runs next to HA. The haex-vault app is a second interface. The only thing they share is haex-ui, so that they look very similar and nothing is developed twice. (Replaces the earlier assumption that the same interface runs in both places.)
- Q: Does the haex-vault app stay part of this spec, or become a separate later spec? → A: A separate, later spec. The former story 4 and SC-008 move there. This spec keeps FR-019 as the rule for haexhub, so that shared building blocks are created once in haex-ui.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See the home by room at a glance (Priority: P1)

I open haexhub in the browser, sign in with my existing HA account and immediately see my home, organised by rooms. Each room lists its entities with their current state. When a state changes (someone turns on a light, the temperature rises), I see it without reloading.

**Why this priority**: This is the core of the product and the smallest part that delivers value on its own: a read-only, live dashboard. Without this view there is nothing that control or delivery can build on.

**Independent Test**: Sign in against an HA instance with at least two rooms and a few entities each. The dashboard shows both rooms with the right entities and states. A state is changed in HA, for example through its own interface, and the change appears in the dashboard without reloading.

**Acceptance Scenarios**:

1. **Given** HA is running and contains rooms with entities, **When** I sign in, **Then** I see each room as its own section with the entities that belong to it, each with name and current state.
2. **Given** the dashboard is open, **When** the state of an entity changes in HA, **Then** the dashboard shows the new state within a few seconds, without me reloading the page.
3. **Given** an entity is not assigned to any room, **When** the dashboard loads, **Then** it appears in its own "No room" section and is not lost.
4. **Given** I am not signed in, **When** I open haexhub, **Then** I am taken to the sign-in and see no states of my home.
5. **Given** I was signed in, **When** I open the page again later, **Then** I am back in the dashboard without signing in again, as long as my session in HA is valid.
6. **Given** HA contains hidden entities (such as a signal strength or a firmware update), **When** the dashboard opens, **Then** they do not appear in the rooms.
7. **Given** the dashboard is open, **When** I switch on "Show all entities", **Then** the hidden entities appear in their rooms, and they disappear again when I switch it off.

---

### User Story 2 - Control entities directly in the dashboard (Priority: P2)

From the dashboard I toggle a light or switch a switch on or off and see the result immediately. I do not have to change over to the HA interface.

**Why this priority**: A dashboard that only displays does not replace the HA interface in daily use. Controlling the most common entities is what makes haexhub usable. It builds on the display of story 1.

**Independent Test**: Switch a light on in the dashboard. The light in HA is on afterwards, and the dashboard shows "on". The same in the other direction.

**Acceptance Scenarios**:

1. **Given** the dashboard shows a controllable light in the state "off", **When** I operate it, **Then** it is switched on and the dashboard shows the new state as soon as HA confirms it.
2. **Given** the dashboard shows a switch, **When** I operate it, **Then** it changes its state.
3. **Given** an entity is read-only (such as a sensor), **When** I look at it, **Then** no control is offered that would do nothing.
4. **Given** an action fails in HA or HA rejects it, **When** I trigger it, **Then** I see an understandable error message, and the display keeps showing the actual state.

---

### User Story 3 - Run HA and haexhub together with one command (Priority: P3)

I start a single Docker setup on my computer or server, and afterwards HA runs with the new frontend. I neither have to build haexhub separately nor connect it to HA by hand.

**Why this priority**: Without delivery, haexhub stays a developer application. It can be tested independently of stories 1 and 2 as soon as there is something to deliver.

**Independent Test**: On a machine with Docker and no further preparation, start the setup. Afterwards HA and haexhub are reachable in a browser, and the sign-in from story 1 works.

**Acceptance Scenarios**:

1. **Given** a machine with Docker and no existing HA installation, **When** I start the supplied setup with a single command, **Then** HA and haexhub are reachable after a short time, without my having to write configuration files by hand.
2. **Given** the setup is running, **When** I stop and restart it, **Then** my HA data (account, rooms, devices, settings) is preserved.
3. **Given** the setup is running, **When** I open the HA interface at its usual address, **Then** it is available unchanged, so I can use functions that haexhub does not offer yet (such as automations or device setup).
4. **Given** the setup is running and I am in haexhub, **When** I follow the link to the HA interface, **Then** I land in the normal HA interface.
5. **Given** a new version of haexhub is released, **When** I update the setup, **Then** only the frontend is replaced, and my HA data stays unchanged.

---

### Edge Cases

- **HA unreachable or connection drops:** The dashboard clearly shows that the connection is missing and marks the displayed states as possibly outdated instead of presenting them as current. As soon as HA is reachable again, haexhub reconnects by itself and shows current states again.
- **Session expires or is revoked in HA:** haexhub leads back to the sign-in and shows no states any more.
- **Entity without a room:** appears in the "No room" section.
- **Room without visible entities** (including a room whose entities are all hidden): The room does not appear as an empty area that causes confusion. It is hidden. With "Show all entities" it appears as soon as it contains at least one entity.
- **State "unavailable" or "unknown":** The entity is shown with that state and not hidden. Its control is disabled.
- **Entity kind that haexhub does not know yet:** It is shown as a plain display with name and state, not left out.
- **Room or entity is renamed, moved or deleted in HA while the dashboard is open:** The dashboard follows the change without reloading.
- **Very many entities (several hundred):** The dashboard stays usable. Rooms can be collapsed and expanded individually or reached directly.
- **Small screen (phone):** The dashboard stays readable and operable.
- **Simultaneous operation from two places:** If HA shows a different state than the one I triggered, the state from HA applies.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to sign in to haexhub with their existing HA account. haexhub MUST NOT introduce a user management of its own for this.
- **FR-002**: Without a valid sign-in, haexhub MUST NOT show any states, names or rooms of the home.
- **FR-003**: haexhub MUST keep the session for as long as it is valid in HA, so that users do not have to sign in on every visit.
- **FR-004**: The dashboard MUST show all rooms that exist in HA with the entities assigned to them, each entity with name and current state. Hidden entities are excepted (FR-021).
- **FR-005**: Entities without a room MUST appear in a separate "No room" section.
- **FR-006**: The dashboard MUST pick up state changes from HA without a manual reload.
- **FR-007**: The dashboard MUST pick up changes to rooms and assignments (create, rename, move, delete) without a manual reload.
- **FR-008**: Users MUST be able to switch at least lights and switches on and off from the dashboard.
- **FR-009**: haexhub MUST offer controls only for entities that HA reports as controllable. Read-only entities MUST appear as a plain display.
- **FR-010**: After an operation, the display MUST show the state confirmed by HA. If HA rejects the action or it fails, haexhub MUST show an understandable message.
- **FR-011**: haexhub MUST show entity kinds that it does not yet present specially as a plain display with name and state, instead of leaving them out.
- **FR-012**: haexhub MUST make the connection state to HA visible and mark states as possibly outdated during an interruption.
- **FR-013**: haexhub MUST reconnect to HA by itself after an interruption.
- **FR-014**: haexhub MUST NOT modify HA and MUST address HA only through its existing, officially provided interfaces. It MUST NOT require a replacement server of its own for HA data.
- **FR-015**: The delivery MUST bundle HA and haexhub so that both run with a single start command and without manual configuration files. haexhub MUST be reachable at its own address or port, separate from the address of HA.
- **FR-016**: The delivery MUST preserve HA data across restarts and across updates of haexhub.
- **FR-017**: The HA interface MUST stay reachable unchanged at its usual address in the delivery, and haexhub MUST offer a link to it.
- **FR-018**: haexhub MUST be a fully standalone web frontend that runs without haex-vault or any other haex application.
- **FR-019**: haexhub MUST be built from the shared building blocks and the appearance of haex-ui, so that it looks like other haex interfaces. A building block that another haex interface (such as a later haex-vault app) would also need MUST be created once in haex-ui and not inside haexhub.
- **FR-020**: The dashboard MUST be readable and operable on small screens.
- **FR-021**: The dashboard MUST omit hidden entities by default, that is entities that are hidden in HA or that belong to the Diagnostic or Configuration category. It MUST NOT show entities that are disabled in HA.
- **FR-022**: The dashboard MUST offer a "Show all entities" switch that shows and hides hidden entities in their rooms. It is switched off when the dashboard opens.

### Key Entities

- **Room**: a named area of the home. It contains zero or more entities. Besides the real rooms there is the derived "No room" section.
- **Entity**: a single readable or controllable thing. Attributes: name, kind (light, switch, sensor and more), current state, whether it is controllable, the room it belongs to, and whether it is hidden.
- **Session**: the sign-in of a user at HA, with which haexhub may read data and trigger actions.
- **Connection**: the state of the link to HA (connected, interrupted, reconnecting). It determines whether states count as current.
- **Delivery**: the combined package of HA and haexhub with the persistently stored HA data.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After signing in, users in a home with 200 entities see all rooms with their entities in at most 3 seconds.
- **SC-002**: A state change in HA appears in the dashboard in at most 2 seconds, without reloading.
- **SC-003**: Users can switch a light on or off in at most 2 interactions (sign-in excluded), and the display shows the confirmed state in at most 2 seconds.
- **SC-004**: 100% of the entities from HA that are not hidden appear in the dashboard, either in their room or under "No room". With "Show all entities" switched on, 100% of all entities appear. None is lost, even if its kind is not yet presented specially.
- **SC-005**: On a machine with Docker, HA and haexhub run after a single start command and without manual configuration files. From there to the sign-in page takes at most 5 minutes, not counting the one-time download of the images.
- **SC-006**: After a restart and after an update of the frontend, 100% of the HA data (account, rooms, devices, settings) is still present and unchanged.
- **SC-007**: After a connection interruption of up to 5 minutes, the dashboard shows current states again within 10 seconds after HA returns, without the user doing anything.
- **SC-008**: The dashboard stays readable and operable on a screen 360 pixels wide without sideways scrolling.

## Assumptions

- **Target users**: Private individuals who run HA in their own home network. There are one or a few users per home, no multi-tenancy.
- **Constraints from the brief** (deliberate decisions by the client, not open questions):
  - HA stays unchanged as the backend and runs in a Docker container.
  - haexhub is a new frontend, built with Nuxt/Vue on the Nuxt layer `@haex-space/ui` (haex-ui). Source: repository `https://github.com/haex-space/haextension`, commit `390d6bb5245c257c684b0e1418ca4128deb2b34b`, path `packages/haex-ui`.
  - For now haexhub talks directly to the existing WebSocket and REST interface of HA. A backend of our own as a replacement is explicitly not part of this spec.
  - A haex-vault app is a separate interface with a spec of its own. It shares only haex-ui with haexhub. It is out of scope here.
- **Sign-in**: haexhub uses the sign-in of HA and keeps no credentials beyond what the running session needs. How the sign-in works technically is decided only in the plan.
- **Reachability**: haexhub and HA run in the same trusted network or on the same machine. Access from outside (internet, remote access, HTTPS termination) is not part of this version.
- **Next to HA, not instead of HA**: The HA interface stays at its usual address, and haexhub runs next to it at its own address. Automations, device setup, user and system settings are not part of v1 and continue to be done in HA.
- **Scope of control in v1**: Lights and switches are controllable. Other kinds (roller shutters, climate, scenes, media playback) are display-only at first and come in later versions.
- **Scope of display**: All entity kinds are shown at least as name plus state (FR-011). Custom cards, freely arrangeable dashboards and charts are not part of v1.
- **Rooms**: The room assignment of HA applies. Rooms are not created or edited in haexhub in v1.
- **Language**: The interface appears in one language (German or English, chosen by the browser). More translations come later. Specification documents of this project are written in English.
- **Platforms**: Modern desktop and mobile browsers. A native phone app is not part of this spec.
- **Dependency**: The delivery needs Docker on the target machine. haexhub does not depend on haex-vault.
