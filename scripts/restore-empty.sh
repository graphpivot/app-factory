#!/bin/sh
# Refuses nonempty destinations. Only for a separate empty staging Compose stack.
set -eu
backup=${1:?Usage: scripts/restore-empty.sh BACKUP_DIRECTORY}
[ "${CONFIRM_EMPTY_STAGING_RESTORE:-}" = YES ] || { echo 'Nur separate leere Staging-Umgebung: CONFIRM_EMPTY_STAGING_RESTORE=YES setzen.' >&2; exit 1; }
backup=$(cd "$backup" && pwd)
(cd "$backup" && sha256sum -c SHA256SUMS)
if docker compose ps --status running --services | grep -Eq '^(api|worker|preview)$'; then
  echo 'STOP: Anwendungsdienste müssen gestoppt sein.' >&2; exit 1
fi
count=$(docker compose exec -T postgres psql -U appfactory -d appfactory -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='public'")
[ "$count" = 0 ] || { echo 'STOP: Ziel-Datenbank nicht leer.' >&2; exit 1; }
empty=$(docker compose run --rm --no-deps -T --entrypoint sh api -c 'find /data -mindepth 1 -print -quit')
[ -z "$empty" ] || { echo 'STOP: Ziel-Volume nicht leer.' >&2; exit 1; }
# Only trusted backup from backup.sh. No overwrite of existing data.
docker compose exec -T postgres pg_restore -U appfactory -d appfactory --no-owner --no-acl --exit-on-error --single-transaction < "$backup/database.dump"
docker compose run --rm --no-deps -T --entrypoint tar api --no-same-owner --no-same-permissions -C /data -xf - < "$backup/project-data.tar"
echo 'Restore ausgeführt. Migration, Git/HTML-Hashes, Benutzerzugriff, Tests und Jobzustände praktisch prüfen.'
