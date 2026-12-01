# AI App Factory 0.4.2 – Direktes Deployment aus GitHub mit Dokploy Compose

**Staging-Kandidat.** Diese Version verwendet eine einzige `docker-compose.yml` im Repository-Root. Dokploy verwaltet Domains und TLS; die Anwendung startet API/React, Worker, PostgreSQL, Migration und Preview. Der isolierte Browser-Runner bleibt separat. Die Konfiguration ist statisch geprüft; ein erfolgreicher GitHub-/Dokploy-Live-Test steht noch aus.

## API-Start scheitert an der Preview-Domain

Bei `Preview benötigt eine unabhängige HTTPS-Domain` oder `PREVIEW_ORIGIN und APP_ORIGIN brauchen getrennte HTTPS-Sites` beendet sich die API beim Start. Die Meldung `condition "service_healthy" of service "api" not met` bei `preview` folgt daraus.

1. Verwende für die Preview eine zweite Domain unter deiner Kontrolle. `factory.example.com` und `preview.example.com` teilen dieselbe Site. Mit `factory.example.com` und `preview.example.net` greift die beabsichtigte Trennung. Ersetze die Beispieldomains durch deine echten Domains.
2. Setze in **Environment** `PREVIEW_ORIGIN=https://<preview-domain>` ohne Pfad, Parameter oder Zugangsdaten. `APP_ORIGIN` enthält die HTTPS-Adresse des Studios. Richte den DNS-Eintrag für die Preview-Domain auf Dokploy ein.
3. Ordne unter **Domains** die Preview-Domain dem Dienst `preview` mit Port `3001` und HTTPS zu. Die Studio-Domain zeigt auf `api:3000`. Speichere die Änderungen und starte ein Redeploy im bestehenden Compose-Projekt.
4. Rufe auf beiden Domains `/health/ready` auf. Beide Antworten sollen HTTP 200 und `{"ok":true}` liefern. Bei erneutem Fehler zuerst die API-Containerlogs prüfen. Läuft die API mit Readiness-Status 503, nennen die API-Logs den fehlgeschlagenen DB- oder Volumetest.

## 1. Repository vorbereiten (kein GitHub-Workflow und keine lokale npm-Installation erforderlich)

1. Lege ein **privates GitHub-Repository** für die Plattform an, z. B. `ai-app-factory`.
2. Entpacke das ZIP. Lade den **Inhalt** des Ordners `ai-app-factory/` in den Repository-Root (nicht als zusätzlichen Unterordner). Versteckte Dateien wie `.env.example`, `.dockerignore`, `.gitignore` und optional `.github/workflows/` mit übernehmen. Mit Git CLI oder GitHub Desktop ist das zuverlässiger als ein Browser-Upload. Keine `.env` oder Secrets committen. Beim Update von 0.4.1 die entfernte Datei `.github/workflows/prepare-dokploy.yml` auch im Repository löschen.
3. Nutze direkt den Branch `main` in Dokploy. Kein Prepare Workflow, kein zusätzlicher Branch. Auto Deploy bis zur Abnahme deaktiviert lassen.

### Was der Build automatisch erledigt

`docker-compose.yml` referenziert für api, worker, migrate und preview dasselbe Dockerfile. In der Build-Phase werden Git und CA-Zertifikate installiert. `scripts/ensure-lockfile.sh` verwendet ein vorhandenes Lockfile unverändert oder löst bei fehlendem Lockfile einmalig die Abhängigkeiten in dieser Build-Ausführung auf (ohne npm-Lifecycle-Skripte bei der Lockfile-Erzeugung). Anschließend erfolgen `npm ci`, vollständiger TypeScript-/React-Build, Node-Tests und Entfernen der Dev-Abhängigkeiten. Jeder Fehler beendet den Build; ein fehlerhaftes vorhandenes Lockfile wird nicht automatisch ersetzt. Der Server benötigt Internetzugang für Basisimages, Debian-Pakete und npm-Registry. Ein fehlendes Lockfile wird nur im Image erzeugt, nicht in GitHub zurückgeschrieben. Docker-Caching kann Build-Schritte wiederverwenden.

### Reproduzierbarkeit und optionaler Integrationstest

Das korrigierte ZIP enthält `package-lock.json`. Übernimm die Datei zusammen mit `package.json` in denselben Git-Commit und setze in Dokploy `REQUIRE_LOCKFILE=1`. Dieser Build-Parameter wird an alle vier App-Image-Builds weitergereicht und stoppt einen Build ohne Lockfile. `REQUIRE_LOCKFILE=0` erlaubt die erstmalige Auflösung für einen Staging-Checkout ohne Lockfile.

Optional: GitHub → Actions → **Verify platform (optional)** → Run workflow. Der Workflow läuft außerdem bei Pull Requests, führt Build und Node-Tests sowie einen Wegwerf-Compose-Smoke mit PostgreSQL, Migration, Worker, Preview, Login und Projektanlage aus. Er veröffentlicht bei Erfolg das Artefakt `verified-package-lock`, erzeugt jedoch keinen Branch und löst kein Deployment aus. Das Lockfile zum geprüften Quellstand committen, prüfen und erneut im strikten Modus bauen. Alternativ lokal mit Node.js 26 und Docker:

```bash
npm install --package-lock-only --ignore-scripts
sh scripts/preflight.sh
# Nur auf einer Wegwerf-Docker-Umgebung, niemals auf Produktionsserver:
CONFIRM_DISPOSABLE_DOCKER=YES REQUIRE_LOCKFILE=1 sh scripts/compose-smoke.sh
git add package-lock.json
git commit -m "Lock verified dependencies"
git push
```

Das im Docker-Build verwendete Lockfile bleibt auch im fertigen Image unter `/app/package-lock.json` verfügbar, etwa für einen Export über `docker compose cp api:/app/package-lock.json ./package-lock.json` im richtigen Compose-Projektkontext. Auch ein exportiertes Lockfile vor dem Commit prüfen und einen neuen strikten Build aller Dienste durchführen. Die integrierten Node-Tests ersetzen nicht die echte PostgreSQL-/Browser-/KI-/Sicherheitsabnahme.

## 2. Compose Service in Dokploy anlegen

Voraussetzung: funktionsfähige Dokploy-Installation mit Traefik und dem vorhandenen externen Docker-Netz `dokploy-network`. GitHub-Quelle in Dokploy verbinden und Repository-Zugriff gewähren. Das Projekt selbst benötigt dafür keine GITHUB_TOKEN-Variable: diese ist nur für die späteren Zielprojekte der App Factory.

| Einstellung | Wert |
|---|---|
| Projekt | AI App Factory |
| Service-Typ | Compose / Docker Compose (nicht Docker Stack) |
| Source / Provider | GitHub |
| Repository | dein privates Plattform-Repository |
| Branch | `main` (oder gewünschter geprüfter Branch) |
| Compose Path | `./docker-compose.yml` |
| Build-/Startbefehl | Standard belassen |
| Auto Deploy | zunächst aus |

Speichern. Je nach Dokploy-Version heißen die Tabs leicht anders. Docker Compose benötigt keine manuell veröffentlichten Host-Ports, keinen eigenen Nginx und keine hardcodierten Domain-Router-Labels.

## 3. Environment (Dokploy → Environment)

Werte kopieren und Platzhalter ersetzen. Für POSTGRES_PASSWORD, SESSION_SECRET und PREVIEW_SECRET **jeweils unterschiedliche** starke Zufallswerte verwenden. Beispielbefehl: `openssl rand -hex 32` (für jede Variable erneut ausführen). Werte sicher speichern; nicht in Chat, Screenshots oder Git veröffentlichen.

```dotenv
APP_ORIGIN=https://factory.example.com
PREVIEW_ORIGIN=https://preview.example.net
POSTGRES_PASSWORD=CHANGE_ME
ADMIN_USERNAME=admin
ADMIN_PASSWORD=CHANGE_ME_MINIMUM_16_CHARACTERS
SESSION_SECRET=CHANGE_ME_RANDOM_64_HEX
PREVIEW_SECRET=CHANGE_ME_RANDOM_64_HEX
AI_API_KEY=
AI_MODEL=
RUNNER_URL=
RUNNER_TOKEN=
REQUIRE_LOCKFILE=1
```

APP_ORIGIN und PREVIEW_ORIGIN exakt an die HTTPS-Domains aus Abschnitt 4 anpassen, ohne Pfad. Die Vorschau braucht eine unabhängige registrierbare Domain (nicht `preview.example.com`, wenn `factory.example.com` genutzt wird). Die konservative Prüfung im Code vergleicht die letzten beiden Domainlabels; `example.com`/`example.net` sind Platzhalter, keine echten Domains für deine Installation.

Bei neuer Installation wird DATABASE_URL aus `POSTGRES_PASSWORD` abgeleitet. Verwende dafür hexadezimale, URL-sichere Zeichen. Für bereits vorhandene Datenbanken oder Sonderzeichen-Passwörter optional `DATABASE_URL=postgresql://appfactory:<URL-kodiertes-Passwort>@postgres:5432/appfactory` ausdrücklich setzen. Ein Passwortwechsel in Environment allein ändert NICHT das Passwort einer bereits initialisierten PostgreSQL-Datenbank. Bestehende Zugangsdaten beibehalten bzw. koordiniert ändern.

Weitere Variablen (alle in `.env.example` dokumentiert): `AI_BASE_URL` und rollenbezogene Modelle, `AI_MAX_COMPLETION_TOKENS`, `GITHUB_TOKEN`, `GITLAB_TOKEN`, `REMOTE_REPOSITORIES`, `TRUSTED_PROXY_CIDRS`. Ohne KI- und Runner-Variablen kann die Oberfläche für die Infrastrukturprüfung starten, Entwicklung und Browser-Tests sind aber nicht vollständig einsatzfähig. Vertrauenswürdige Proxy-CIDRs nur nach tatsächlicher Netzwerkprüfung setzen; keine pauschale Freigabe.

## 4. Domains in Dokploy anlegen

DNS-A-/AAAA-Einträge (AAAA nur bei tatsächlich erreichbarem IPv6) auf den Dokploy-Server setzen. In der Compose-Anwendung → Domains → Add Domain:

| Host (Beispiel) | Service Name | Container Port | Path | HTTPS |
|---|---|---:|---|---|
| factory.example.com | api | 3000 | / | Let's Encrypt |
| preview.example.net | preview | 3001 | / | Let's Encrypt |

Ersetze die Hosts durch deine echten Domains. Kein TLS im Node-Container nötig; Traefik terminiert HTTPS. Keine Domains für `postgres`, `migrate`, `worker`. Nach Domainänderungen Compose neu deployen. Die Vorschau-Rootseite `/` liefert absichtlich 404; `/health/ready` ist der öffentliche, informationsarme Healthcheck. Die echte Vorschau wird nur über signierte zeitlich begrenzte URLs im Studio geöffnet.

### Netzwerkprüfung vor Deploy

`docker-compose.yml` verwendet drei Netze: `backend` (intern), `worker_egress` (ausgehend) und das externe `dokploy-network` (Traefik). Die Datei enthält nur das Netzwerk-Auswahllabel für Traefik bei API/Preview, keine Host-/TLS-Router. In Dokploy **Preview Compose** und ggf. Networks prüfen:

| Service | Netze |
|---|---|
| postgres, migrate | backend |
| api | backend + dokploy-network |
| worker | backend + worker_egress |
| preview | dokploy-network |

Neuere Dokploy-Versionen können automatisch das gemeinsame Netz zu weiteren Services hinzufügen. Diese Anbindung für postgres, migrate und worker im Netzwerkmanagement entfernen und die angegebenen privaten Netze erhalten. Die ältere Option Isolated Deployments nicht zusätzlich aktivieren, da die Datei explizite Netze nutzt; seit Dokploy 0.30 ist sie ohnehin als veraltet beschrieben. Falls deine Version die Compose-Netze abweichend umschreibt, nicht blind deployen: generierte Compose-Vorschau kontrollieren und Networking korrigieren. Ein freigegebenes gemeinsames Proxy-Netz ist keine vollständige Mandantentrennung; für höhere Sicherheitsanforderungen einen dedizierten Dokploy-Host oder ein separates Traefik-erreichbares Proxy-Netz verwenden und beide Netzwerkverweise konsistent anpassen.

## 5. Deploy und erste Prüfung

Deploy starten und Logs kontrollieren. Der Docker-Build führt Installation, Kompilierung und Node-Tests vor dem Start neuer Services aus. Ein Build-Fehler bedeutet keine Freigabe. Das ist kein garantierter atomarer Rollback bei späteren Start-/Migrationsfehlern. Erwartung nach erfolgreichem Build:

| Service | Erwarteter Zustand | Zweck |
|---|---|---|
| postgres | running / healthy | Datenbank und Job-Queue |
| migrate | exited (0) | Migration erfolgreich; beendet sich absichtlich |
| api | running / healthy | React und HTTP-API |
| worker | running / healthy | Auftragsverarbeitung und DB-Heartbeat |
| preview | running / healthy | isolierte signierte Vorschau |

Aufrufen:

- `https://<factory-domain>/health/live` → `{"ok":true}`
- `https://<factory-domain>/health/ready` → `{"ok":true}`
- `https://<preview-domain>/health/ready` → `{"ok":true}`
- `https://<factory-domain>/` → Login mit deinen Admin-Daten, dann Systemdiagnose.

Worker-Heartbeat bedeutet nicht, dass der KI-Anbieter und Browser-Runner live geprüft sind. Testprojekt anlegen, Redeploy auslösen und prüfen, ob es erhalten bleibt. Für die vollständige Abnahme siehe `docs/ACCEPTANCE.md`.

## 6. Separater Browser-Runner

**Nicht als privilegierten Compose-Service mit Docker-Socket auf dem Hauptserver starten.** Der vorhandene Supervisor führt fremden Code nur in kurzlebigen Containern auf einer dedizierten VM aus. Die Anleitung in [README.md](README.md#separater-build-test-runner-eigener-hostvm) beschreibt Docker-Build, geprüfte Seccomp-Regeln, Node-Supervisor und Reverse-Proxy. Die Runner-VM kann separat verwaltet werden. RUNNER_URL muss HTTPS sein; Zugriff auf API/Worker begrenzen (Firewall/VPN), Token ≥32 zufällige Zeichen auf beiden Seiten identisch. Die Hauptinstallation reicht ohne Runner nicht für reale Chrome-/Firefox-Tests und XLSX-Import. Nach Einrichtung `node scripts/runner-smoke.mjs` aus einer berechtigten Umgebung ausführen. Kein unsicherer Fallback.

## 7. Persistenz, Update und Backup

Named Volumes `postgres_data` und `project_data` bleiben gleich benannt. PostgreSQL 18 nutzt `/var/lib/postgresql` als Volume-Ziel; Projektdateien liegen unter `/data`. Bei Upgrade eines vorhandenen Stacks Compose-Projektname/Service-Identität nicht ändern, sonst können neue leere Volumes entstehen. Vor Upgrade konsistentes Backup erstellen, aktive bzw. wartende Aufträge abschließen, den bisherigen Compose-Pfad auf `docker-compose.yml` ändern und dasselbe Dokploy-Projekt behalten. Nie `down -v` oder Volume-Löschung für Updates nutzen. `scripts/backup.sh` und `scripts/restore-empty.sh` sind dokumentiert; Restore nur in einer separaten leeren Staging-Installation. Dokploys eigene Volume-Backups können zusätzlich genutzt werden, ersetzen aber kein konsistentes DB-/Dateisystem-Backup.

## 8. Typische Fehler

| Symptom | Prüfen |
|---|---|
| Compose-Datei nicht gefunden | Root-Verzeichnis und `./docker-compose.yml`, richtiger Branch |
| npm/Build scheitert | Registry-/Debian-Zugang, Build-Log, Paketversionen und vorhandenes Lockfile prüfen; inkonsistentes Lockfile bewusst korrigieren |
| Strikter Build meldet fehlendes Lockfile | Geprüftes Lockfile committen; nur für Staging `REQUIRE_LOCKFILE=0` zulassen |
| `network dokploy-network declared as external, but could not be found` | Dokploy/Traefik-Netz auf dem tatsächlichen Deployment-Host prüfen |
| Migration failed | PostgreSQL-Passwort, optionale DATABASE_URL, DB-Health, Migration-Log |
| 502 / Bad Gateway | Service und Container-Port, Proxy-Netz, Health, Compose neu deployt? |
| API startet nicht | HTTPS-Origins, separate Preview-Domain, Secret-Längen und Platzhalter |
| Login / CSRF Fehler | APP_ORIGIN entspricht exakt der tatsächlich benutzten HTTPS-Origin |
| Preview 404 | Rootseite absichtlich 404; Healthcheck oder signierten Studio-Link verwenden |
| KI / Browser nicht konfiguriert | Worker-Variablen und Runner-HTTPS/Token prüfen |
| XLSX-Import scheitert | Runner erreichbar? API hat ab 0.4.1 RUNNER_URL/Token; beide aktualisieren |
| Nach Redeploy scheinbar leere Projekte | Compose-Projektname und vorhandene Volumes prüfen; nicht löschen |

## Quellen zur Dokploy-Oberfläche und Netzwerkkonfiguration

- https://docs.dokploy.com/docs/core/docker-compose
- https://docs.dokploy.com/docs/core/docker-compose/domains
- https://docs.dokploy.com/docs/core/domains
- https://docs.dokploy.com/docs/core/networks
- https://dokploy.com/blog/v0-30-0-networks-management-dns-and-vault-providers-concurrent-builds-and-env-encryption

Der Prüfstand des korrigierten ZIPs steht in [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md). Der ursprüngliche Testbericht bleibt unter `docs/test-results-0.4.2.txt` verfügbar.
