#!/usr/bin/env bash
DIR="$(cd "$(dirname "$0")" && pwd)"
URL="file://${DIR}/CARBON.html"

for bin in google-chrome chromium chromium-browser microsoft-edge brave-browser; do
  if command -v "$bin" >/dev/null 2>&1; then
    exec "$bin" --app="${URL}" --window-size=1440,900 >/dev/null 2>&1 &
    exit 0
  fi
done

xdg-open "${DIR}/CARBON.html" >/dev/null 2>&1 &
