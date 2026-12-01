#!/bin/sh
# Run ONLY on a disposable CI/development Docker host, never a production stack.
set -eu
cd "$(dirname "$0")/.."
[ "${CONFIRM_DISPOSABLE_DOCKER:-}" = YES ] || { echo 'Set CONFIRM_DISPOSABLE_DOCKER=YES on a disposable Docker host.' >&2; exit 1; }
# Prevent inherited operator credentials from entering the smoke stack.
unset DATABASE_URL POSTGRES_PASSWORD APP_ORIGIN PREVIEW_ORIGIN ADMIN_USERNAME ADMIN_PASSWORD SESSION_SECRET PREVIEW_SECRET AI_API_KEY AI_MODEL AI_BASE_URL AI_MODEL_CONCEPT AI_MODEL_ARCHITECTURE AI_MODEL_CODING AI_MODEL_TEST AI_MODEL_DOCS AI_MAX_COMPLETION_TOKENS RUNNER_URL RUNNER_TOKEN GITHUB_TOKEN GITLAB_TOKEN REMOTE_REPOSITORIES TRUSTED_PROXY_CIDRS
umask 077
work=$(mktemp -d)
project="factorysmoke-$(date +%s)-$$"
created_network=no
compose() { docker compose -p "$project" -f docker-compose.yml --env-file "$work/smoke.env" "$@"; }
cleanup() {
  compose down -v --remove-orphans >/dev/null 2>&1 || true
  if [ "$created_network" = yes ]; then docker network rm dokploy-network >/dev/null 2>&1 || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
cat > "$work/smoke.env" <<'ENV'
APP_ORIGIN=https://factory.example.com
PREVIEW_ORIGIN=https://preview.example.net
POSTGRES_PASSWORD=disposable-ci-db-password
ADMIN_USERNAME=smoke
ADMIN_PASSWORD=disposable-smoke-password
SESSION_SECRET=disposable-ci-session-secret-0123456789
PREVIEW_SECRET=disposable-ci-preview-secret-0123456789
ENV
if ! docker network inspect dokploy-network >/dev/null 2>&1; then
  docker network create dokploy-network >/dev/null
  created_network=yes
fi
compose config --quiet
if ! compose up -d --build; then
  compose ps -a
  compose logs --no-color --tail=50 postgres migrate api worker preview
  exit 1
fi
compose ps -a
# Migration exited 0; long-running services must report healthy.
for service in postgres api worker preview; do
  id=$(compose ps -q "$service")
  [ -n "$id" ] || { echo "Missing $service" >&2; exit 1; }
  ready=no
  for attempt in $(seq 1 60); do
    state=$(docker inspect --format '{{.State.Health.Status}}' "$id")
    if [ "$state" = healthy ]; then ready=yes; break; fi
    sleep 2
  done
  if [ "$ready" != yes ]; then compose logs --tail=50 "$service"; exit 1; fi
done
migration=$(compose ps -a -q migrate)
[ "$(docker inspect --format '{{.State.Status}}:{{.State.ExitCode}}' "$migration")" = exited:0 ]
# Exercise the actual containerized HTTP API and service-to-service networking.
compose exec -T api node --input-type=module - <<'JS'
import assert from 'node:assert/strict';
const base = 'http://127.0.0.1:3000';
assert.equal((await fetch(base + '/health/ready')).status, 200);
assert.equal((await fetch('http://preview:3001/health/ready')).status, 200);
assert.equal((await fetch(base + '/')).status, 200);
const login = await fetch(base + '/api/login', {method:'POST', headers:{Origin:'https://factory.example.com','Content-Type':'application/json'}, body:JSON.stringify({username:'smoke',password:'disposable-smoke-password'})});
assert.equal(login.status, 200);
const cookie = login.headers.get('set-cookie').split(';')[0];
const headers = {Origin:'https://factory.example.com','Content-Type':'application/json',Cookie:cookie};
const result = await fetch(base + '/api/projects', {method:'POST',headers,body:JSON.stringify({name:'Compose smoke',mode:'modify',requirements:'Wert anzeigen',html:Buffer.from('<p>42</p>').toString('base64')})});
assert.equal(result.status, 201);
const project = await result.json();
assert.equal(await (await fetch(base + '/api/projects/' + project.id + '/original',{headers})).text(), '<p>42</p>');
console.log('Compose HTTP, preview, DB and Git workspace smoke passed');
JS
# Verify private services are not attached to the external Traefik network.
for service in postgres migrate worker; do
  id=$(compose ps -a -q "$service")
  if docker inspect --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$id" | grep -qw dokploy-network; then
    echo "$service unexpectedly attached to dokploy-network" >&2; exit 1
  fi
done
printf '%s\n' 'Compose smoke passed (no Traefik, live KI or external Runner tested).'
