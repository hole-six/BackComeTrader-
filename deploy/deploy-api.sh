#!/usr/bin/env bash
# Deploy the BackComTrader API (server/) to the VPS. Run from the project root in Git Bash:
#
#   bash deploy/deploy-api.sh                 # node (if missing) + code + deps + service + nginx swap
#   bash deploy/deploy-api.sh --no-nginx      # skip the nginx step
#   NODE_VERSION=v24.15.0 bash deploy/deploy-api.sh
#
# What it does on the VPS (as root, key auth only, same key as deploy/deploy.sh):
#   1. Node 24 in /opt/node24 if missing: official nodejs.org tarball, SHA-256 verified against SHASUMS256.txt,
#      unpacked to /opt/node-<ver>-linux-<arch> and symlinked to /opt/node24. The system Node 18 is never touched.
#   2. rsync server/ -> /var/www/backcomtrader/api (no node_modules, data, .env, tests), owner root:deploy, read-only
#      for the service user. Falls back to tar over ssh when rsync is not installed locally.
#   3. npm ci --omit=dev with /opt/node24 (PATH pinned to /opt/node24/bin).
#   4. Installs deploy/backcomtrader-api.service (ExecStart=/opt/node24/bin/node), restarts it, waits for /api/health.
#   5. Swaps the nginx `location /api/ { return 501 … }` stub for deploy/nginx-api.snippet.conf (markers make it
#      idempotent), runs `nginx -t` first and restores the backup if the test fails, then reloads nginx.
# Secrets are not shipped: /etc/backcomtrader/api.env is written on the server by `setup.mjs` (see docs/BACKEND.md).
set -euo pipefail

HOST="${DEPLOY_HOST:-root@14.225.255.110}"
KEY="${DEPLOY_KEY:-$HOME/.ssh/backcomtrader_deploy}"
SSH_OPTS=(-i "$KEY" -o BatchMode=yes -o ConnectTimeout=20)
NODE_VERSION="${NODE_VERSION:-v24.15.0}"
API_DIR=/var/www/backcomtrader/api
SITE_CONF="${SITE_CONF:-/etc/nginx/sites-available/backcomtrader.vn}"
DO_NGINX=1
for a in "$@"; do
  case "$a" in
    --no-nginx) DO_NGINX=0 ;;
    *) echo "unknown option: $a"; exit 2 ;;
  esac
done

cd "$(dirname "$0")/.."
[ -f server/index.mjs ] || { echo "run from the project root (server/index.mjs not found)"; exit 1; }
[ -f server/package-lock.json ] || { echo "server/package-lock.json missing (npm ci needs it)"; exit 1; }
case "$NODE_VERSION" in v24.*) ;; *) echo "NODE_VERSION must be a v24.x release (got $NODE_VERSION)"; exit 1 ;; esac

ssh_run() { ssh "${SSH_OPTS[@]}" "$HOST" "$@"; }

# API_DEPLOY_GUARD: never ship uncommitted or stale server code (several agents share this tree). FORCE=1 overrides.
if [ "${FORCE:-0}" != 1 ]; then
  git fetch -q origin main 2>/dev/null || true
  if ! git diff --quiet HEAD -- server || [ -n "$(git ls-files --others --exclude-standard server)" ]; then echo "✗ server/ has uncommitted changes: commit them first (or FORCE=1)"; exit 1; fi
  if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main 2>/dev/null)" ] && ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then echo "✗ HEAD is behind origin/main: pull first so you do not roll back others (or FORCE=1)"; exit 1; fi
fi

echo "→ [1/5] Node $NODE_VERSION in /opt/node24 (only if missing)"
ssh_run "NODE_VERSION='$NODE_VERSION' bash -s" <<'REMOTE'
set -euo pipefail
if [ -x /opt/node24/bin/node ] && /opt/node24/bin/node -v | grep -q '^v24\.'; then
  echo "   /opt/node24 already has $(/opt/node24/bin/node -v); keeping it"
  exit 0
fi
case "$(uname -m)" in
  x86_64) ARCH=x64 ;;
  aarch64|arm64) ARCH=arm64 ;;
  *) echo "unsupported architecture $(uname -m)"; exit 1 ;;
esac
NAME="node-${NODE_VERSION}-linux-${ARCH}"
BASE="https://nodejs.org/dist/${NODE_VERSION}"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"
curl -fsSLO "${BASE}/${NAME}.tar.xz"
curl -fsSLO "${BASE}/SHASUMS256.txt"
grep " ${NAME}.tar.xz\$" SHASUMS256.txt > expected.txt || { echo "no checksum line for ${NAME}.tar.xz"; exit 1; }
sha256sum -c expected.txt          # aborts (set -e) on a mismatch
tar -xJf "${NAME}.tar.xz"
rm -rf "/opt/${NAME}"
mv "${NAME}" "/opt/${NAME}"
ln -sfn "/opt/${NAME}" /opt/node24
/opt/node24/bin/node -e 'require("node:sqlite"); console.log("   installed", process.version, "(node:sqlite ok)")'
REMOTE

echo "→ [2/5] code -> $HOST:$API_DIR"
ssh_run "mkdir -p '$API_DIR' && (id deploy >/dev/null 2>&1 || useradd --system --home /var/www/backcomtrader --shell /usr/sbin/nologin deploy)"
EXCLUDES=(--exclude node_modules/ --exclude data/ --exclude .env --exclude '.env.*' --exclude test/ --exclude '*.db' --exclude '*.db-wal' --exclude '*.db-shm')
if command -v rsync >/dev/null 2>&1; then
  rsync -az --delete "${EXCLUDES[@]}" -e "ssh ${SSH_OPTS[*]}" server/ "$HOST:$API_DIR/"
else
  echo "   rsync not found locally: using tar over ssh (stale files removed first, node_modules kept)"
  ssh_run "cd '$API_DIR' && find . -mindepth 1 -maxdepth 1 ! -name node_modules -exec rm -rf {} +"
  tar -C server --exclude=node_modules --exclude=data --exclude=.env --exclude='.env.*' --exclude=test --exclude='*.db*' -czf - . | ssh_run "tar -xzf - -C '$API_DIR'"
fi

echo "→ [3/5] npm ci --omit=dev with /opt/node24"
ssh_run "set -e; cd '$API_DIR' && PATH=/opt/node24/bin:/usr/bin:/bin /opt/node24/bin/npm ci --omit=dev --no-audit --no-fund && chown -R root:deploy '$API_DIR' && find '$API_DIR' -type d -exec chmod 750 {} + && find '$API_DIR' -type f -exec chmod 640 {} +"

echo "→ [4/5] systemd unit + restart"
ssh_run "cat > /etc/systemd/system/backcomtrader-api.service" < deploy/backcomtrader-api.service
ssh_run "bash -s" <<'REMOTE'
set -euo pipefail
mkdir -p /etc/backcomtrader && chmod 750 /etc/backcomtrader
if [ ! -f /etc/backcomtrader/api.env ]; then
  echo "   WARNING: /etc/backcomtrader/api.env is missing. The API starts in degraded mode (random session secret,"
  echo "   no Google, no mail). Write it with: sudo /opt/node24/bin/node /var/www/backcomtrader/api/setup.mjs"
  install -m 600 -o root -g root /dev/null /etc/backcomtrader/api.env
  printf 'PORT=4700\nAPP_ORIGIN=https://backcomtrader.vn\nDB_PATH=/var/lib/backcomtrader/app.db\n' > /etc/backcomtrader/api.env
fi
chown root:root /etc/backcomtrader/api.env && chmod 600 /etc/backcomtrader/api.env
systemctl daemon-reload
systemctl enable backcomtrader-api >/dev/null
systemctl restart backcomtrader-api
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:4700/api/health >/dev/null 2>&1; then
    echo "   health: $(curl -fsS http://127.0.0.1:4700/api/health)"
    exit 0
  fi
  sleep 1
done
echo "   API did not become healthy; last log lines:"
journalctl -u backcomtrader-api -n 40 --no-pager || true
exit 1
REMOTE

if [ "$DO_NGINX" = 1 ]; then
  echo "→ [5/5] nginx: swap the /api/ 501 stub for deploy/nginx-api.snippet.conf"
  ssh_run "cat > /tmp/bct-nginx-api.snippet.conf" < deploy/nginx-api.snippet.conf
  ssh_run "SITE_CONF='$SITE_CONF' bash -s" <<'REMOTE'
set -euo pipefail
CONF="$(readlink -f "$SITE_CONF")"
[ -f "$CONF" ] || { echo "   $SITE_CONF not found"; exit 1; }
BACKUP="${CONF}.bak-$(date +%Y%m%d-%H%M%S)"
cp -p "$CONF" "$BACKUP"
SNIP=/tmp/bct-nginx-api.snippet.conf perl -0777 -i -pe '
  BEGIN { local $/; open my $f, "<", $ENV{SNIP} or die "snippet: $!"; $s = <$f>; close $f; $s =~ s/\s+\z//; $s =~ s/^/    /mg; }
  if (/# BCT-API-BEGIN.*?# BCT-API-END/s) {
    s/[ \t]*# BCT-API-BEGIN.*?# BCT-API-END/$s/s;
  } elsif (/location\s+\/api\/\s*\{\s*default_type\s+application\/json;\s*return\s+501\s+\x27[^\x27]*\x27;\s*\}/s) {
    s/[ \t]*(?:#[^\n]*no backend yet[^\n]*\n[ \t]*)?location\s+\/api\/\s*\{\s*default_type\s+application\/json;\s*return\s+501\s+\x27[^\x27]*\x27;\s*\}/$s/s;
  } else {
    die "neither the 501 stub nor the BCT-API markers were found in the site config\n";
  }
' "$CONF"
if nginx -t; then
  systemctl reload nginx
  echo "   nginx reloaded (backup: $BACKUP)"
else
  echo "   nginx -t failed: restoring $BACKUP"
  cp -p "$BACKUP" "$CONF"
  nginx -t && systemctl reload nginx || true
  exit 1
fi
rm -f /tmp/bct-nginx-api.snippet.conf
REMOTE
  echo "   public check: $(curl -fsS https://backcomtrader.vn/api/health 2>/dev/null || echo 'not reachable yet')"
else
  echo "→ [5/5] nginx step skipped (--no-nginx)"
fi

echo "✓ API deployed. Next (owner): sudo /opt/node24/bin/node $API_DIR/setup.mjs, then sudo systemctl restart backcomtrader-api"
echo "  Note: bash deploy/deploy.sh --nginx re-installs deploy/nginx-backcomtrader.vn.conf; keep that file's /api/ block in"
echo "  sync with deploy/nginx-api.snippet.conf, or re-run this script afterwards, or the 501 stub comes back."
