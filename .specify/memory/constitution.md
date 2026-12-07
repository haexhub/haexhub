# haexhub Constitution

## Core Principles

### I. Home Assistant Stays Unchanged
haexhub MUST NOT modify Home Assistant: no patch of its code, no custom component installed into
it, no change to its configuration that haexhub needs in order to work. haexhub MUST talk to Home
Assistant only through the interfaces Home Assistant officially provides, and MUST NOT require a
replacement backend for Home Assistant data. A feature that cannot be built within these limits is
not built until the constitution is amended.

Rationale: Home Assistant is the backend the operator keeps. Staying within its public interfaces
keeps upgrades of Home Assistant independent of haexhub.

### II. Standalone Web Frontend
haexhub MUST run as a web frontend on its own, with Home Assistant as its only required peer.
Starting, using and testing haexhub MUST NOT require haex-vault or any other haex application.
Other haex interfaces (such as an app inside haex-vault) are separate products with their own
specs; haexhub MUST NOT be built as an embedded part of one.

Rationale: haexhub is delivered next to Home Assistant and must work wherever Home Assistant works.

### III. Shared Building Blocks Live in haex-ui
The interface MUST be built from haex-ui and the project's `DESIGN.md`. A UI building block that
another haex interface would also need MUST be created once in haex-ui and used from there; it MUST
NOT be written inside haexhub. A change to a shared building block MUST land in haex-ui, with its
`DESIGN.md` entry, before a haexhub page uses it.

Rationale: One building block, one place. The haex interfaces look alike and nothing is developed
twice.

### IV. Tests Come First (NON-NEGOTIABLE)
For every change in behaviour, the test that checks it MUST be written before the code it checks,
and MUST be seen to fail first. A change is complete only when its tests pass. Unit, component, and
contract tests MUST NOT use a real network; the Home Assistant connection is replaced at one explicit
boundary. End-to-end tests MAY run against a real Home Assistant, and MUST bring their own: one that
the test run starts itself, with its own storage, and removes when the run ends. They MUST NOT use a
Home Assistant that someone else runs or keeps. A test that cannot fail for a real regression does
not count.

Rationale: The dashboard shows live state from a system we do not control. Tests against a faked
boundary are the only repeatable proof that it behaves. A Home Assistant that the run owns shows the
points a fake cannot (sign-in, cross-origin access, the registries, the official images) and cannot
damage or depend on a system that is in use.

## Governance

- This constitution is amended only by a pull request that a person reviews and merges. An
  amendment MUST state which principle it changes and why.
- Versioning follows semantic versioning: MAJOR for removing or redefining a principle, MINOR for
  adding a principle or materially widening one, PATCH for wording that changes no meaning.
- Every plan MUST check itself against these principles, and every review MUST verify compliance.
  A conflict is resolved by changing the plan or by amending this constitution, never by a silent
  exception.
- This constitution is separate from, and independent of, the spaex constitution in
  `.spaex/constitution.md`. Neither is copied into the other, and a rule of one does not amend the
  other.

**Version**: 1.1.0 | **Ratified**: 2026-12-07 | **Last Amended**: 2026-12-07
