# Contract: Home Assistant interfaces used by haexhub

haexhub only consumes interfaces that Home Assistant provides. It adds none and changes none (spec FR-014). Everything goes over the WebSocket API; the REST API (`/api/...`) is not used; the only HTTP calls are the `/auth` endpoints of the sign-in (research R6).

| Purpose | Interface | Direction | Notes |
| ------- | --------- | --------- | ----- |
| Sign in | `GET <ha>/auth/authorize` with `client_id`, `redirect_uri`, `state`, `code_challenge`, `code_challenge_method=S256` | browser → HA | Requires a secure browser context (HTTPS, or localhost); haexhub blocks sign-in on an insecure LAN origin rather than falling back without PKCE. `client_id` is the haexhub origin; `redirect_uri` has the same host and port. |
| Get tokens | `POST <ha>/auth/token`, form-encoded, grant `authorization_code` or `refresh_token` | browser → HA | Done by the library. Cross-origin acceptance is verified (Q2). |
| Authenticate the socket | WebSocket `<ha>/api/websocket`: `auth_required` → `auth` with `access_token` → `auth_ok` / `auth_invalid` | both | `auth_invalid` means the session is gone: sign out (data-model Session). |
| States | `subscribe_entities` | haexhub → HA, then events `a` / `c` / `r` | Through the library. |
| Entities of the registry | `config/entity_registry/list_for_display` | haexhub → HA | Request after connect and after each reconnect, and on `entity_registry_updated`. |
| Areas | `config/area_registry/list` | haexhub → HA | Same triggers, with `area_registry_updated`. |
| Devices | `config/device_registry/list` | haexhub → HA | Same triggers, with `device_registry_updated`. |
| Registry change events | `subscribe_events` with `event_type` `area_registry_updated`, `device_registry_updated`, `entity_registry_updated` | haexhub → HA | Allowed for non-administrators: verified (Q3). |
| Operate an entity | `call_service` with `domain` (`light` or `switch`), `service` `toggle`, `target.entity_id` | haexhub → HA | The result is not used to update the display; the state event is (spec FR-010). |

## Errors haexhub handles

| Situation | Behaviour |
| --------- | --------- |
| `auth_invalid`, or a refresh that fails | Clear tokens, session `signed-out`, show the sign-in screen. |
| Socket closes | Connection `reconnecting`, dashboard shows the warning alert and dims states; the library reconnects; on `ready` refetch the registry lists. |
| `call_service` returns an error | A toast with the reason HA gave. The tile keeps the state HA reports. |
| The HA address cannot be reached at the first connect | The sign-in screen stays and shows the alert with the address that was tried. |
| A registry request fails | The dashboard keeps the last good lists, shows the warning alert, and retries on the next reconnect. |

## Contract tests

A fake implementing the small `HaClient` interface (see plan, source layout) replays recorded message sequences: initial load, a state change, a registry rename, a disconnect and reconnect, a rejected service call, an invalid token. Tests live in `tests/contract/`.
