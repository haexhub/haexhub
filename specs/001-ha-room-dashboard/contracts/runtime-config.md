# Contract: haexhub runtime configuration

haexhub is a static single-page app, so its settings are read at start in the browser from `/config.json`, which the container writes from environment variables.

## `config.json`

```json
{ "haUrl": "http://homeassistant.local:8123" }
```

| Field | Type | Required | Meaning |
| ----- | ---- | -------- | ------- |
| `haUrl` | string, absolute `http(s)` URL without a path | no | The Home Assistant address the browser uses. When absent or empty, haexhub uses the page's protocol and hostname with port 8123. |

- A file that is missing, not valid JSON, or has an invalid `haUrl` is treated as absent and the default applies. The dashboard does not fail because of it.
- The value is not a secret. No token or password is ever written to this file.

## Container environment

| Variable | Default | Effect |
| -------- | ------- | ------ |
| `HAEXHUB_HA_URL` | empty | Written as `haUrl`. It also decides the `connect-src` of the content-security policy: that origin and its `ws`/`wss` twin when set; any host on port 8123 (`http`, `https`, `ws`, `wss`) when empty, which matches the default address. |

## Check

`tests/unit/` covers: absent file, invalid JSON, invalid URL, valid URL, trailing slash removal.
