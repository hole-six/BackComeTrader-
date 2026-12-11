#!/usr/bin/env bash
# Render the Telegram welcome banner (1280x720) with headless Chrome: bash devtools/tg-welcome/render.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
C="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
"$C" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 \
  --window-size=1280,720 --virtual-time-budget=3000 --screenshot="$(cygpath -w "$PWD/assets/img/brand/tg-welcome.png")" \
  "file:///$(cygpath -m "$PWD/devtools/tg-welcome/banner.html")"
