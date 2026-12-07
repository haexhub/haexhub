# Data Model: Room Dashboard for Home Assistant

**Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

haexhub stores no data of its own. Everything below is held in memory in the browser and rebuilt from Home Assistant after a reload. The only thing persisted in the browser is the sign-in tokens (research R9) and the state of the "Show all entities" switch if the plan's tasks choose to remember it (the spec only requires it to be off when the dashboard opens, FR-022, so it is **not** remembered).

## Raw input from Home Assistant

These shapes are the input of the normaliser; their exact field names are verified in quickstart check Q3.

| Source | Provides |
| ------ | -------- |
| `subscribe_entities` | For every readable entity: `entity_id`, `state` (a string, possibly `unavailable` or `unknown`), `attributes` (at least `friendly_name`). |
| `config/entity_registry/list_for_display` | Per entity: `entity_id`, display name, area id, device id, entity category, hidden flag. Disabled entities are not listed. |
| `config/area_registry/list` | Per area: id and name. |
| `config/device_registry/list` | Per device: id and area id. |

## Entities of the application

### Room

| Field | Type | Rule |
| ----- | ---- | ---- |
| `id` | string | The area id from HA; the fixed value `no-room` for the derived section (spec FR-005). |
| `name` | string | The area name from HA; the interface text "No room" for `no-room`. |
| `entities` | Entity[] | Entities visible under the current "Show all entities" setting, ordered by name. |

- A room with no visible entity is not part of the result (spec edge case).
- The `no-room` section exists only when at least one visible entity has no room.
- Rooms are ordered by name, with `no-room` last.

### Entity

| Field | Type | Rule |
| ----- | ---- | ---- |
| `entityId` | string | Unique identity, e.g. `light.kitchen`. |
| `name` | string | `friendly_name`, else the registry display name, else `entityId`. (HA's registry name is only the part after the device name, so `friendly_name` is the complete one; verified in Q3.) |
| `domain` | string | The part of `entityId` before the dot. |
| `state` | string | Exactly what HA reports. |
| `status` | `available` \| `unavailable` \| `unknown` | `unavailable` and `unknown` from `state`; otherwise `available`. |
| `roomId` | string | The entity's own area id, else the area id of its device, else `no-room`. |
| `hidden` | boolean | True when HA marks the entity hidden, or its entity category is Diagnostic or Configuration (spec FR-021). |
| `operable` | boolean | True when `domain` is `light` or `switch` and `status` is `available` (research R5; spec FR-009). While the connection is `reconnecting` the dashboard disables every control (spec FR-012); that is a rule of the view, not part of the entity. |

- An entity with a state but no registry entry (for example one created by a template without a unique id) is shown with `hidden = false` and `roomId = no-room`.
- An entity in the registry without a state (not yet reported) is not shown until it has one.
- An entity whose kind is not special-cased is shown as read-only name plus state (spec FR-011).

### Session

| Field | Type | Rule |
| ----- | ---- | ---- |
| `status` | `signed-out` \| `signing-in` \| `signed-in` | `signed-in` only while the access token is valid or can be refreshed. |
| `haUrl` | string | The Home Assistant address in use (runtime config, research R6). |

Transitions: `signed-out` → `signing-in` (the user starts the flow) → `signed-in`; `signed-in` → `signed-out` when a refresh fails or the user signs out. While `signed-out`, the dashboard shows no data (spec FR-002).

### Connection

| Field | Type | Rule |
| ----- | ---- | ---- |
| `status` | `connected` \| `reconnecting` | `reconnecting` after the library reports `disconnected`; `connected` after `ready`. |

- While `reconnecting`, every shown state counts as possibly outdated and no entity is operable (spec FR-012).
- On `ready` after a reconnect the three registry lists are fetched again before the dashboard reports `connected` (research R4).

### Delivery configuration

Not data in the application; see [contracts/runtime-config.md](contracts/runtime-config.md) and [contracts/delivery.md](contracts/delivery.md).
