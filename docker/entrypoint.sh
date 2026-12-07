#!/bin/sh
# Writes config.json from HAEXHUB_HA_URL and derives the connect-src of the content-security policy,
# the script-src of the policy, then hands over to the nginx image's own entrypoint (specs/001-ha-room-dashboard/contracts/runtime-config.md).
#
# Only an http(s) DNS hostname without a path is accepted (127.0.0.1 is allowed for local development).
# Anything else is ignored with a warning, so the value cannot break config.json or widen the policy.
set -eu

WEB_ROOT="${HAEXHUB_WEB_ROOT:-/usr/share/nginx/html}"
NEXT_ENTRYPOINT="${HAEXHUB_NEXT_ENTRYPOINT:-/docker-entrypoint.sh}"

ha_url=""
requested="${HAEXHUB_HA_URL:-}"
if [ -n "$requested" ]; then
  candidate="${requested%/}"
  if printf '%s' "$candidate" | grep -q '://'; then
    scheme="$(printf '%s' "${candidate%%://*}" | tr '[:upper:]' '[:lower:]')"
    candidate="$scheme://${candidate#*://}"
  fi
  stray="$(printf '%s' "$candidate" | tr -d 'A-Za-z0-9.:/[]-')"
  if [ -z "$stray" ] && printf '%s' "$candidate" | grep -Eq '^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$'; then
    authority="${candidate#*://}"
    port="${authority##*:}"
    host="$authority"
    case "$authority" in
      *:*)
        host="${authority%:*}"
        if [ "$port" -lt 1 ] || [ "$port" -gt 65535 ]; then
          candidate=""
        fi
        ;;
    esac
    case "$host" in
      127.0.0.1) ;;
      *[!0-9.]* )
        case "$host" in
          0[xX]*) candidate="" ;;
        esac
        ;;
      *) candidate="" ;;
    esac
  else
    candidate=""
  fi
  if [ -n "$candidate" ]; then
    ha_url="$candidate"
  else
    echo "haexhub: HAEXHUB_HA_URL must be an http(s) hostname without a path and with a valid port; use a DNS hostname instead of an IP literal. Ignoring it." >&2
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

# The page has inline scripts whose text changes with every build. The image build recorded their hashes; only
# well-formed sha256 tokens are taken over, so the file cannot widen the policy.
HASHES_FILE="${HAEXHUB_SCRIPT_HASHES_FILE:-/etc/haexhub/script-src-hashes}"
HAEXHUB_CSP_SCRIPT="'self'"
if [ -r "$HASHES_FILE" ]; then
  set -f
  for token in $(cat "$HASHES_FILE"); do
    if printf '%s' "$token" | grep -Eq "^'sha256-[A-Za-z0-9+/]+={0,2}'$"; then
      HAEXHUB_CSP_SCRIPT="$HAEXHUB_CSP_SCRIPT $token"
    fi
  done
  set +f
fi
export HAEXHUB_CSP_SCRIPT

exec "$NEXT_ENTRYPOINT" "$@"
