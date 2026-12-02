#!/usr/bin/env bash
# Deploy dist/ to the VPS as an atomic release. Usage (from project root, Git Bash):
#   bash deploy/deploy.sh            # upload dist/ + switch release + reload nginx
#   bash deploy/deploy.sh --nginx    # also (re)install the nginx site config
# Uses key auth only (~/.ssh/backcomtrader_deploy). Keeps the last 3 releases.
set -euo pipefail
HOST=root@14.225.255.110
KEY="$HOME/.ssh/backcomtrader_deploy"
SSH="ssh -i $KEY -o BatchMode=yes -o ConnectTimeout=20 $HOST"
ROOT=/var/www/backcomtrader
REL=$(date +%Y%m%d-%H%M%S)
cd "$(dirname "$0")/.."

DIST="${BUILD_OUT:-dist}"
[ -d "$DIST/vi" ] || { echo "$DIST/ missing — run node build.mjs first"; exit 1; }

echo "→ uploading dist/ as release $REL"
$SSH "mkdir -p $ROOT/releases/$REL"
tar -C "$DIST" -czf - . | $SSH "tar -xzf - -C $ROOT/releases/$REL"
# root redirect: / → /vi
$SSH "[ -f $ROOT/releases/$REL/index.html ] || printf '%s' '<!doctype html><meta charset=utf-8><meta http-equiv=refresh content=\"0;url=/vi\"><link rel=canonical href=\"/vi\"><a href=\"/vi\">BackComTrader</a>' > $ROOT/releases/$REL/index.html"

if [ "${1:-}" = "--nginx" ]; then
  echo "→ installing nginx site"
  $SSH "cat > /etc/nginx/sites-available/trade.wavestore.id.vn" < deploy/nginx-trade.wavestore.id.vn.conf
  $SSH "ln -sfn /etc/nginx/sites-available/trade.wavestore.id.vn /etc/nginx/sites-enabled/trade.wavestore.id.vn"
fi

echo "→ switching release + reloading nginx"
$SSH "ln -sfn $ROOT/releases/$REL $ROOT/current && chown -R deploy:www-data $ROOT/releases/$REL && chmod -R u+rwX,g+rX,o+rX $ROOT/releases/$REL && nginx -t && systemctl reload nginx"
$SSH "cd $ROOT/releases && ls -1t | tail -n +4 | xargs -r rm -rf"
echo "✓ deployed $REL → https://trade.wavestore.id.vn"
