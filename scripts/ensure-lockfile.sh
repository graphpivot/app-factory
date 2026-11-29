#!/bin/sh
# Resolve only a missing lockfile. Never repair an existing lockfile implicitly.
set -eu
case "${REQUIRE_LOCKFILE:-0}" in
  0|1) ;;
  *) echo 'REQUIRE_LOCKFILE muss 0 oder 1 sein.' >&2; exit 1 ;;
esac
if [ -f package-lock.json ]; then
  echo 'Vorhandenes package-lock.json wird verwendet.'
  exit 0
fi
if [ "${REQUIRE_LOCKFILE:-0}" = 1 ]; then
  echo 'STOP: package-lock.json fehlt. Geprüftes Lockfile ins Repository einchecken.' >&2
  exit 1
fi
echo 'WARNUNG: Erstinstallation ohne Lockfile; Auflösung im Build, nicht reproduzierbar aus Git allein.' >&2
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
test -s package-lock.json
