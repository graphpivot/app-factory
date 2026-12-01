# AI App Factory 0.4.2 – Direktes Dokploy-Compose-Deployment

Node.js / TypeScript / Fastify / React / PostgreSQL, modularer Monolith mit separatem Hintergrundworker und separater Vorschau. Der Browser-Runner ist ein eigener vertrauenswürdiger Supervisor (Node.js) mit kurzlebigen Docker-Sandboxes; die Testinterpretation nutzt Python/Playwright. Dieser Stand baut auf V0.4.0 auf und ergänzt die Dokploy-Deployment-Konfiguration; die fachliche Testarchitektur bleibt erhalten. Er ist **ein Staging-Kandidat, nicht produktionsgeprüft**. Es gibt keine simulierten KI- oder Browser-Erfolge in der produktiven Ausführung.

## Schnellstart für Dokploy (Staging)

**Die vollständige Anleitung steht in [DEPLOYMENT_DOKPLOY.md](DEPLOYMENT_DOKPLOY.md).** Ein direkter Build aus GitHub über die Root-Datei `docker-compose.yml` ist ab 0.4.2 vorgesehen. Kein verpflichtender GitHub-Prepare-Workflow, kein zusätzlicher Deployment-Branch, kein Swarm Stack.

1. ZIP entpacken und Inhalt des Ordners `ai-app-factory` einschließlich versteckter Dateien in ein eigenes privates GitHub-Repository übernehmen. Bei einem Update die alte `.github/workflows/prepare-dokploy.yml` auch im Repository löschen.
2. Dokploy → Projekt → Compose Service → Docker Compose, GitHub-Repository und Branch `main` (oder den gewünschten geprüften Branch) wählen, Compose Path `./docker-compose.yml`. Keine eigenen Build- oder Startbefehle.
3. Environment mit `.env.example` als Vorlage einrichten. Echte Werte für APP_ORIGIN, PREVIEW_ORIGIN, POSTGRES_PASSWORD, ADMIN_PASSWORD, SESSION_SECRET und PREVIEW_SECRET setzen. Für die Vorschau eine zweite HTTPS-Domain verwenden. Zwei Subdomains wie `factory.example.com` und `preview.example.com` führen zum Abbruch beim API-Start. Bei neuen Installationen mit hexadezimalem Passwort wird DATABASE_URL automatisch abgeleitet. Bestehende Installationen können ihre bisherige DATABASE_URL übernehmen. Secrets außerhalb von Git speichern. Das korrigierte ZIP enthält ein Lockfile für `REQUIRE_LOCKFILE=1`.
4. Domains in Dokploy anlegen: `api` / 3000 und `preview` / 3001, beide HTTPS, Pfad `/`. Vorschau auf anderer registrierbarer Domain. Keine Domain für postgres, migrate, worker. Netzwerk `dokploy-network` nur für api/preview; backend und worker_egress wie in Compose erhalten. Preview Compose kontrollieren.
5. Deploy drücken. Das Dockerfile installiert Git und npm-Abhängigkeiten, erzeugt bei Bedarf ein fehlendes Lockfile, führt `npm ci`, vollständigen TypeScript-/React-Build und Node-Tests aus. Jeder Fehler stoppt den Image-Build. Danach Migration (Exit 0), Healthchecks, Login und Systemdiagnose prüfen.
6. Separaten HTTPS-Runner, KI und optional Git-Zielrepository konfigurieren. Staging-Abnahme in `docs/ACCEPTANCE.md` durchführen. Vor Produktion geprüftes Lockfile committen, `REQUIRE_LOCKFILE=1` setzen und vollständige Integrations- und Sicherheitsprüfungen abschließen.

Der optionale GitHub-Workflow **Verify platform (optional)** prüft Build und Compose-Smoke in einer Wegwerf-Umgebung und liefert ein Lockfile-Artefakt, ohne Branches zu erzeugen. Er wird für den direkten Dokploy-Start nicht benötigt. Ohne eingechecktes Lockfile können unterschiedliche indirekte Paketversionen aufgelöst werden; die Docker-interne Datei landet nicht automatisch in GitHub. npm-Registry, Docker, PostgreSQL und Dokploy waren in der Erstellungsumgebung nicht verfügbar; kein produktiver Freigabenachweis.

## Separater Build-/Test-Runner (eigener Host/VM)

**Upgrade auf 0.4.0:** Runner-Supervisor und Browserimage gemeinsam aktualisieren. Neue Locator-Typen und XLSX-Import benötigen den neuen Interpreter. Vorher konsistentes Backup erstellen; keine aktiven oder zur Testplanfreigabe wartenden Aufträge beim Upgrade. Alte unvollständige Aufträge nicht blind fortsetzen. Freigegebene Releases und historische technische Testpläne bleiben lesbar; bei Folgeaufträgen werden alte Tests in fachliche Regressionen überführt.

Der Supervisor wird bewusst nicht als Container mit Docker-Socket auf dem Dokploy-Hauptserver betrieben. Er benötigt Docker und Node.js auf einer dedizierten VM ohne produktive Daten oder andere Dienste. Rootless Docker bzw. zusätzliche VM-/Sandbox-Härtung empfohlen; die Container-Isolation allein ist keine vollständige Sicherheitsgrenze. Nur HTTPS vom App-Factory-Worker zulassen (Firewall/VPN/Reverse-Proxy). Supervisor lokal binden, keine direkte unverschlüsselte Exposition. Reverse-Proxy-Timeout auf mindestens 600 Sekunden setzen.

```bash
cd apps/runner
docker build -t app-factory-runner:1 .
# Secret aus sicherer Konfiguration laden, nicht in Shell-Historie oder Git speichern
# Zusätzlich RUNNER_SECCOMP_PROFILE=/absoluter/pfad/zum/geprüften/profil.json setzen.
# Verwende ein geprüftes, für die Chromium-Sandbox geeignetes Seccomp-Profil.
node supervisor.mjs
```

`RUNNER_TOKEN` identisch mit der App Factory setzen (>=32 Zeichen); `RUNNER_BIND=127.0.0.1`, `RUNNER_PORT=3100` sind Defaults. Über einen HTTPS-Reverse-Proxy den Pfad `/jobs` an den Supervisor weiterleiten. Runner baut das Browserimage mit Google Chrome und Playwright-Firefox; der Firefox ist die von Playwright unterstützte Variante, nicht das unveränderte Mozilla-Binary. Tests nutzen echte file://-Navigation, offline, getrennte Browserkontexte, zeit- und ressourcenbegrenzte Container ohne Netzwerk. Der Supervisor akzeptiert je einen Job. Chromium-Sandbox wird ausdrücklich aktiviert; der Supervisor startet nicht ohne konfiguriertes Seccomp-Profil. Kein unsicherer Fallback. Die Image-Erstellung und Isolation müssen auf der Ziel-VM praktisch geprüft werden. Keine produktiven Daten vor diesen Sicherheitsprüfungen.

## Arbeitsablauf

- **Erstellen**: Projektbeschreibung → 1–3 HTML-Prototypen → Auswahl und explizite Freigabe der fachlichen Anforderungen (eine pro Zeile) → fachlicher Testplan mit Mehrfachzuordnungen, Standardtests, editierbaren Revisionen und unabhängigem Review → optionaler manueller Testplan-Gate (UI-Standard: an) → Architektur und getrennte Modulaufträge (max. drei gleichzeitig) → deterministischer Single-HTML-Build → technische Bindings am Build → echte Browsertests → Korrekturzyklen → Wissenspflege → Benutzerabnahme → SemVer-Release.
- **Weiterentwickeln**: UTF-8-HTML importieren (Originalbytes und SHA-256 geschützt) → Baseline-Tests und vorhandene Tests → gezielte Änderung → Regression → neue Version. Bereits modular erzeugte Projekte bleiben auf dem Modulpfad. Für beliebige importierte HTML-Dateien darf ein Full-HTML-Patch als Übergang dienen; keine garantierte automatische Modularisierung.
- **Testen**: bestehende Anwendung ohne Quellcodeänderung untersuchen, vorhandene Tests wiederverwenden, zusätzliche fachliche Tests definieren, Fixture-Daten erstellen, Bericht und Funktionsbeschreibung ablegen. Der versionierte Run-Katalog wird bei späteren Aufträgen zur gleichen HTML-Prüfsumme mit der freigegebenen Testsuite zusammengeführt.
- **Versionen**: nach fachlicher Freigabe wird in einem isolierten Git-Worktree ein lokaler Commit mit Tag erzeugt. Historische Versionen lassen sich erneut gegen ihre ursprüngliche Testsuite prüfen und als neue Version übernehmen. Keine Tag-Überschreibung.
- **Repository**: bei einem neu angelegten leeren privaten GitHub-/GitLab-Repository zunächst den Projekt-Basiscommit initialisieren; danach die freigegebene Version als `factory/vX.Y.Z` pushen und PR/MR erstellen. Kein automatischer Merge. Bei divergierender Remote-Historie wird die Veröffentlichung verweigert. `Remote abrufen und testen` holt `dist/app.html` aus dem Remote-Zielbranch in einen separaten Testlauf und speichert Inventar und begrenzten Git-Diff. Es gibt noch keine allgemeine automatische Zusammenführung externer Quellcodeänderungen oder vollständigen Import beliebiger Git-Repositories.

## Technische Grenzen

- PostgreSQL-Job-Queue mit Claim/Heartbeat statt pg-boss; Fortschritt wird über Polling statt SSE geladen. Eine Worker-Instanz für Staging. Der Worker hält einen PostgreSQL-Singleton-Lock. Vollständig gespeicherte Queue-Intents ohne DB-Eintrag werden rekonstruiert; abgebrochene laufende Jobs werden mit erhaltenen Nachweisen blockiert. Kein automatisches Wiederholen unsicherer externer Operationen und keine lückenlose Wiederaufnahme mitten in einem Job. Kein vollständig transaktionaler DB-/Dateisystem-Store und kein verteiltes Fencing. Kein Pause/Fortsetzen auf Task-Ebene.
- Deklarative Browser-DSL und Funktionsaufrufe im Browser statt beliebiger KI-generierter Testskripte. Unterstützt u.a. Klick, Eingabe, Auswahl, Upload JSON/CSV/XLSX, exakte Sollwerte, Text-/XLSX-Exportvergleich, Reload, mobile Overflow-Prüfung, Funktionsaufruf. Komplexe projektspezifische Testskripte, Accessibility-Audit, vollständige visuelle Regression und große Lasttests sind noch nicht vollständig integriert. Fixture-JSON, Schema/Seed und erwartete Werte werden persistiert; CSV/XLSX werden bei Ausführung daraus erzeugt.
- Deterministisches Bundling klassischer JavaScript-Module; kein allgemeiner npm-/esbuild-Import von beliebigen Drittbibliotheken. Externe Ressourcen werden nicht unterstützt. JSON/CSV/XLSX-Handling in erzeugten Anwendungen muss jeweils im Code implementiert werden.
- KI-Aufruf- und Zeitgrenzen sowie Zykluslimit vorhanden, kein präzises Euro-Budget oder vollständiger Token-/Kostenreport. Modellreview ersetzt keine fachliche Prüfung durch den App-Architekten.
- Ein Administrator; keine vollständige Mehrbenutzerverwaltung. Vorschau sandboxed, unabhängige HTTPS-Site erforderlich (konservativ unterschiedliche letzte zwei Domainlabels; z.B. factory.example.com und preview.example.net). Browser-Speicherung kann im isolierten iframe eingeschränkt sein; das tatsächliche HTML separat testen. Logout widerruft die Sitzung in PostgreSQL; optional TRUSTED_PROXY_CIDRS nur mit verifizierten Traefik-Netzen setzen. Lokales Git/Dateisystem und DB sind keine gemeinsame Transaktion; vor Produktion Recovery, Rollen/Grants, Auth, Backups, Netzwerk-/Runner-Isolation und Last testen.
- Fachliche Spezifikation in Markdown in Git; Kandidatendokumentation als JSON abrufbar. Noch kein PDF/DOCX-Export, keine vollständige UI-Entsprechung sämtlicher 63 Mockup-V7-Ansichten.

## Dokumentation und Prüfungen

- `AGENTS.md`, `rules/coding/AGENTS.md`, `rules/factory/AGENTS.md`: verbindliche Regeln.
- `docs/BAUSPEZIFIKATION.md`: Zielarchitektur mit verbindlicher Ergänzung V0.4.0; `docs/TEST_FACTORY_0.4.0.md`: aktuelle Verträge.
- `docs/IMPLEMENTATION_STATUS.md`: aktuelle Abweichungen und Prüfstatus.
- `docs/ACCEPTANCE.md`: ausführbare Staging-Abnahme.
- `docs/test-results.txt`: tatsächlich ausgeführte Tests; KI/Runner-Adapter in Node-Integrationstests sind Testdoubles. Chromium-Smoke prüft echte Interpreteraktionen auf einer vertrauenswürdigen Testseite.

```bash
npm test
npm run build
# Optional lokaler Chromium-Smoke mit Python Playwright und installiertem Chromium:
python tests/browser_runner_smoke.py
```

## Repository-Freigaben und Sicherheit

`REMOTE_REPOSITORIES` ist ein serverseitiges JSON-Objekt: Projekt-ID → Liste zulässiger Ziele. Die Projekt-ID steht im Studio unter „Verlauf und technische Details“. Beispiel (Platzhalter ersetzen):

```json
{"PROJECT_UUID":[{"provider":"github","repo":"organisation/anwendung","base":"main","includeOriginal":false}]}
```

Für GitLab entsprechend `provider: gitlab`. Der Betreiber muss Ziel und Branch freigeben. Die API verifiziert vor Remote-Operationen bzw. Push die private Repository-Sichtbarkeit. Vor dem Push wird die gesamte erreichbare Git-Historie begrenzt auf zugelassene Pfade, Textdateien und typische Secrets geprüft; der Benutzer muss die Übertragung der Historie ausdrücklich bestätigen. Bei importierten Originaldateien muss `includeOriginal:true` gesondert gesetzt werden, weil Git auch ältere Versionen überträgt. **Der heuristische Scanner erkennt nicht sämtliche Secrets oder personenbezogenen/fachlich vertraulichen Daten.** Solche Daten vor Import, KI-Aufruf und Push ausschließen. Die aktuelle Plattform erlaubt keine Veröffentlichung in öffentliche Repositories. Limits: 200 Commits, 2.000 eindeutige Blobs, max. 1 MiB je Blob und 30 MiB gesamt; größere Historien werden gesperrt und müssen separat geprüft werden. Kein Force-Push, kein automatischer Merge.

## Vorabprüfung und Backup/Restore

- `sh scripts/preflight.sh`: Lockfile, npm ci, vollständiger Build und Node-Tests; optional `CHECK_DOCKER=1` mit gesetzter Compose-Umgebung auch Compose- und Image-Build-Prüfung.
- `npm run migrate && node tests/api-integration.mjs`: echte HTTP-/PostgreSQL-Abnahme, nur gegen eine dafür vorgesehene Testdatenbank mit `DATABASE_URL` ausführen.
- `RUNNER_URL` und `RUNNER_TOKEN` sicher konfigurieren; `node scripts/runner-smoke.mjs`: Live-Smoke in Chrome und Playwright-Firefox mit positiver und negativer Kontrolle.
- Systemdiagnose im Home-Bereich zeigt DB, Projekt-Volume, Git und Worker-Heartbeat; KI, Runner und Preview werden als konfiguriert bzw. ungeprüft gekennzeichnet, nicht als live bestanden.
- Für koordiniertes Backup in Wartung `docker compose stop api worker preview`, dann aus dem Dokploy-Compose-Projektverzeichnis `sh scripts/backup.sh /sicherer/neuer/backup-ordner`. Datenbank muss laufen. Backup vertraulich behandeln, verschlüsselt extern speichern. Dienste nach Prüfung wieder starten. Falls die Dokploy-Installation andere Compose-Projektnamen oder Pfade verwendet, die Befehle entsprechend anpassen.
- Restore nur in einem **separaten leeren** Staging-Compose-Stack ohne gestartete Anwendungsdienste oder vorherige Migration: `CONFIRM_EMPTY_STAGING_RESTORE=YES sh scripts/restore-empty.sh /sicherer/backup-ordner`. Das Skript prüft Prüfsummen sowie leere DB und Volume. Ausschließlich eigene vertrauenswürdige Backups verwenden. Migration, Git-Historie und Artefakte anschließend praktisch überprüfen. Keine automatische Wiederherstellung über produktive Daten.

`docs/REVIEW_RESOLUTION_0.3.0.md` enthält die Zuordnung aller 18 Review-Befunde und den verbleibenden Freigabestatus. Vollständiger npm-Build, PostgreSQL, Dokploy, produktiver Runner, KI-/Remote-API und Restore sind weiterhin **nicht live verifiziert**.

## Testplan bearbeiten (ab 0.4.0)

Die Testtiefe wird beim Start gewählt. Im standardmäßig manuellen Testplan-Gate kann der Architekt Testfälle und Datenprofile manuell bearbeiten, hinzufügen, entfernen oder per KI-Patch überarbeiten lassen; JSON/CSV/XLSX-Dateien importieren. Die App zeigt Revision, Änderungsübersicht und Anforderungszuordnung. Nur die aktuelle Revision mit intakten Fixtures und hinreichender struktureller Abdeckung ist freigabefähig; ein unabhängiger KI-Review folgt vor Coding. Fachliche Aussagekraft bleibt abnahmepflichtig. Drei feste Standardtests (Start, Desktop- und Mobil-Layout) bleiben verpflichtend; weitere Prüfbereiche sind KI-gestützt. Die technische Zuordnung zu DOM-Elementen erfolgt am tatsächlichen Build. Siehe [Test Factory 0.4.0](docs/TEST_FACTORY_0.4.0.md).

Mockup: `docs/app-factory-mockup-v7.html` (HTML/CSS, rein statisch).
