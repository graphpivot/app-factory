# AGENTS.md – AI App Factory (Plattform)

## Auftrag und verbindliche Referenzen

Baue die Plattform nach `docs/BAUSPEZIFIKATION.md`. Die UI-Referenz ist `docs/app-factory-mockup-v7.html`. Mockzustände sind keine tatsächlichen Testergebnisse. Bei Konflikten mit verbindlichen Sicherheitsregeln stoppe und melde den Widerspruch. Ungeklärte fachliche Entscheidungen nicht eigenmächtig treffen. Diese Datei betrifft die Plattform; für erzeugte Projekte separate AGENTS.md und versionierte Wissensbasis anlegen.

## Arbeitsweise

- Implementiere die Meilensteine der Spezifikation in kleinen, überprüfbaren vertikalen Schritten. Vor Codeänderungen relevante Regeln und ADRs lesen; Aufgaben, betroffene Pfade, Schnittstellen und Abnahmekriterien festlegen.
- Node.js/TypeScript strict, Fastify, React/Vite, PostgreSQL (eigene persistente Queue). Modulare gemeinsame Codebasis, getrennte API-, Worker-, Preview- und Runner-Rollen. Keine unbegründeten Microservices. Gepinnte Abhängigkeiten, Lockfile, reproduzierbare Builds.
- Zustandsmaschine, Rechte, Freigaben, Budgets und Quality Gates durch deterministischen Code erzwingen. KI-Ausgaben sind Vorschläge, nie Berechtigungen oder Beweis für Testerfolg. Eingaben und strukturierte Outputs validieren.
- Konzeptfreigabe an konkrete Revision binden; bis zu drei HTML/CSS-Varianten vor dem Bau. Bei Änderungen Bestandsschutz und Baseline. Reines Testen ändert keine Quellbytes.
- Jeder Auftrag erhält begrenzte Dateirechte, Basiscommit, Anforderungen, Regeln, Kriterien und Budget. Isolierte Worktrees; Konflikte kontrolliert integrieren. Job- und externe Operationen idempotent mit Lease/Journal absichern.

## Tests und Wissenspflege

- Vor oder parallel zur Implementierung unabhängige Testfälle und Sollwerte definieren. Synthetische Testdaten aus Datenmodellen und Fachregeln erzeugen; Seed, Generatorversion, Schema und erwartete Ergebnisse sichern.
- Unit-, Integrations- und Browser-Tests tatsächlich ausführen. Chrome und Firefox auf dem konkreten Single-HTML-Build testen, einschließlich vorgesehenem Offline-/file-Modus. Browseridentität und alle Nachweise speichern. Nicht ausgeführte oder instabile Tests nicht als bestanden kennzeichnen.
- Keine Pflichtprüfungen oder Sollwerte abschwächen, um Fehler zu verdecken. Änderungen an fachlichen Kriterien erfordern autorisierte Revision und unabhängigen Review.
- Nach jeder relevanten Änderung Funktionsweise, Datenmodell, Schnittstellen, Spezifikation, Traceability, Testfälle und Changelog aktualisieren. Historische Berichte unverändert lassen. Kandidaten und freigegebenen Stand unterscheiden.

## UI und Release

- Eine klare Hauptaktion pro Ansicht; Details auf Abruf. Vorschau und Benutzerziel im Mittelpunkt. Keine dauerhaft sichtbaren technischen Statuswände. Zugängliche Interaktion und verständliche Fehler-/Ladezustände. Mockdaten nicht als echte Daten ausgeben.
- Git-Zwischenstände intern nach jedem Zyklus. Offizielles Release nur bei bestandenen Pflichtprüfungen, konsistentem Wissen, fachlicher Abnahme und Benutzerfreigabe. SemVer, Tag, Manifest und Release Notes; keine historischen Tags ändern. Externe Push-/PR-/MR-/Release-Aktionen nur autorisiert. Plattform- und Zielprojekt-Repositories strikt getrennt.

## Sicherheit und Deployment

- Generierten/importierten Code, Tests, npm-Skripte und Git-Inhalte niemals im API-/Worker-Sicherheitskontext ausführen. Separater Runner-Host, ephemere Sandbox pro Job, keine Produktionssecrets, kein Host-Socket, begrenzte Ressourcen und standardmäßig kein Netzwerk. Kein unsicherer Fallback.
- Uploads, Pfade, Git-URLs, Tool-Aufrufe, Runner-Leases, Artefakte und Outputs validieren. Keine Secrets in Git/Logs/HTML. Auth und projektbezogene Autorisierung ab dem ersten Meilenstein. Preview auf separater Site ohne Studio-Cookies; kein beliebiger Proxy zu internen Ressourcen.
- Dokploy Compose: persistente Named Volumes, private DB, Migrationen vor App-Start, Liveness/Readiness, graceful shutdown, überprüfter Backup/Restore. Keine flüchtigen Checkouts als Datenablage.

## Definition of Done für Plattformänderungen

Code und relevante Tests, Dokumentation und ADRs aktualisiert; Tests tatsächlich ausgeführt und Ergebnis dokumentiert; keine neuen kritischen Sicherheits- oder UX-Probleme; Migration/Upgrade/Recovery berücksichtigt; keine unwahren Aussagen über Funktionalität oder Prüfstatus. Nicht überprüfte Punkte und Blocker explizit ausweisen.

## Ergänzung 0.1.0

`rules/coding/AGENTS.md` konkretisiert die gewünschte objektorientierte, kleinteilige Programmierung. `docs/IMPLEMENTATION_STATUS.md` beschreibt den tatsächlich vorhandenen Umfang; die Bauspezifikation bleibt das Zielbild. Nicht verfügbare Funktionen dürfen in der UI nicht als implementiert erscheinen. Der aktuelle Stand ist ein Entwicklungs-/Staging-Grundsystem, kein produktiv freigegebenes System.

## Ergänzung 0.2.0

Lies `docs/IMPLEMENTATION_STATUS.md` und `docs/ACCEPTANCE.md` vor dem nächsten Bauabschnitt. Der integrierte Kernprozess nutzt eine eigene persistente PostgreSQL-Queue, Polling, rollenbasierte Modelladapter, einen deterministischen JS-Bundler und einen getrennten Browser-Runner. Keine nicht ausgeführte Prüfung als bestanden melden. Genehmigte Tests und Sollwerte bei Folgeversionen erhalten, Testdaten und Berichte versionieren. Kandidaten in getrennten Run-Workspaces halten. Release nur bei exakter Build-Prüfsumme, bestandenen Pflichtprüfungen und ausdrücklicher Benutzerabnahme. Externe Repo-Operationen niemals automatisiert mergen oder force-pushen. Keine Zugangsdaten oder Produktivdaten im Repository. Die vollständige Bauspezifikation bleibt das Ziel; dokumentierte Abweichungen nicht verschweigen.


## Verbindliche Stabilisierung ab 0.3.0

- Freigegebene Anforderungen als eigenständige Liste unverändert für Testplanung verwenden. Bei aktivem Testplan-Gate erst nach dessen Freigabe implementieren.
- Validierte Fixtures und Sollwerte vor Coding speichern; Pflichtfälle und Regressionen nicht stillschweigend löschen.
- Release nur mit reproduziertem Build und unveränderter Evidenz (Manifest / Hashes). Benutzerregeln nicht überschreiben.
- Git-Übertragung nur nach projektbezogener Ziel-Freigabe, privater Repository-Prüfung, Historien-Scan und ausdrücklicher Übertragungsbestätigung. Scannergrenzen dokumentieren.
- Keine produktive Freigabe ohne Lockfile, npm ci, vollständigen Build, reale Integrations- und Sicherheitsabnahme.
- Neue Klassen haben eine klar abgegrenzte Verantwortung; komplexe Abläufe in kleine, testbare Methoden gliedern. Historische Berichte und Originalversionen schützen.

## Verbindliche Testarchitektur ab 0.4.0

Lies `rules/testing/AGENTS.md`, `rules/testing/profiles.json` und `docs/TEST_FACTORY_0.4.0.md`. Fachlicher Plan ohne Selektoren, n:m-Anforderungsbezug, feste allgemeine Qualitätsfälle, unveränderliche Planrevisionen mit Fixtures, manuelle/Import-Quellen schützen, technische Zuordnung erst am tatsächlichen Build; technische Fehler getrennt vom Sollwertfehler. Alte ausführbare Tests nur als Laufzeit-/Kompatibilitätsformat verwenden. Historische Berichte erhalten.

## Dokploy-Deployment ab 0.4.2

- Kanonische Compose-Datei: `docker-compose.yml` im Repository-Root. Keine parallele veraltete Compose-Datei. Domainzuordnung in Dokploy: api:3000, preview:3001; nur diese Dienste an `dokploy-network`. DB und Migration privat, Worker mit eigenem Egress. Keine Host-Port-Mappings und kein Docker-Socket auf dem Hauptserver.
- Direkter Compose-Build vom gewählten GitHub-Branch. Git in der Build-Phase installieren; bei fehlendem Lockfile nur im Staging-Modus (`REQUIRE_LOCKFILE=0`) initial auflösen, anschließend stets npm ci, vollständiger Build und Tests. Vorhandenes Lockfile nicht automatisch reparieren. Produktion verlangt geprüftes, eingechecktes Lockfile und `REQUIRE_LOCKFILE=1`. Optionaler GitHub-Verify-Workflow liefert Lockfile-Artefakt und Wegwerf-Compose-Smoke ohne Branch-Schreibrechte. Betriebsanleitung: `DEPLOYMENT_DOKPLOY.md`.
- Status von CI und Live-Abnahme ausdrücklich von lokalen Tests unterscheiden.
