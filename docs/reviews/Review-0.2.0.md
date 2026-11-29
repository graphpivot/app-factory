# AI App Factory – Pre-Deployment-Code-Review V0.2.0

## Urteil

NO-GO für produktiven Betrieb. Die modulare Grundarchitektur ist plausibel; die Qualitätssicherung, Reproduzierbarkeit, Datenpflege und Betriebsintegration müssen vor Freigabe nachgebessert werden. Keine Änderungen am ursprünglichen Quellcode vorgenommen.

## Prüfgegenstand und Methode

- `AI-App-Factory-0.2.0.zip`, 62 Dateien, SHA-256 `1cd210153f003c1dda7a5a9cd2f2e0908a7170b7f36e48255b0ab338a13a05ab`.
- Alle 62 ZIP-Dateien mit dem entpackten Quellbaum verglichen, keine Abweichungen.
- Statische Prüfung der Backend-, Frontend-, Datenbank-, Worker-, Git-, Build-, Test-, Sicherheits- und Deployment-Komponenten. Gezielte lokale Fehlerproben und Wiederholung der vorhandenen Tests.
- Node.js 22.16.0, Git 2.47.3, Chromium 144.0.7559.96.
- `npm test`: 18/18 bestanden. KI und Browser in den Node-Factory-Tests sind Testdoubles, Git und Dateisystem real.
- `python tests/browser_runner_smoke.py`: 6/6 Erwartungen erfüllt (5 erfolgreiche Fälle und eine korrekt erkannte negative Kontrolle), echte Chromium-Interaktionen mit `set_content`, kein produktiver Runner.
- `npm ping --fetch-retries=0 --fetch-timeout=3000`: EAI_AGAIN (DNS). `npm run build`: TS2688, fehlende Typdefinitionen für `node` und `vite/client`. Damit keine Aussage über vollständige Typprüfung oder React/Fastify-Build möglich. Docker, Google Chrome, Firefox und PostgreSQL nicht lokal verfügbar. Keine echten KI- oder GitHub-/GitLab-Requests, kein Dokploy-Deployment, keine Restore- oder Sicherheitsabnahme.

## Positive Befunde

- ProjectService, WorkspaceService und ProjectRepository trennen Domäne, Dateisystem und Datenbankzugriff.
- Konstruktorinjektion ermöglicht Tests mit alternativen Implementierungen.
- Originaldateien werden bytegenau gespeichert und beim Download per Hash kontrolliert.
- Modulplan validiert topologische Abhängigkeiten; bis zu drei unabhängige Coding-Aufträge parallel.
- Testplan wird vor dem Coding gespeichert; Korrekturzyklen verwenden denselben Testplan.
- Quality Gate prüft für die vorliegende Suite beide Browser, vollständige Ergebnisse und HTML-Hash.
- Release über separaten Git-Worktree, Fast-forward und neue Tags; monotone Versionsnummern, kein automatisches Überschreiben externer Branches.
- Separater Preview-Dienst und Runner-Host, Network-none-Container, Ressourcengrenzen, serverseitige Secrets, parametrisierte SQL-Abfragen.

## Befunde und Maßnahmen

Priorität P0 = vor produktiver Freigabe zu beheben/verifizieren; P1 = vor fachlich verlässlichem Regelbetrieb; P2 = Wartbarkeit/Komfort. „Reproduziert“ bedeutet eine gezielte lokale Probe, nicht zwingend einen vollständigen Produktionsablauf.

| ID | Priorität | Befund, Fundstelle | Maßnahme / Abnahmekriterium |
|---|---|---|---|
| R01 | P0 | Vollständiger Build und Docker-/DB-Integration nicht überprüfbar; kein Lockfile, Dockerfile erlaubt npm-install-Fallback. | Lockfile in CI erzeugen und committen; npm ci, tsc, Vite, Docker-Build, Migration, API-/UI-E2E auf Zielversion; keine Freigabe bei Fehlern. |
| R02 | P0 | Fachliche Anforderungen und Tests werden vom selben KI-Prozess abgeleitet; keine unabhängige verbindliche Anforderungsliste. `engine.ts:49–57,110–131`, `validate.ts:35–104`. Reproduziert: Sichtbarkeitsprüfung allein kann Quality Gate erfüllen. | Freigegebene, versionierte Anforderungs-IDs separat; Coverage gegen diese Liste; fachliche Sollwerte und gezielte Negativtests verpflichtend; Testplan-Freigabe für kritische Fälle. |
| R03 | P0 | `release/service.ts:35–44,91–99`: HTML-Hash wird geprüft, aber Source nicht erneut gebündelt und mit HTML verglichen. Reproduziert mit künstlich inkonsistentem Kandidaten: Release erstellt trotz unterschiedlicher Quelle. | Rebuild/Hash-Vergleich und Manifest mit Quellcode-, Testplan-, Fixture-, Report- und Build-Hashes; atomarer Release; fehlende oder inkonsistente Nachweise sperren. |
| R04 | P1 | `release/service.ts:106` überschreibt komplette Projekt-AGENTS.md. `workspace/workspace.ts:80–86` ersetzt REQUIREMENTS.md, das auch die Release-Historie enthält. Reproduziert: benutzerdefinierte Projektregel verschwindet bei Release. | Benutzerregeln getrennt von generiertem Abschnitt pflegen; Anforderungshistorie append-only; kontrollierte Aktualisierung. |
| R05 | P1 | `engine.ts:113–118` übernimmt bei erstem Import Baseline-Tests schon dann, wenn sie in einem der beiden Browser bestanden. Vollständig fehlgeschlagene Tests werden nicht übernommen. Reiner Testmodus schreibt nur Run-Artefakte, nicht die projektweite Testsuite/Wissensdateien (`100–108,203–209`). | Baseline je Browser speichern, bekannte Fehler separat behandeln, keine unbemerkte Abnahme; Testkatalog unabhängig von Codefreigaben versionieren und spätere Agenten darauf zugreifen lassen. |
| R06 | P1 | `fixtures.ts:6–17`, `validate.ts:47–71`: values können für numerische Felder Strings sein. Reproduziert: integer-Feld ergibt "not-a-number". Beziehungen, Pflichtfelder, Eindeutigkeit und gültig/ungültig-Klassen sind nicht modelliert. | JSON Schema plus fachliche Beziehungen, typisierte enums, Validierungsprofile und Fehlererwartungen, Generatorversion und Seed. |
| R07 | P1 | `build.ts:11–15`: sequenzielles String-replace kann JS-Marker im eingesetzten CSS ersetzen. Reproduziert: Script landet in Style, Originalmarker bleibt. Kein allgemeiner Ressourcen-/Importresolver. | HTML-Parser oder einmalige Substitution am Originaltemplate; nach Build Marker-/Ressourcenprüfung und Syntaxcheck. |
| R08 | P1 | `engine.ts:35–45`, `validate.ts:34`: statische Konzeptprototypen können JavaScript enthalten. Reproduziert: script-Tag akzeptiert. | Prototyp-Sanitizer/strikte HTML-CSS-Regeln und gesonderte CSP ohne Skriptausführung. |
| R09 | P1 | `engine.ts:137–141,151–153`: Kontext wird zu Beginn gelesen, nicht pro Zyklus; spätere Dokumentation wird gespeichert, aber nicht neu in Coding-Kontext aufgenommen. Global wird nur rules/factory/AGENTS.md und nicht das gesonderte Coding-Regelwerk geladen. Modulreparatur generiert bei modularen Projekten alle Module neu. | ContextManager mit versionierter Regelhierarchie, aktuell gültigem Wissen und Diff-/Impact-Analyse; unveränderte Module bytegenau beibehalten. |
| R10 | P0 | `factory/queue.ts`, `apps/worker/main.ts`, `factory/store.ts`: Jobstatus und Run-Datei getrennt; Absturzfenster zwischen save/enqueue, stale-Job-/Run-Status, kein Fencing. Einzelworker begrenzt parallele Projektläufe; Heartbeat allein reicht nicht für Wiederaufnahme. | Durable Zustandsmaschine, transaktionale Job-Erstellung/outbox, Lease + Fencing, Recovery/Reconciliation und Tests mit Prozessabbruch. |
| R11 | P0 | `remote.ts` + `FactoryDetails.tsx:49`: Push überträgt ganzes Projekt inkl. Original und Nachweisen; UI warnt, aber Server prüft nicht Repository-Sichtbarkeit oder Secrets/Produktivdaten. | Zielrepo pro Projekt freigeben, API-Privatsphäreprüfung, Secret-/Datenscan und Allowlist, explizite Freigabe des Übertragungsumfangs; echte private PR/MR-Testrepos. |
| R12 | P1 | `factory-routes.ts:190–197`, `remote.ts:inspect`: Pull liest nur dist/app.html; keine Übernahme des modularen Codes oder externer Dokumentation, keine Merge-Konfliktlösung. | Vollständiger Git-Import/Review, Branchvergleich, validierter Merge in isoliertem Worktree; Tests auf exaktem Merge-Commit. |
| R13 | P0 | `apps/runner/supervisor.mjs:13`, `execute.py:56–58`: separate VM und Docker-Limits sinnvoll, aber Chromium-Sandbox wird nicht ausdrücklich aktiviert; Produktionsisolation, read-only FS, tatsächliche Chrome-/Firefox-Starts nicht geprüft. | Dedizierte VM, kein Plattform-Socket/Secrets, Browser-Sandbox explizit testen, Egress- und Dateizugriffsprüfung, Runner-Härtung und reale End-to-End-Tests. |
| R14 | P1 | `apps/preview/main.ts:28`, `Studio.tsx:57`: opaque-origin sandbox kann Web Storage verhindern; Preview nicht gleich Produktionsdatei. `api/main.ts:18` prüft getrennten Origin, aber nicht getrennte registrierbare Domain. | Preview-Fähigkeiten transparent anzeigen, separate Site verpflichtend validieren und Storage-/Import-/Export-Tests im Preview-Modus. |
| R15 | P1 | `api/main.ts:16`, `routes.ts:44`, `session.ts:56–73`: trustProxy=false hinter Traefik kann alle Anmeldeversuche derselben Proxy-IP zuordnen. Logout löscht Cookie, widerruft Token nicht serverseitig. | Vertrauenswürdige Proxy-Netze explizit konfigurieren, IP-/Account-Limiter und Session-Widerruf; Auth-E2E hinter Proxy. |
| R16 | P1 | `Studio.tsx:23–35,55–64`, `engine.ts:88–108`: Polling über vollständige Runs, Screenshots vor UI-Response entfernt, Fixture-Downloads erst nach Speicherung verfügbar; neue Aufträge erst nach vorhandenem Run; keine vollständige Test-/Wissens-/Konzeptwerkstatt; keine dauerhafte Vorschau ohne Ablauf. | Leichte Run-Übersichten, paginierte Details und Screenshot-Endpunkte; Entwürfe/Varianten iterieren und Testdaten unabhängig exportieren; echte UI-Abnahmetests. |
| R17 | P1 | `compose.yaml`, `api/main.ts:34–41`: Readiness prüft nur projects-Tabelle, nicht Workspace, Worker, Preview, KI oder Runner. Volumes vorgesehen, konsistente Backups nicht implementiert/geprüft. | Separate Readiness/Capabilities, Worker-Heartbeat, Volumenrechte, Dokploy-Routing, Backup-Restore und Restart-Tests. |
| R18 | P2 | Große Methoden/Dateien (`FactoryEngine.develop`, `FactoryRoutes.register`, `Studio.tsx`, `supervisor.mjs`) bündeln mehrere Verantwortlichkeiten. | Workflow-Handler, Controller, Validatoren, React-Phasenkomponenten und Runner-Klassen extrahieren; kleine Methoden, Linting und Komplexitätsgrenzen. |

## Empfohlene Reihenfolge

1. Build reproduzierbar machen und CI auf realer Node-/PostgreSQL-/Docker-Umgebung einrichten.
2. Qualitätskette reparieren: fachliche Anforderungsbasis, Testplan/Fixture-Validierung, Baseline, Release-Manifest/Rebuild.
3. Projektwissen und AGENTS.md schützen, Tests unabhängig von Release dauerhaft in Projektwissen aufnehmen.
4. Queue-/Recovery und Runner-/Preview-Sicherheit härten, Git-Übertragungsregeln ergänzen.
5. Staging-E2E: Erstellen, Testen, Import/Änderung, Folgeversion, Rollback, GitHub PR, GitLab MR; negative Fälle, Restart, Backup/Restore.
6. Erst nach bestandenen Freigabekriterien produktiv einsetzen.

## Reproduzierte Fehlerproben

- `FixtureGenerator.generate` mit `type:integer, values:["not-a-number"]` erzeugte String statt Integer.
- `SingleHtmlBuilder.build` mit CSS-Kommentar `/* <!--FACTORY_JS--> */` setzte das Script in den Style-Block; eigentlicher JS-Marker blieb stehen.
- Ein validierter Testplan mit nur einer Sichtbarkeitsassertion und passenden synthetischen Runner-Ergebnissen erfüllte `passed()`; dies beweist eine strukturelle, keine fachliche Abdeckung.
- `concepts()` akzeptierte einen Prototyp mit script-Tag.
- Ein temporäres Testprojekt mit absichtlich abweichendem `cycle-1-source.json`, einem synthetisch bestandenen Testbericht und korrekt gehashtem HTML konnte durch `ReleaseService` freigegeben werden. Rebuild der gespeicherten Source ergab einen anderen Inhalt. Bei demselben Test wurde eine vorher committed benutzerdefinierte AGENTS-Regel überschrieben. Die Testdaten waren künstlich, keine Aussage über bereits aufgetretene Produktionskorruption.
- Die Baseline-Auswahl wurde als isolierter Ausdruck geprüft: Chrome passed + Firefox failed wird durch das Set der bestandenen IDs aufgenommen. Kein vollständiger Browser-Baseline-Test.

Keine dieser Prüfungen ersetzt einen vollständigen Live-Test. Das Original-ZIP bleibt unverändert.
