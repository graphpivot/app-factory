#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f package-lock.json ]; then
  echo 'STOP: package-lock.json fehlt. Auf vertrauenswürdigem Buildhost npm install --package-lock-only --ignore-scripts ausführen, prüfen und committen.' >&2
  exit 1
fi
npm ci --no-audit --no-fund
npm run build
npm test
if [ "${CHECK_DOCKER:-0}" = 1 ]; then
  docker compose config --quiet
  docker build -t app-factory:preflight .
fi
