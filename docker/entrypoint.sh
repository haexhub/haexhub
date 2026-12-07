#!/bin/sh
# Writes config.json from HAEXHUB_HA_URL and derives the connect-src of the content-security policy,
# then hands over to the nginx image's own entrypoint (specs/001-ha-room-dashboard/contracts/runtime-config.md).
#
# Only an absolute http(s) address without a path is accepted. Anything else is ignored with a warning, so
# that the value can neither break config.json nor widen the policy.
set -eu

WEB_ROOT="${HAEXHUB_WEB_ROOT:-/usr/share/nginx/html}"
NEXT_ENTRYPOINT="${HAEXHUB_NEXT_ENTRYPOINT:-/docker-entrypoint.sh}"

ha_url=""
requested="${HAEXHUB_HA_URL:-}"
if [ -n "$requested" ]; then
  candidate="${requested%/}"
  stray="$(printf '%s' "$candidate" | tr -d 'A-Za-z0-9.:/[]-')"
  if [ -z "$stray" ] && printf '%s' "$candidate" | grep -Eq '^https?://([A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])(:[0-9]{1,5})?$'; then
    ha_url="$candidate"
  else
    echo "haexhub: HAEXHUB_HA_URL is not an http(s) address without a path; ignoring it." >&2
  fi
fi

printf '{ "haUrl": "%s" }\n' "$ha_url" > "$WEB_ROOT/config.json"

if [ -n "$ha_url" ]; then
  case "$ha_url" in
    https://*) websocket="wss://${ha_url#https://}" ;;
    *) websocket="ws://${ha_url#http://}" ;;
  esac
  HAEXHUB_CSP_CONNECT="'self' $ha_url $websocket"
else
  HAEXHUB_CSP_CONNECT="'self' http://*:8123 https://*:8123 ws://*:8123 wss://*:8123"
fi
export HAEXHUB_CSP_CONNECT

exec "$NEXT_ENTRYPOINT" "$@"
