#!/bin/sh
# Execute from the Dokploy Compose project directory, with maintenance mode already active.
set -eu
umask 077
out=${1:?Usage: scripts/backup.sh NEW_BACKUP_DIRECTORY}
if docker compose ps --status running --services | grep -Eq '^(api|worker|preview)$'; then
  echo 'STOP: api, worker und preview für koordinierte Sicherung zuerst beenden.' >&2; exit 1
fi
mkdir "$out"
out=$(cd "$out" && pwd)
docker compose exec -T postgres pg_dump -U appfactory -d appfactory -Fc --no-owner --no-acl > "$out/database.dump"
docker compose run --rm --no-deps -T --entrypoint tar api -C /data -cf - . > "$out/project-data.tar"
(cd "$out" && sha256sum database.dump project-data.tar > SHA256SUMS)
echo 'Backup erzeugt. Verschlüsselt extern speichern und Restore in separater Staging-Instanz testen.'
