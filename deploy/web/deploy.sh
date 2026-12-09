#!/usr/bin/env bash
# Build the web app and publish it to app.beipoready.com.
#
# From your computer (copies the build to the VPS over SSH):
#   DEPLOY_HOST=user@your-vps-ip ./deploy/web/deploy.sh
#
# On the VPS itself (builds there and copies into the web folder):
#   ./deploy/web/deploy.sh --local
#
# Needs app/.env with the EXPO_PUBLIC_* values (the same file the phone build uses).
set -euo pipefail
cd "$(dirname "$0")/../.."

WEB_ROOT="${WEB_ROOT:-/var/www/app.beipoready.com}"

[ -f app/.env ] || { echo "app/.env is missing (copy app/.env.example and fill it in)"; exit 1; }

echo "▸ Installing packages"
(cd app && npm ci --no-audit --no-fund)

echo "▸ Building the web app"
(cd app && npm run build:web)
[ -f app/dist-web/index.html ] && [ -f app/dist-web/sw.js ] && [ -f app/dist-web/manifest.webmanifest ] || { echo "Build is incomplete"; exit 1; }

if [ "${1:-}" = "--local" ]; then
  echo "▸ Copying into $WEB_ROOT"
  mkdir -p "$WEB_ROOT"
  rsync -a --delete app/dist-web/ "$WEB_ROOT/"
else
  : "${DEPLOY_HOST:?Set DEPLOY_HOST=user@your-vps-ip, or run on the VPS with --local}"
  echo "▸ Uploading to $DEPLOY_HOST:$WEB_ROOT"
  rsync -az --delete app/dist-web/ "$DEPLOY_HOST:$WEB_ROOT/"
fi

echo "✓ Published. Open https://app.beipoready.com"
