# Implementierungsstatus 0.4.2

## Korrigiertes Dokploy-Paket

### Konzeptgenerierung

Bei neuen Konzeptläufen liefert der Konzept-Agent genau drei unterschiedliche HTML/CSS-Entwürfe. Der Worker validiert alle Vorschläge vor der Freigabe und schreibt jeden als eigene HTML-Datei. Der Preview-Dienst liefert sie über signierte URLs mit einer Content Security Policy aus, die Skripte verbietet. Die üblichen UTF-8- und Viewport-Metadaten dürfen im Entwurf stehen. Ungültige Antworten werden einmal zur Korrektur an das Modell zurückgegeben. Fehlermeldungen nennen den Vorschlag und das beanstandete Feld, soweit zuordenbar.

Das Studio zeigt die Entwürfe auf Abruf. Die Freigabe erfordert eine ausdrückliche Auswahl. Architektur- und Coding-Agenten erhalten das gespeicherte HTML/CSS des ausgewählten Konzepts und die freigegebenen Anforderungen. Historische Konzeptläufe bleiben lesbar.

TypeScript-/Vite-Build und 55 Node-Tests bestanden. Der Vorschau-Dienst lieferte drei lokal signierte Beispielentwürfe aus, und Chromium bestätigte den sichtbaren Inhalt und den berechneten CSS-Stil jedes Entwurfs. Die Übergabe des ausgewählten dritten Entwurfs wurde mit Modell-Testdoubles geprüft. Ein Lauf mit dem KI-Anbieter und der Dokploy-Konfiguration des Nutzers steht aus.

### Deployment

- Startfehler für getrennte Preview-Sites, ungültige Vorschau-Adressen und Preview-Secrets sind jetzt unterscheidbar. Die vorhandene Site-Trennung bleibt Bestandteil der Vorschau-Architektur. Bei Readiness-Fehlern protokolliert die API die betroffene Abhängigkeit und den Fehlercode, während die öffentliche Antwort bei `{"ok":false}` bleibt. Fehlgeschlagene Compose-Starttests geben die Dienstlogs vor dem Aufräumen aus.
- `package-lock.json` liegt bei. Fastify 5.12.8, @fastify/static 11.0.0 und Vite 7.3.8 beheben die beim npm-Audit gefundenen Meldungen. `npm ci`, vollständiger TypeScript-/Vite-Build und 54 Node-Tests waren unter Node 24.22.3 erfolgreich. Der anschließende npm-Audit meldete 0 bekannte Schwachstellen.
- Migration und der vorhandene HTTP-Integrationstest waren gegen einen temporären PostgreSQL-18-Container erfolgreich. Mit getrennten HTTPS-Origins in der Konfiguration lief die API an und lieferte lokal HTTP 200 für `/` und `/health/ready`. Mit zwei Subdomains derselben Domain war der erwartete Startabbruch reproduzierbar.
- Der vollständige Compose-Docker-Build blieb im lokalen Docker-Speicherlimit hängen. In der Testumgebung benötigte npm im Docker-Build außerdem die CA des Cloud-Proxys, die temporär als BuildKit-Secret eingebunden wurde. Dokploy, Traefik/TLS, externe KI und Browser-Runner wurden in der Zielumgebung noch nicht geprüft.

## Ursprüngliches Paket 0.4.2

Direkter Compose-Build aus GitHub ohne Prepare-Workflow. Git ist in der Build-Phase vorhanden. Fehlendes Lockfile wird nur im permissiven Staging-Modus aufgelöst; danach immer npm ci, Build und Tests. Strikter Modus `REQUIRE_LOCKFILE=1` verlangt ein vorhandenes Lockfile. Das fertige Image enthält die Lockfile-Kopie. Der optionale GitHub-Verify-Workflow liefert ein Lockfile-Artefakt und Compose-Smoke ohne Branch-Erstellung. Keine Änderungen an fachlicher Factory-Logik, Ports, Netzen, Volumes oder Runner.

54 Node.js-Tests lokal bestanden (49 bestehende + 5 neue Tests mit npm-Testdouble; Node 22.16.0 mit Type-Stripping). Docker, npm-Registry, Node 26, vollständige Framework-Typprüfung und Dokploy nicht verfügbar bzw. nicht ausgeführt. Siehe `test-results-0.4.2.txt` und `../DEPLOYMENT_DOKPLOY.md`. Staging-Kandidat, keine Produktionsfreigabe.

## Historischer Stand 0.4.1 (durch 0.4.2 ersetzt)

Deployment-Patch auf V0.4.0: `docker-compose.yml` als einzige Root-Compose-Datei, klarer Netzwerkvertrag für Dokploy, Runner-Zugang für XLSX-Import in der API, Worker-/Preview-Healthchecks, Node-26-Start ohne veralteten Type-Stripping-Schalter, GitHub-Vorbereitung mit geprüfter Lockfile-Branch-Erstellung. Keine Änderung der fachlichen Factory-Logik. Siehe `../DEPLOYMENT_DOKPLOY.md` und `test-results-0.4.1.txt`.

49 lokale Node.js-Tests bestanden (Node 22.16.0 mit NODE_OPTIONS=--experimental-strip-types; Ziel Node 26). YAML und statische Compose-Struktur geprüft. Docker, vollständiger npm-Build, GitHub Actions und Dokploy nicht ausgeführt. Das Lockfile fehlt weiterhin in diesem ZIP; der neue Workflow kann es auf GitHub nach erfolgreichem Build/Compose-Smoke bereitstellen.

# Implementierungsstatus 0.4.0

Staging-Fassung auf Basis V0.3.0. Frühere Review-Befunde und deren Status bleiben in `REVIEW_RESOLUTION_0.3.0.md` erhalten. Zielarchitektur und neuer Testvertrag: `BAUSPEZIFIKATION.md` und `TEST_FACTORY_0.4.0.md`.

## Neu umgesetzt

- Fachliche Tests ohne Selektoren, n:m-Anforderungszuordnung, drei feste allgemeine Qualitätsfälle; KI-Profile und konfigurierbare Testtiefe.
- Testplanrevisionen, KI-Änderungsaufträge, manuelles Erstellen/Ändern/Löschen, JSON/CSV/XLSX-Import, Datenprofile und Änderungsübersicht. Strukturelle Abdeckung und Sollwerte werden vor Freigabe geprüft, unabhängiger Review vor Coding.
- UI-Vertrag, tatsächliche Build-Zuordnung, getrennte Bindungsfehler, unveränderte Sollwerte. Historische technische Tests in fachliche Regressionen überführen. Fachliche und technische Evidenz in Release-Prüfung.
- React-Testplaneditor, CSS-Mehrfachauswahl, Designreferenz V7. Der direkte technische Testplan-Freigabeweg, alte Prefix-Hilfsfunktion und einfache 1:n-Abdeckungsprüfung sind ersetzt. Laufzeit-DSL und Legacy-Leser bleiben absichtlich erhalten.

## Qualität und Betrieb

48 lokale Node-Tests, 6 ursprüngliche und 5 neue lokale Chromium-Interpreter-Erwartungen, 3 XLSX-Parser-Erwartungen. Siehe `test-results.txt`. Vollständige npm-Abhängigkeiten und Lockfile fehlen wegen Netzwerkbeschränkung; die komplette TS-/React-/Fastify-Integration und Docker/Dokploy sind nicht verifiziert. Node-Integration nutzt Testdoubles für KI und Runner, echte Dateien und Git. Keine Live-Tests gegen PostgreSQL, Google Chrome, Firefox, KI oder Remote-Repository. Staging-Abnahme erforderlich; Runner und Plattform gemeinsam aktualisieren.

## Grenzen

Drei deterministische allgemeine Tests, weitere Profile KI-gestützt; keine garantierte vollständige Abdeckung. Deklarative Browser-DSL, kein beliebiger Unit-/Testskript-Interpreter; keine vollständige Last-, Accessibility-, Sicherheits- oder Visual-Test-Suite. Semantische Locator-Zuordnung durch KI mit Laufzeitvalidierung, keine vollständige automatische DOM-Exploration. Importierte Originalbytes bleiben lokal erhalten, Runner benutzt normalisierte Daten. Alle aktiven Fälle Pflichtfälle. Begrenzte Plan-/Dateigrößen; Testtiefe bei Auftragsstart. Weitere bisherige Grenzen: PostgreSQL-Singleton-Worker, Polling, kein vollständiges Recovery laufender Jobs, keine vollständige Kosten-/Mehrbenutzerverwaltung, kein automatischer Merge divergierender Repositories. Private Repository-Freigaben, heuristischer Secret-Scan, keine vollständige Erkennung vertraulicher Inhalte. Backup/Restore und produktive Sicherheitsabnahme offen.
