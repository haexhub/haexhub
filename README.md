# haexhub

A web interface for [Home Assistant](https://www.home-assistant.io/): the home by room, with lights and switches
you can operate. Home Assistant stays as it is and keeps running as the backend; haexhub is a separate web page next
to it that talks to Home Assistant through its WebSocket API. It is built with Nuxt and Vue on top of haex-ui
(`@haex-space/ui`).

## Run it

You need Docker with Compose.

```sh
docker compose up -d
```

This starts two containers:

| Address | What |
| ------- | ---- |
| `http://<host>:8123` | Home Assistant, unchanged |
| `http://<host>:8124` | haexhub |

**First run.** On a new machine Home Assistant asks you to create your account at port 8123. Do that first. Then open
port 8124 and sign in with the same account: the button takes you to the Home Assistant login page and back. After that
the browser keeps you signed in.

Your Home Assistant data is kept in the volume `homeassistant_config`. `docker compose down` and `up` keep it, and so
does replacing only the haexhub image (`docker compose up -d --build haexhub`).

**Secure sign-in.** The Home Assistant client uses PKCE only in a browser secure context. `localhost` works over HTTP;
for access from other devices, serve haexhub and Home Assistant over HTTPS (for example, through a trusted TLS reverse
proxy). The sign-in button reports when the page is opened over an insecure LAN connection.

### Settings

All are optional; set them in the environment or in an `.env` file next to `compose.yaml`.

| Variable | Default | Meaning |
| -------- | ------- | ------- |
| `TZ` | `UTC` | Time zone of Home Assistant |
| `HAEXHUB_PORT` | `8124` | Port of haexhub on the host |
| `HAEXHUB_HA_URL` | empty | The address of Home Assistant as your browser reaches it, for example `http://homeassistant.local:8123`. Empty means the host name of the haexhub page with port 8123. Use a DNS hostname (or `127.0.0.1` for local development); other IP literals are not supported by the CSP policy. |

## What you see

- Rooms (Home Assistant areas) as cards, each with its entities; entities without a room are under "No room".
- Lights and switches have a switch; every other entity shows its state.
- Diagnostic, configuration and hidden entities are left out. "Show all entities" shows them; it is off every time the
  page opens.
- Changes in Home Assistant, such as a light switched on at the wall or an area renamed, appear without a reload.
- When the connection to Home Assistant is lost or current data is being refreshed, a warning appears, the states are
  dimmed and nothing can be operated until current data is available.

The page follows the language of the browser (English or German).

## Develop

The Nix dev shell (`nix develop`, or direnv) provides Node.js 22 and pnpm.

```sh
pnpm install
pnpm dev               # the page on http://localhost:3000; set the Home Assistant address in public/config.json
pnpm test              # unit, contract and component tests (no network)
pnpm check:design      # colours only through the tokens of haex-ui
docker compose up -d   # then: pnpm test:e2e
```

The end-to-end tests (`pnpm test:e2e`) need the compose stack and a throwaway Home Assistant volume. Setup uses the
fixed usernames `admin` and `viewer` with one shared password; `HAEXHUB_E2E_PASSWORD` supplies that password, not a
username. Existing test accounts must therefore be named `admin` and `viewer`. The tests persistently change entity assignments,
add 200 helpers, write `demo:` to `configuration.yaml`, and restart Home Assistant. The generated password is kept in
the ignored `.e2e/` directory so it survives Playwright cleanup between runs. One test stops and restarts Home
Assistant, and another runs `docker compose down` and `up`.

Specs, plan and tasks are in `specs/001-ha-room-dashboard/`; the design rules are in `DESIGN.md`.
