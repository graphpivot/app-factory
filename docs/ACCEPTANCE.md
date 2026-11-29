# Staging-Abnahme vor der ersten produktiven Nutzung

Alle Punkte müssen in deiner Zielumgebung praktisch geprüft und protokolliert werden. Der lokale Prüfbericht ersetzt diese Schritte nicht.

| Fall | Vorgehen | Erwartung |
|---|---|---|
| Build | Lockfile erzeugen und prüfen; sh scripts/preflight.sh; Lockfile committen; Docker-Build | Build ohne TS-Fehler, alle Tests grün |
| Infrastruktur | Compose deployen, Health-Routen aufrufen, Migration und Worker-Logs prüfen | API erreichbar; DB nicht öffentlich |
| Auth | Falsche und richtige Anmeldung, Session, fremder Origin | Kein unautorisierter Zugriff |
| Neuentwicklung | Rechner mit klarer Sollberechnung beschreiben, Konzept und konkrete Anforderungen bestätigen; Testplan bestätigen | Bis zu drei Prototypen, kein Build ohne Freigabe |
| Testdaten | Datenmodell mit JSON/CSV/XLSX-Import, Nullwert, ungültiger ID und Sollsumme | Fixtures, Schema/Seed, Testplan, Berichte gespeichert |
| Browser | Runner auf echtem Chrome und Playwright-Firefox, file://, offline | Exakte Build-Prüfsumme, echte Browseridentitäten |
| Fehler | Absichtlich fehlerhafte Beispielanwendung testen | Test fehlgeschlagen; Release unmöglich |
| Korrektur | Entwicklung mit mehr als einem Zyklus | Vorherige Reports bleiben bestehen; Sollwerte unverändert |
| Änderung | Freigegebenen Rechner um Export ergänzen | Bestehende Tests werden übernommen; Module bleiben getrennt |
| Testmodus | Importiertes Original nur testen | Original-Hash, Projekt-Git-HEAD unverändert |
| Wissen | Funktionsweise und fachliche Spezifikation öffnen | Inhalt stimmt mit tatsächlich implementierter Funktion überein |
| Release | Fachlich abnehmen, v1.0.0 speichern | Git-Tag, HTML, Quellcode, Spezifikation, Tests und Release-Nachweis |
| GitHub | Leeres privates Repository initialisieren, Push/PR auslösen | Separater Branch, PR mit Testnachweis, kein Merge |
| GitLab | Gleiches mit GitLab | Merge Request, kein Merge |
| Remote | Remote-HTML, Dateiinventar und Diff abrufen | Separater Testauftrag, kein Überschreiben lokaler Version |
| Konflikt | Remote mit unabhängiger Historie ändern | Push blockiert; kein Force-Push |
| Historie | Alte Version auswählen und erneut testen | Historischer Tag unverändert, Rollback als neue Version möglich |
| Redeploy | Anwendung neu deployen, laufenden Auftrag unterbrechen | Volumes und Releases erhalten; unterbrochene Jobs sichtbar |
| Wiederherstellung | Koordinierte DB-/Volume-Sicherung und Restore | Git, Berichte, Job-Zustand und Projektzuordnung stimmen |
| Sicherheitsabnahme | Sandbox/Netzwerk/Secrets, Preview-Origins, Docker-Ressourcen, Zugriffsschutz prüfen | Kein Zugriff generierten Codes auf Produktionssecrets/Host |

Erst danach Produktionsfreigabe. Für reale Anwendungen zunächst kleine Testprojekte mit synthetischen Daten verwenden.

## Zusätzliche Abnahmepunkte V0.3.0

- [ ] `node tests/api-integration.mjs` gegen echte Wegwerf-PostgreSQL-DB bestanden (Anmeldung, CSRF, Projekte, Session-Widerruf).
- [ ] Vollständiges Docker-Image mit festgeschriebenem Lockfile gebaut.
- [ ] Manuelle Testplanfreigabe tatsächlich erforderlich, manipulierten Plan ablehnen; automatischer Modus nur für nichtkritische Aufgaben.
- [ ] `node scripts/runner-smoke.mjs`: Chrome und Playwright-Firefox starten mit aktivierter Sandbox, positive/negative Kontrollen korrekt. Egress, Prozess-/Dateizugriffe und Sandbox auf dedizierter VM separat prüfen.
- [ ] Worker-Prozess mitten im Auftrag beenden; Queue-Intent-Reconciliation und gesperrten unterbrochenen Zustand mit erhaltenen Nachweisen verifizieren. DB-Ausfall/Netzpartition separat prüfen; kein automatisches Resume versprechen.
- [ ] Ausdrücklich bestätigte private GitHub-/GitLab-Repositories, nicht freigegebene Ziele und öffentliche Ziele abweisen, Scannergrenzen und tatsächliche PR-/MR-Erstellung prüfen.
- [ ] Systemdiagnose zeigt fehlende Dienste korrekt; Proxy-IP-Konfiguration und Rate Limit praktisch testen.
- [ ] Backup-Skript, externe verschlüsselte Speicherung, Restore in separatem leeren Stack durchführen und Artefaktprüfsummen, Git-Tags, DB und Jobzustände prüfen.
- [ ] Produktionsfreigabe bleibt ausstehend, bis alle relevanten Integrations- und Sicherheitsprüfungen bestanden sind.

## Abnahme V0.4.0 (zusätzlich)

- [ ] Plattform und isoliertes Runner-Image aus derselben Version bauen, Backup und keine aktiven/wartenden alten Jobs.
- [ ] Testtiefe wählen; fachlichen Plan ohne HTML-Selektoren und mit n:m-Anforderungsbezug überprüfen. Drei allgemeine Pflichtfälle vorhanden.
- [ ] KI-Fälle ergänzen/entfernen; manuelle Fälle und Sollwerte geschützt; manuelle Datenprofile editieren; JSON, CSV und XLSX importieren, Originalbytes und normalisierte Fixtures prüfen.
- [ ] Veralteten Hash, manipulierte Fixtures, entfernte Pflichtabdeckung und ungültige Datentypen ablehnen; gültige Revision bestätigen und unabhängigen Review prüfen.
- [ ] Neu erzeugte und importierte HTML-Anwendung ohne Test-IDs mit semantischen Rollen/Labels testen. Mehrdeutige oder fehlende Elemente müssen als Binding-Fehler erscheinen. Fehlerhafte Sollwerte bleiben Assertion-Fehler.
- [ ] Regression mit umbenanntem HTML-Element, unveränderten fachlichen Sollwerten und begründetem Binding-Diff testen. Originalbytes im reinen Testmodus unverändert.
- [ ] Beide produktiven Browser tatsächlich ausführen; fachlichen Plan, technische Bindings, Fixtures, Report und Build gemeinsam versiegeln. Release bei Abweichung sperren. Altes Release und neues Release wiederherstellen und prüfen.
- [ ] Gesamte React-Oberfläche (Dateiimporte, Revisionen, Freigabe, Fehlerzustände) mit realem API-/PG-Backend prüfen. V7-HTML-Mockup ist nur Designreferenz.

## Dokploy-Deployment V0.4.2 (zusätzlich)

- [ ] Direkter Dokploy-Build vom gewünschten GitHub-Branch erfolgreich (npm ci, TypeScript/React, Node-Tests); kein Prepare Workflow erforderlich.
- [ ] Vor Produktion geprüftes Lockfile eingecheckt, `REQUIRE_LOCKFILE=1` und strikter Docker-Build erfolgreich. Vollständigen Compose-Smoke in Wegwerf-Umgebung ausführen (optionaler GitHub-Verify-Workflow oder lokal).
- [ ] Compose-Pfad `./docker-compose.yml`, Deployment-Typ Docker Compose (nicht Stack). Keine zweite Root-Compose-Datei.
- [ ] Dokploy Preview Compose prüfen: API und Preview an Traefik-Netz, backend-Verbindungen erhalten; postgres/migrate/worker nicht an Traefik-Netz, keine Host-Ports.
- [ ] HTTPS-Domains genau auf api:3000 und preview:3001 konfigurieren; nach Domainänderung redeployen. Separate registrierbare Preview-Domain.
- [ ] Migration Exit 0; postgres, api, worker, preview healthy. `/health/ready` auf beiden Domains erfolgreich; Preview `/` darf 404 liefern. Signierte Vorschau aus Studio funktioniert.
- [ ] Nach Anbindung des separaten Runners XLSX-Import über API und Browser-Test über Worker tatsächlich testen.
- [ ] Bestehenden Compose-Projektnamen/Volumes erhalten, Backup vor Upgrade; Persistenz nach Redeploy und Restore testen.
