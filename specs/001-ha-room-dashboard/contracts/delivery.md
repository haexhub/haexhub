# Contract: the delivery (compose)

The delivery is one `compose.yaml` at the repository root plus a `docker/` directory for the haexhub image.

## Services

| Service | Image | Network | Persistent data | Port |
| ------- | ----- | ------- | --------------- | ---- |
| `homeassistant` | `lscr.io/linuxserver/homeassistant`, pinned to a tag | host (as the existing Ansible role, so device discovery works) | named volume mounted at `/config` | 8123 (HA's own, on the host) |
| `haexhub` | built from `docker/Dockerfile` | default bridge | none | `${HAEXHUB_PORT:-8124}` → 8080 |

## Behaviour

| Requirement | How the delivery meets it |
| ----------- | ------------------------- |
| One command, no configuration files (FR-015, SC-005) | `docker compose up -d`; every variable has a default. |
| haexhub at its own address (FR-015) | Port `8124` by default, changeable with `HAEXHUB_PORT`. |
| HA unchanged and reachable at its usual address (FR-014, FR-017) | The official-style HA image, host network, port 8123, no change to its configuration. |
| Data survives restart and haexhub update (FR-016, SC-006) | Only the HA config volume holds data; `docker compose up -d --build --no-deps haexhub` replaces only the frontend. |
| Link from haexhub to HA (FR-017) | The header link points at `haUrl` (see runtime-config). |

## Variables

| Variable | Default | Meaning |
| -------- | ------- | ------- |
| `TZ` | `UTC` | Time zone of HA. |
| `HAEXHUB_PORT` | `8124` | Host port of haexhub. |
| `HAEXHUB_HA_URL` | empty | Passed to the haexhub container, see runtime-config. |

## First run

On a fresh machine HA shows its own onboarding at `http://<host>:8123`. The user creates the account there. Sign-in to haexhub at localhost works over HTTP. For access from other devices, put haexhub and Home Assistant behind trusted HTTPS endpoints so the browser can use PKCE and permit the token exchange.

## Image content

The haexhub image holds only the generated static files, an nginx configuration template with a content-security policy, and an entrypoint that writes `config.json` and computes the policy's `connect-src` from `HAEXHUB_HA_URL`. It runs without root privileges. It holds no secret.
