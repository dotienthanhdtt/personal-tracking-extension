#!/bin/sh
# Resilient Node resolver for macOS LaunchAgent across reboots & NVM upgrades.
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
HELPER_SCRIPT="${SCRIPT_DIR}/mac-focus-helper.mjs"

find_node() {
  if [ -n "${PREFERRED_NODE_BIN:-}" ] && [ -x "${PREFERRED_NODE_BIN}" ]; then
    printf '%s\n' "${PREFERRED_NODE_BIN}"
    return 0
  fi
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  if [ -d "${HOME}/.nvm/versions/node" ]; then
    latest_nvm="$(ls -1d "${HOME}"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -V | tail -n 1 || true)"
    if [ -n "$latest_nvm" ] && [ -x "$latest_nvm" ]; then
      printf '%s\n' "$latest_nvm"
      return 0
    fi
  fi
  command -v node 2>/dev/null || true
}

NODE_BIN="$(find_node)"
if [ -z "$NODE_BIN" ]; then
  echo "[run-local-helper] ERROR: Could not locate a usable node binary." >&2
  exit 1
fi

exec "$NODE_BIN" "$HELPER_SCRIPT"
