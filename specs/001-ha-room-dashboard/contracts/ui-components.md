# Contract: new components in haex-ui

These four components are created in `@haex-space/ui` (repository `haex-space/haextension`, `packages/haex-ui`) before haexhub uses them (spec FR-019; `DESIGN.md` section 4). They know nothing about Home Assistant. Each also gets a line in the `DESIGN.md` of haex-ui.

## `ShadcnCollapsible`

`components/shadcn/collapsible/`: the shadcn-vue Collapsible on top of reka-ui, with `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent`.

| Prop / slot | Meaning |
| ----------- | ------- |
| `v-model:open` | Whether the content is shown. |
| trigger, content | The control and the region. Keyboard operable (Enter, Space); the trigger carries `aria-expanded`. |

## `ShadcnAlert`

`components/shadcn/alert/index.vue`: a non-modal block with an icon, an optional title and a description.

| Prop / slot | Meaning |
| ----------- | ------- |
| `variant` | `default` or `warning`. `warning` uses the `warning` token. |
| `title`, default slot | The text. |

`role="status"` for `default`, `role="alert"` for `warning`. Not dismissible by itself; the owner removes it when the cause is gone.

## `UiEntityTile`

`components/ui/entity-tile/index.vue`.

| Prop | Type | Meaning |
| ---- | ---- | ------- |
| `name` | string | The entity's name. |
| `state` | string | The state text to show. |
| `status` | `available` \| `unavailable` \| `unknown` | `unavailable` and `unknown` are muted. |
| `operable` | boolean | Whether a control is offered. |
| `on` | boolean | Whether the entity is on; shown with `primary`. |
| `stale` | boolean | Dims the tile (connection lost). |

| Event | Meaning |
| ----- | ------- |
| `toggle` | The user operated the control. Never emitted when `operable` is false. |

The tile shows no control for a read-only entity, shows `ShadcnBadge` with the state text, and disables the control when `operable` is false.

## `UiRoomCard`

`components/ui/room-card/index.vue`: built from `ShadcnCard` and `ShadcnCollapsible`; the whole header is the collapse control.

| Prop / slot | Meaning |
| ----------- | ------- |
| `title` | The room's name. |
| `count` | The number of entities, shown in the header. |
| `v-model:open` | Expanded or collapsed; expanded by default. |
| default slot | The tiles. |

## Tests

Each component has component tests in `tests/` of `@haex-space/ui`: props to output, keyboard operation, the disabled and muted states, and `pnpm check:design` stays clean.
