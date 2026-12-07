# DESIGN.md: how haexhub looks and behaves

<!--
  Written by /speckit-design-init. Rules for this document:
  - It names tokens, components and layouts. It repeats no value: a colour,
    a length or a duration lives in the code and is referred to by its name,
    so this document cannot drift from the code.
  - Every component and layout carries the path where it lives.
  - Delete a section that does not apply and say so in one line, so a reader
    knows it was decided and not forgotten.
-->

**Extends**: `DESIGN.md` of `@haex-space/ui` (haex-ui). Repository `https://github.com/haex-space/haextension`, commit `93f224e306332a6c9da42c98334a8e46f9e7a991`, path `packages/haex-ui/DESIGN.md`.

This document holds only what haexhub adds or does differently. Colour roles, typography, the spacing and radius steps,
depth, the compact mode below the `md` breakpoint and the rules for a missing building block are those of haex-ui and
are not repeated here. Paths of haex-ui components are relative to the package `@haex-space/ui`.

haexhub has no interface code yet. Every component below that is not yet in haex-ui is decided but not built; its path is
the planned one.

## 1. Character

A calm control surface for a home: it shows what is on, what is off and what cannot be reached, and lets a finger
change it in one touch. haexhub is a standalone web interface next to Home Assistant, built on haex-ui; it carries no
colour of its own, so it looks like the other haex interfaces. Colour means state: `primary` marks something that is on or active,
neutral means off, and `warning` is reserved for Home Assistant connection or data-refresh problems.

## 2. Colour and tokens

**Values live in**: `assets/css/theme.css` of `@haex-space/ui`. haexhub declares no colour, spacing or radius of its own.

| Token / role | Use in haexhub |
| ------------ | -------------- |
| `primary` | An entity that is on or active (a lit tile, a switched-on switch). Also the focus ring. It is not used for decoration. |
| `muted`, `muted-foreground` | An entity that is off; secondary text such as the room's entity count or a tile's state text. |
| `card`, `border` | The room card and the entity tile on it. |
| `warning` | A Home Assistant connection or data-refresh problem (section 6). Never for an entity state. |
| `destructive` | A failed action's toast (section 6). Not for an entity state; "off" is not an error. |

An entity that is `unavailable` or `unknown` is shown with `muted-foreground` and a disabled control. It does not use
`warning` or `destructive`: a device that cannot be reached is a fact about that device, not an alarm. A literal
colour or a palette class is never allowed (rule of haex-ui).

## 3. Typography

Those of haex-ui. A room's title is the heading step of its card; a tile's name is `font-medium`, its state text is
`text-muted-foreground`.

## 4. Components

**Shared components live in**: `components/shadcn` and `components/ui` of `@haex-space/ui` for what exists there;
pages and layouts of haexhub in `app/` of this repository. A building block that another haex interface (such as a
later haex-vault app) would also need is created once in haex-ui, not inside haexhub (spec FR-019). That includes
`UiEntityTile` and `UiRoomCard`: they are presentation only. They receive name, state, kind and whether they are
operable as props and report an action as an event; they know nothing about Home Assistant. The Home Assistant client
and the data stay in haexhub.

| Component | Use it for | Variants | States and behaviour | Path |
| --------- | ---------- | -------- | -------------------- | ---- |
| `ShadcnCard` | The room card | default | Header holds the room name and the collapse control. | `components/shadcn/card/index.vue` |
| `ShadcnSwitch` | Switching a light or a switch on and off | default | On is `primary`. Offered only for an entity that can be operated; absent for a read-only entity, `unavailable`, `unknown` and while the connection is lost. Also the "Show all entities" switch of the toolbar. | `components/shadcn/switch/index.vue` |
| `ShadcnBadge` | The state text of a read-only entity (sensor value, `unavailable`) | default, secondary | Neutral; never carries a status colour. | `components/shadcn/badge/index.vue` |
| `ShadcnSkeleton` | Loading the first snapshot | default | Shown in place of room cards until the first complete state arrives. | `components/shadcn/skeleton/Skeleton.vue` |
| `ShadcnSonner` (Toaster) | The error of an action (section 6) | default | One toast per failed action, with the reason from Home Assistant. | `components/shadcn/sonner/Toaster.vue` |
| `ShadcnButton` | Every action that is not a switch (retry, expand all) | default, secondary, outline, ghost | Rules of haex-ui; one main action per view. | `components/shadcn/button/Button.vue` |
| `UiEntityTile` | One entity: name, state, and the control if it is operable | operable, read-only, unavailable | Operable: the whole tile toggles and shows `primary` when on. Read-only: no control. Unavailable, unknown or while the connection is lost: no control is offered; the state shows as a muted badge, and while the connection is lost the tile is dimmed. Any kind not yet known renders as read-only name plus state (spec FR-011). | `components/ui/entity-tile/index.vue` of `@haex-space/ui` |
| `UiRoomCard` | One room (or the derived "No room" section) with its tiles | room, no-room | Collapsible, expanded by default. The header shows the entity count. A room without entities is not shown. | `components/ui/room-card/index.vue` of `@haex-space/ui` |
| `ShadcnAlert` | Home Assistant connection, registry refresh, or secure sign-in problems | default, `warning` | Non-modal, stays until the cause is gone; a `warning` notice is not a component of its own. Section 6. | `components/shadcn/alert/index.vue` of `@haex-space/ui` |
| `ShadcnCollapsible` | Collapsing and expanding the content of a `UiRoomCard` | default | Keyboard operable; expanded by default in `UiRoomCard`. | `components/shadcn/collapsible/` of `@haex-space/ui` |

Raw elements that must not appear outside the shared components: `<button>`, `<input>`, `<select>`, `<textarea>`,
because the haex-ui components above and in its `DESIGN.md` exist.

**Missing building blocks, to be added first, then used** (not built locally in a page):
- `ShadcnCollapsible`: haex-ui has no Collapsible or Accordion. Added to haex-ui, with a line in its `DESIGN.md`.
- `ShadcnAlert`: haex-ui has only `alert-dialog`, which is modal. A non-modal alert with a `warning` variant is added to haex-ui, with a line in its `DESIGN.md`.
- `UiEntityTile`, `UiRoomCard`: presentation components for the recurring tile and room card, added to haex-ui, with lines in its `DESIGN.md`.

Each of these lands in haex-ui, a new commit there, and a new pinned reference in haexhub, before a page of haexhub uses it.

**A missing building block is added to the shared components and to this table
first, then used.** It is not built locally in a page.

## 5. Layouts

| Layout | Use it for | Regions | Path |
| ------ | ---------- | ------- | ---- |
| `DashboardView` | The room dashboard of haexhub | banner (top when the connection is lost or data is refreshing), toolbar (the "Show all entities" `ShadcnSwitch`, off on open), content (a grid of `UiRoomCard`) | `app/components/dashboard/DashboardView.vue` |
| Standalone shell | haexhub's page frame: sign-in and the frame around `DashboardView` | header (holds the link to the Home Assistant interface, spec FR-017), content | `app/layouts/default.vue` |

`DashboardView` has no header, sidebar or frame of its own; the standalone shell adds them. This layout belongs to
haexhub only. A later haex-vault app is a separate interface with its own layouts, documented where that interface
lives; it shares haex-ui, not these layouts.

Room cards sit in a grid that becomes one column on a narrow screen (spec SC-008: usable at 360 px width without sideways
scrolling). The number of columns follows the width through the breakpoints of haex-ui, not through a width set in
haexhub. Spacing and radius use the steps of haex-ui.

A page uses one of these layouts and defines no outer structure of its own.

## 6. Interaction and feedback

- **Success**: the changed state. After an action the tile shows the state that Home Assistant confirms, not the state the
  user asked for (spec FR-010). There is no success toast.
- **Error of an action**: a toast (`ShadcnSonner`) with the reason Home Assistant gave. The tile keeps showing the real
  state. The user retries by using the control again; there is no inline error and no retry button.
- **Connection or registry refresh problem**: `ShadcnAlert` in its `warning` variant shows the connection state or a
  registry refresh failure. While data may be stale, tiles are dimmed and controls are disabled (spec FR-012). Once
  the connection and the current data are restored, the banner disappears and controls return by themselves (spec
  FR-013); the user does nothing.
- **Sign-in**: one `ShadcnButton` starts the sign-in at Home Assistant's own login page, so haexhub has no input form and no
  wrong-input state. If Home Assistant cannot be reached or the browser is not in a secure context, `ShadcnAlert` in its
  `warning` variant explains the problem.
- **Loading and empty**: `ShadcnSkeleton` room cards until the first complete state arrives. When no entities are
  visible, one line of text says so; there is no empty room card.
- **Destructive action**: none in v1. haexhub removes nothing from Home Assistant.
- **Keyboard and focus**: every tile's control can be reached and operated with the keyboard; the collapse control of a
  room card too. The focus ring is `primary` (rule of haex-ui).

## 7. Do and don't

- Do: show `primary` for "on" and nothing else, so on/off can be read at a glance.
- Do: let a tile show the state Home Assistant reports, including `unavailable` and `unknown`.
- Do: dim and disable states and controls while the connection is lost.
- Don't: give an entity kind its own colour (no yellow lights, no blue thermostats).
- Don't: show an unavailable device with `warning` or `destructive`.
- Don't: build the room card, the tile or the banner inside a page; they are components.
- Don't: add a header, sidebar or branding to `DashboardView`; the standalone shell owns the frame.

## 8. Exceptions

None. (A place that must hold its own colours is declared in `design-check.config.json`, as haex-ui describes.)

## 9. Checks

`pnpm check:design` runs the design check of haex-ui (colour literals, palette classes, arbitrary colours, old neutral
classes) over `app/`, `public/` and `docker/`; `design-check.config.json` at the root configures it and names the theme
file of the installed layer. It must report no finding. The rule "a tile never shows a status colour for an entity
state" is held by the component tests of `UiEntityTile` in haex-ui and by `tests/component/DashboardView.test.ts`.
