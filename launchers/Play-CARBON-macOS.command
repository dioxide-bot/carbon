#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"
URL="file://${DIR}/CARBON.html"

if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="${URL}" --window-size=1440,900
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="${URL}" --window-size=1440,900
else
  open "${DIR}/CARBON.html"
fi
