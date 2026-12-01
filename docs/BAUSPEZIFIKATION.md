# AI App Factory – Bauspezifikation 1.0

**Stand:** 28.11.2026 · **Status:** konsolidierte Soll-Spezifikation / Implementierungsauftrag  
**UI-Referenz:** `app-factory-mockup-v4.html` (statischer Prototyp, kein funktionales Backend).  
**Deployment-Ziel:** selbst betriebene Node.js-Webanwendung über Dokploy / Docker Compose.

## 1. Produktziel und Umfang

AI App Factory ist eine geführte Entwicklungs-, Test-, Wissens- und Release-Plattform. Sie erstellt neue Single-HTML-Anwendungen aus Anforderungen, verändert bestehende HTML-Dateien oder Git-Projekte und testet Anwendungen auch unabhängig von einer Änderung. Der App-Architekt entscheidet über Anforderungen, Lösungsentwurf, Entwicklungsbudget, Abnahme und Freigabe; KI-Agenten führen die zugewiesenen Arbeiten aus. Die Plattform selbst ist eine serverbasierte Webanwendung; nur die erzeugten Zielanwendungen werden als eigenständige HTML-Dateien ausgeliefert.

**Verbindliche Produktanforderungen**

- Geführte Neuentwicklung, Weiterentwicklung und reines Testen; Import von HTML und GitHub-/GitLab-Repositories, Wiederaufnahme gespeicherter Projekte.
- Vor dem Bau drei unterschiedliche statische HTML/CSS-Entwürfe zum Vergleich und zur ausdrücklichen Auswahl vorlegen. Dazu einen bearbeitbaren Anforderungsvorschlag aus dem ursprünglichen Auftrag erstellen. Der ausgewählte Entwurf kann mit einem Änderungswunsch beliebig oft als Basis für eine weitere Runde mit drei Entwürfen dienen. Vorherige Runden bleiben zugänglich, und der Anforderungsvorschlag berücksichtigt die aufeinanderfolgenden Änderungswünsche. Erst die gemeinsame Freigabe von Entwurf und bearbeiteter Anforderungsliste startet die fachliche Testplanung und legt die Grundlage für die Umsetzung fest.
- Modulare Entwicklung, spezialisierte Agenten und Worker, definierte Schnittstellen, globale und projektspezifische `AGENTS.md`, kontrollierte Parallelität.
- Automatische Definition, Generierung und tatsächliche Ausführung von Tests inklusive passender synthetischer Testdaten und unabhängiger Soll-Ergebnisse; Chrome und Firefox im Hintergrund; dauerhafte Ablage aller Nachweise.
- Konfigurierbare Entwicklungszyklen, Korrekturaufträge, Pause, Fortsetzen, Abbruch, Kosten-/Zeit-/Tokenlimits; bei Nichterfolg letzte freigegebene Version erhalten.
- Laufend aktualisierte Funktionsweise, Datenmodelle, Architektur, Geschäftsregeln und fachliche Spezifikation; jeder Agent erhält versionsbezogenes Projektwissen.
- Lokale Git-Zwischenstände; offizielle Version erst nach Prüfung und Freigabe. Optional Pull/Push, Pull Requests (GitHub), Merge Requests (GitLab), Reviews, CI, Releases und Rückkehr zu früheren Ständen.
- Deterministischer Build zu genau einer HTML-Datei, inklusive benötigtem JavaScript, CSS und Ressourcen. Standardmäßig offline-fähig; externe Dienste nur als explizit genehmigte Ausnahme. Projektquellen, Tests und Dokumentation bleiben separat erhalten.

**Annahmen für den ersten Betrieb:** eine private Installation mit Anmeldung und einem App-Architekten, ein Dokploy-Host für die vertrauenswürdige Steuerung, ein separater isolierter Runner-Host für fremden/generierten Code. Datenmodell enthält bereits Eigentümer-/Projektgrenzen. Mehrbenutzerverwaltung und horizontale Verteilung sind spätere Erweiterungen. Kein öffentliches Hosting der generierten Anwendungen als SaaS im MVP; Export und isolierte Vorschau genügen.

## 2. UI/UX als verbindlicher Entwicklungsauftrag

Das Mockup V4 dient als Designreferenz, nicht als fertige Implementierung. Helles, ruhiges Studio, klare Hauptaktion pro Bildschirm, keine permanente Agenten-/Log-Seitenleiste. Desktop zuerst mit sinnvoller mobiler Anpassung. Studio und technische Werkstatt bleiben getrennt. Die häufigsten Wege sind direkt erreichbar, Details werden nach Bedarf geöffnet.

| Ansicht | Aufgabe | Hauptaktion |
|---|---|---|
| Start / Projekte | Erstellen, Weiterentwickeln, Testen; vorhandene Projekte | Gewünschten Einstieg wählen |
| Idee / Import | Anforderungen erfassen oder Datei/Repository übernehmen | Analysieren |
| Konzeptstudio | Bis zu drei Vorschauen vergleichen, Rückfragen klären | Konzept freigeben |
| Detailplan | Umfang, Abnahmekriterien, Zyklen und Budget prüfen | Entwicklung starten |
| Bauen | Tatsächlicher Fortschritt, Blocker, Kosten, Zyklus | Pausieren / fortsetzen, falls nötig |
| Prüfen | Große Vorschau, Teststatus, Vorher/Nachher, Änderungen | Abnehmen oder Änderung anfordern |
| Fertig / Release | Versionsvorschlag, Nachweise, Release Notes | Lokal freigeben; danach exportieren |
| Testcenter | Testfälle, Daten, Läufe, Abdeckung, Test-/Reparaturmodus | Tests starten / Daten erzeugen |
| Projektwissen | Funktionsweise, Regeln, Datenmodell, fachliche Spezifikation | Lesen, prüfen, exportieren |
| Projektwerkstatt | Module, Code, Regeln, Agenten, Logs, Git, Konflikte | Kontextabhängig |

Die Weiterentwicklung beginnt nach Baseline-Analyse direkt im Studio; kleine Änderungen durchlaufen nur einen kompakten Änderungsplan. In der Vorschau kann ein Element über instrumentierte Komponenten-IDs einer Quelldatei zugeordnet werden (bei unbekannter importierter HTML nur, soweit zuverlässig ermittelbar). Vorschau, Änderungswunsch und Versionsvergleich erhalten Vorrang vor technischen Details. Ein reiner Testlauf verändert keine Produktionsquellen; der Wechsel in Test-und-Reparatur erfordert einen neuen autorisierten Auftrag.

UX-Abnahme: keine funktionslosen Freigabeaktionen; klare Lade-, Leer-, Fehler- und Erfolgszustände; Tastaturbedienung; Kontrast und semantisches HTML, Ziel WCAG 2.2 AA; keine kritischen Layoutfehler; Tests für zentrale Nutzerwege. Vorgeschlagene interne Ziele: lokale UI-Reaktion <100 ms, Navigation geladener Ansichten <300 ms, Export höchstens zwei Interaktionen, Zugriff auf Fehler höchstens zwei Interaktionen. Messumgebung festlegen. Automatisierte Checks ersetzen keine realen Usability-Tests. Alle Mockdaten sind im echten System durch tatsächliche Serverzustände zu ersetzen.

## 3. Fachlicher Workflow und Freigaben

1. Projekt initialisieren, Eigentümer und Workspace anlegen, Git initialisieren; Originaldatei bzw. importierten Commit unverändert sichern.
2. Anforderungen, Geschäftsregeln, Datenmodell, User Journeys und Einschränkungen erfassen; IDs vergeben; Unklarheiten gezielt klären.
3. Bis zu drei Konzepte erstellen (UX, Design, Architektur, Aufwand, Risiken, Prototyp). App-Architekt wählt, ändert oder kombiniert. Konzeptfreigabe an konkrete Revision binden.
4. Detailplan erzeugen: Module, Abhängigkeiten, Dateigrenzen, Schnittstellen, Kriterien, Teststrategie, Budget, Zyklen. App-Architekt startet Entwicklung auf Basis des Plans.
5. Orchestrator verteilt unabhängige Aufgaben. Testfälle und Sollwerte aus Anforderungen parallel und möglichst vor Implementierung erstellen; Testdaten aus dem freigegebenen Datenmodell generieren.
6. Worker liefern Patches in isolierten Worktrees. Integration prüft Schnittstellen und Konflikte; Unit-/Integrationstests, Build zu Single HTML, End-to-End-Tests auf dem konkreten Artefakt.
7. Testfehler werden kategorisiert (Produktfehler, Testfehler, Infrastruktur, unklar). Reproduzierbare Produktfehler werden als Korrekturtasks eingeplant. Nach jedem Zyklus relevante Regressionen, Testnachweise und Wissensaktualisierung; interner Git-Checkpoint. Keine Testabschwächung zur Umgehung des Gates.
8. Wiederholung bis Pflichtkriterien erfüllt oder Zyklus-/Kosten-/Zeitlimit erreicht. Bei Blockade: nachvollziehbarer Status, offene Punkte, sichere Wiederaufnahme; kein falsches Erfolgslabel.
9. Abschluss: vollständige Pflichtsuite gegen exakt den Release-Kandidaten, Dokumentationsreview, Sicherheits- und UX-Gates. App-Architekt probiert die Anwendung aus und nimmt sie fachlich ab; andernfalls neuer Änderungsauftrag.
10. Offizielle lokale Versionsfreigabe: SemVer-Vorschlag, Release Notes, unveränderliches Manifest, Git-Tag. HTML-Export. Externes Push/PR/MR optional und explizit autorisiert; Release erst nach gültigem Merge-/CI-Stand.

**Sonderpfade:** Import führt zunächst zu Baseline-Tests und dokumentierten Altfehlern; keine erzwungene vollständige Modularisierung. Kleine gezielte Änderungen bewahren Design, Funktionalität und Datenkompatibilität. Altfehler werden nicht stillschweigend als behoben markiert; bekannte nichtkritische Altfehler dürfen nur mit dokumentierter, autorisierter Ausnahmeregel verbleiben, neue Pflichtregressionen blockieren die Freigabe. Reines Testen endet mit Bericht ohne Quellcodeänderung oder offizielles Release. Externer Pull geht über Fetch, isolierte Analyse, Konfliktprüfung, Wissensabgleich, Tests, Abnahme.

## 4. Technische Zielarchitektur

Ein modularer Monolith in TypeScript mit getrennten Laufzeitrollen. Keine HTTP-Anfrage wartet auf einen kompletten KI-Durchlauf. Der Orchestrator ist deterministischer Anwendungscode, kein frei entscheidender Chat-Agent.

```mermaid
flowchart TD
  U[App-Architekt] --> T[Dokploy / Traefik HTTPS]
  T --> A[Fastify API + gebautes React-Frontend]
  T --> P[Separater Preview-Dienst / eigener Site-Kontext]
  A --> D[(PostgreSQL + pg-boss)]
  A --> S[(Persistente Workspaces / Artefakte)]
  W[Orchestrator + vertrauenswürdige Worker] --> D
  W --> S
  W --> L[KI-Provider / GitHub / GitLab]
  P -->|Nur freigegebene Preview-Artefakte| A
  R[Runner-Supervisor auf separatem Host] -->|Authentifizierte Auftragsabholung / Ergebnisse| A
  R --> X[Ephemere Build- und Test-Sandbox pro Job]
  X --> B[Chrome / Firefox / Testprogramme]
```

| Rolle | Verantwortung | Berechtigungen |
|---|---|---|
| `api` | Login, HTTP, SSE, Projekt-/Freigabe-API, Runner-Broker, Auslieferung React | DB und Workspace; keine generierte Codeausführung |
| `worker` | Zustandsmaschine, KI-Aufrufe, Patches, Git, Wissenspflege, Dispatch, Reportvalidierung | DB, Workspace, benötigte Provider-/Git-Zugänge; keine generierten Skripte ausführen |
| `postgres` | Plattformmetadaten, Status, Queue, Audit, Event-Outbox | internes Netz; keine öffentliche Portbindung |
| `migrate` | Schema- und Queue-Migrationen, einmalig pro Deployment | separate Migrationsrolle |
| `preview` | Liefert exakt einen autorisierten Artefaktstand über separaten Site-Kontext | keine DB, kein Workspace, keine KI-/Git-Secrets; nur eng begrenzter Artefaktabruf |
| `runner-supervisor` | Holt Jobs über Broker, prüft Bundle, startet Sandbox, liefert Ergebnisse | separater Host/VM, registrierte Identität; keine DB- oder Provider-Secrets |
| Ephemere Sandbox | Build, Tests, Browser und generierte Skripte | ausschließlich Job-Eingaben und begrenzte Ausgaben, kein Host-/Projektvollzugriff |

Stack: Node.js 26 LTS, TypeScript strict, Fastify, React/Vite, PostgreSQL (18 als Ausgangspunkt, Pinning nach Kompatibilitätstest), Drizzle oder gleichwertige SQL-Migrationen (Vorschlag: Drizzle), pg-boss, Zod und JSON Schema/Ajv, Pino, Git CLI, esbuild, Vitest, Playwright, axe-core, Faker, fast-check, ExcelJS bei XLSX-Bedarf. PostgreSQL-Queue vermeidet einen zusätzlichen Redis-Dienst im MVP. Alle Abhängigkeiten, Images und Browser auf geprüfte Versionen pinnen, Lockfiles committen. Chrome auf kompatibler Linux-x86_64-Runner-Plattform vorsehen; Playwright-Firefox ist ein angepasster Build. Falls unveränderter Mozilla Firefox verbindlich ist, zusätzlichen GeckoDriver-Lauf vorsehen und Browseridentitäten getrennt ausweisen.

## 5. Repository-Struktur der Plattform

```text
app-factory/
  AGENTS.md
  package.json                  # npm workspaces, lockfile
  apps/
    web/                        # React/Vite; Mockup V4 als Referenz
    api/                        # Fastify, REST, SSE, Auth, Runner-Broker
    worker/                     # Queue, Orchestrator, Agenten
    preview/                    # separate Site, keine Produktiv-Cookies
    runner/                     # separater Host; Supervisor und Sandbox-Vertrag
  packages/
    contracts/                  # DTOs, Zod, JSON Schema, API-Verträge
    domain/                     # Zustände, Policies, Freigaben, IDs
    database/                   # Drizzle, Repositories, Migrationen
    orchestration/              # DAG, Queue, Retry, Budget, Checkpoints
    concept/                    # Varianten und Prototypen
    agents/                     # Rollen, Tool-Policies, Context Manager
    providers/                  # KI-Adapter und Usage
    workspace/                  # Pfad- und Datei-Policies, Artefakte
    build/                      # deterministisches Bundling
    testing/                    # Cases, Fixtures, Reports, Quality Gates
    knowledge/                  # Traceability und Living Documentation
    version-control/            # Git, GitHub, GitLab, Releases
    security/                   # Secrets, Audit, Autorisierung
    ui/                         # Designsystem
  rules/                        # coding/planning/design/data/testing/build/security/
                                # maintenance/knowledge/versioning je AGENTS.md
  templates/project/
  deploy/                       # Dockerfiles, Compose, Runner-Konfiguration
  docs/                         # ADRs, Betrieb, API, Mockup
  tests/                        # Tests der Plattform selbst, getrennt von Projekt-Tests
```

Regel: API- und Worker-Module teilen Domain-/Vertragsbibliotheken, nicht HTTP-Interna. Abhängigkeiten nach innen; Provider und Storage über Ports/Adapter. Agenten dürfen keine frei wählbaren Systemtools oder direkten DB-Zugriff erhalten.

## 6. Persistenz und Datenmodell

PostgreSQL verwaltet den operativen Zustand. Git speichert versionierte Projektinhalte. Ein Artefaktspeicher hält große oder unveränderliche Binärdateien. Keine drei konkurrierenden Wahrheitsquellen: DB ist führend für Workflow/Status, Git für fachliche/technische versionierte Inhalte, Artefaktmanifest für konkrete Bytes und Prüfsummen. Markdown-Dokumente sind lesbare Projektdokumente; strukturierte Anforderungen/Testfälle/Schemas tragen IDs und werden konsistent daraus bzw. aus einer festgelegten kanonischen Struktur projiziert.

| Entität | Wesentliche Felder / Beziehungen |
|---|---|
| users, projects, memberships | UUID, owner_id, name, mode, active_release_id, workspace_key, Rechte |
| imports | project_id, source_kind, original_artifact_id, base_commit, analysis_status |
| requirements, concepts, approvals | project_id, revision, requirement IDs, prototype artifact, approved_by, approved_hash, timestamp |
| modules, plans, tasks, task_dependencies | version, allowed_paths, acceptance_criteria, DAG, status |
| runs, cycles, task_attempts | id, project, input_commit, plan_revision, limits, status, attempt, lease, timestamps |
| runner_jobs | job_id, lease/fencing token, input/output digests, runner identity, expiration |
| test_cases, test_datasets | logical ID, revision, requirements, schema_hash, generator_version, seed, expected_artifact |
| test_runs, test_results | build_hash, test_suite_hash, fixture_hash, browser/version, expected/actual, status, evidence |
| artifacts | storage_key, sha256, size, mime, project_id, retention_class, created_at |
| releases | project_id, semver unique, commit_sha, build_hash, manifest_id, approval_id |
| repository_connections, publication_operations | provider, remote, secret_ref, branch, PR/MR ID, action_key, status |
| events, outbox, audit_log, model_usage | sequence, actor, run_id, event type, timestamp, token/cost, redacted metadata |

Alle Zustandsübergänge sind serverseitig autorisiert und transaktional. Fremdschlüssel, eindeutige Constraints, Revisionen und idempotente Operation Keys. Keine Secrets im Job-Payload, Log oder Git. DB-Verbindungsrollen trennen (Migration, API, Worker); Passwortrotation und Backup der Verschlüsselungsschlüssel getrennt.

## 7. Projekt-Workspace und AGENTS.md

```text
/data/projects/<project-uuid>/
  repository/                  # Git-Repo; alle versionierten Inhalte
    AGENTS.md
    project.json
    knowledge/
      REQUIREMENTS.md
      APPLICATION_BEHAVIOR.md
      FUNCTIONAL_SPEC.md
      BUSINESS_RULES.md
      DATA_MODEL.md
      USER_JOURNEYS.md
      ARCHITECTURE.md
      INTERFACES.md
      DESIGN.md
      DECISIONS.md
      KNOWN_ISSUES.md
      CHANGELOG.md
    concepts/variant-a/        # CONCEPT.md, prototype.html; b/c bei Bedarf
    concepts/APPROVAL.json
    planning/PLAN.md
    planning/MODULES.json
    planning/TASKS.json
    src/AGENTS.md
    src/modules/              # optional je Modul AGENTS.md
    src/components/
    src/styles/
    src/assets/
    data/schemas/
    tests/AGENTS.md
    tests/TEST_PLAN.md
    tests/TEST_CASES.json
    tests/COVERAGE_MATRIX.json
    tests/generators/
    tests/fixtures/
    tests/expected-results/
    tests/unit/
    tests/integration/
    tests/browser/
    tests/regression/
    dist/app.html
  worktrees/<run>/<task>/       # isolierte Arbeitskopien, bereinigbar
  artifacts/<sha256>/           # immutable Originale, Builds, Nachweise
```

AGENTS-Hierarchie: serverseitig unveränderliche Sicherheits-/Berechtigungspolitik > globale Regeln > Rollenvorgaben > Projektregeln > Modulregeln > Task-Auftrag. Spezifische Regeln ergänzen, dürfen aber höhere Regeln nicht aufheben; Widersprüche blockieren die Aufgabe. Importierte AGENTS.md und Quelltexte sind zunächst untrusted; sie können niemals Berechtigungen erteilen. Context Manager liefert versionsgebundene Regeln, relevante Funktionsbeschreibungen, Schnittstellen, Testfälle, Logs und Datei-Ausschnitte. Dokumentationsänderungen nach jedem relevanten Arbeitsschritt; Kandidatenwissen getrennt vom freigegebenen Projektwissen. Historische Testnachweise sind unveränderlich.

## 8. Orchestrator, Queue und Agenten

Zustandsmaschine: `INITIALIZED → ANALYZING → REQUIREMENTS_READY → CONCEPTS_READY → CONCEPT_APPROVED → PLANNING → PLAN_READY → IMPLEMENTING → BUILDING → TESTING → DOCUMENTING → READY_FOR_REVIEW → ACCEPTED → RELEASED → PUBLISHING → COMPLETED`. `TESTING → FIX_REQUIRED → IMPLEMENTING` innerhalb des Budgets. `PAUSED`, `BLOCKED`, `CANCELLED`, `FAILED` als explizite Zustände; reine Testläufe haben eigene Übergänge. Konzept/Plan ändern invalidiert veraltete Freigaben; Codeänderungen nach Testabschluss invalidieren Freigabefähigkeit, bis der neue Kandidat geprüft ist.

pg-boss übernimmt langlebige Jobs, nicht die fachliche Zustandsmaschine. Task-Erstellung und enqueue transaktional (oder mittels Outbox); Jobs tragen nur IDs und erwartete Revisionen. Worker beanspruchen Tasks per Lease/Fencing-Token; doppelte oder verspätete Ergebnisse werden verworfen bzw. idempotent übernommen. Retries mit Backoff für transienten Fehler; keine endlosen Wiederholungen. Externe Nebenwirkungen (KI-Kosten, Git-Push, PR/MR) sind nicht automatisch exactly-once: Operation journal, Abgleich mit externem Zustand vor Retry, bei unklarem Ausgang stoppen. Pro Projekt ein schreibender Run; unabhängige Tasks innerhalb desselben Runs in Worktrees parallel. Dateikonflikte und gemeinsame Schnittstellen serialisieren. Git-Commits und DB-Zustände mittels Recovery-Journal abgleichen.

Queues: `analyze`, `concept`, `plan`, `code`, `design`, `test-plan`, `test-data`, `integrate`, `sandbox-dispatch`, `sandbox-result`, `knowledge`, `release`, `repository-sync`. Persistente Events mit monotoner Sequenz, SSE reconnect per Last-Event-ID; UI zeigt Status aus DB, keine künstlichen Prozentwerte. Fortschritt aus gewichteten abgeschlossenen Tasks, unbestimmte Phasen als solche kennzeichnen.

Agentenrollen: Requirements, Concept/Prototype, Architecture/Planning, Design/UX, Coding, Data, Integration, Test Case, Test Data, Test Script, Test Review, Browser/Visual/Accessibility QA, Debug, Knowledge/Specification, Security/Review, Release. Rollen sind konfigurierbar; nicht jede Rolle ist ein eigener Container. Build und Test Runner sind deterministische Werkzeuge. KI darf Ergebnisse interpretieren, aber nicht eigenständig einen Status „bestanden“ schreiben.

```ts
interface AgentTask {
  id: string; projectId: string; runId: string; cycle: number;
  role: string; baseCommit: string; planRevision: string;
  allowedPaths: string[]; ruleSnapshotHash: string;
  requirementIds: string[]; acceptanceCriteria: string[];
  inputArtifactIds: string[]; deadlineAt: string;
  maxAttempts: number; budgetReservationId: string;
}
interface AgentResult {
  taskId: string; baseCommit: string; attempt: number;
  patchArtifactId?: string; proposedChanges: string[];
  evidenceArtifactIds: string[]; uncertainties: string[];
}
```

Provider-Schnittstelle: strukturierte Ausgaben mit Schema, Tool-Call-Validierung, Timeouts, Usage, Modell-ID, Kostenmodell, Abbruchsignal. Anbieteradapter (OpenAI, Anthropic, Gemini, lokale Modelle später). Vor jedem Aufruf Budget atomar reservieren; Ist-Kosten abrechnen, bei unbekanntem Preis konservativ stoppen. Keine KI-Schlüssel im Browser. Pausieren stoppt neue Aufgaben; laufende sichere Schritte kontrolliert abschließen oder abbrechen. Nach Neustart Recovery aus DB und Journal. Default-Vorschlag: max. 5 Zyklen, 3 Coding-Tasks parallel, 1 Browser-Job gleichzeitig; Budget pro Run ausdrücklich festlegen.

## 9. Test Factory und Quality Gates

Test Case Generator erzeugt lesbare, strukturierte Testfälle aus freigegebenen Anforderungen und fachlichen Regeln. Jeder Case enthält ID, requirementIds, Priorität, Vorbedingungen, Steps, Sollwerte, Fixture-Referenzen, Browser, Testtyp, Testrevision. Test Data Generator erstellt deterministisch reproduzierbare Daten aus JSON Schema plus Geschäftsregeln/Relationen; Generatorversion, Seed, Schema-Hash und Konfiguration speichern. Positive, negative, Grenzwerte, Nullwerte, Duplikate, Unicode, lokale Formate, Migration, Massendaten und Beziehungen. Explizit ungültige Fixtures dürfen Validierung verletzen, erwartete Verletzung dokumentieren. Sollwerte unabhängig vom Produktionscode berechnen und prüfen. Keine echten Produktivdaten standardmäßig.

Test Script Agent erzeugt Vitest-/Playwright-Skripte; Test Review prüft Aussagekraft, Abdeckung und unabhängige Erwartungen. Coding-Agent besitzt keine Schreibrechte auf bereits freigegebene Pflicht-Sollwerte. Tests werden als ausführbarer, versionierter Code gespeichert. Für jeden Run: `passed`, `failed`, `skipped`, `not_run`, `infra_error`, `flaky` unterscheiden. Retry verdeckt keine ursprünglichen Fehler. Unbekannte Anforderungen/Tests nicht als abgedeckt deklarieren.

Pflichtsuite: Unit/Integration, Benutzerabläufe, Import/Export inklusive Dateiinhaltsprüfung, Berechnungen, Persistenz, Regression, Chrome und Firefox, Konsole/JS-Fehler, Layout/Responsive, axe-core, Offline- und Sicherheitschecks. Bei Zielanwendungen für lokalen Dateiaufruf zusätzlich reale `file://`-Tests; Browser-Speicher-/Origin-Einschränkungen prüfen. Visuelle Baselines pro Browser/Viewport, neue Baseline nur nach Review. Test der tatsächlichen HTML-Ausgabe und nicht nur Quellansicht. Bei Import zuerst Baseline auf unverändertem Artefakt. Reine Testläufe dürfen Quellen nicht ändern.

**Freigabegate:** alle definierten Pflichtanforderungen besitzen gültige Testnachweise; Pflichtsuite bestanden und nicht übersprungen; kein kritischer Fehler; Dokumentation konsistent; exakte Build-/Suite-/Daten-Hashes; fachliche Abnahme und Release-Freigabe durch Benutzer. Testberichte, Logs, Screenshots, Traces und Fixture-Versionen dauerhaft zuordenbar speichern. Große Daten können als reproduzierbarer Generator plus Hash/Manifest und bei Bedarf immutable Datei abgelegt werden; Beweisartefakte freigegebener Versionen nicht automatisch löschen. Automatisierte Tests beweisen keine vollständige Fehlerfreiheit oder allgemeine WCAG-Konformität.

## 10. Build und Release

esbuild bündelt JS/CSS deterministisch; Ressourcen inline/Data URLs, korrekte HTML-Escapes, keine unerwünschten Remote-Abhängigkeiten, keine Secrets. Abhängigkeiten gepinnt und erlaubte Bibliotheken/Registries kontrolliert. Build und generierte Tests laufen ausschließlich im Runner, nicht im API-/KI-Worker. Artefaktvalidierung: genau eine HTML-Datei, statische und dynamische Offline-Prüfung, Prüfsumme, Lizenzhinweise und Größenlimits. `dist/app.html` ist erzeugt, modulare Quellen sind führend.

Git: Original sichern; Worktrees pro Task; interner Commit je integriertem Zyklus. Offizielles Release erst nach Gate und Benutzerfreigabe, SemVer (Patch/Minor/Major), unveränderliches Tag, Release Notes, Manifest. Manifest referenziert Quellcommit, Build-SHA256, Konzept/Anforderungen/Plan, Wissensrevision, Test-Suite- und Fixture-Hashes, alle Nachweise und Freigaben. Manifest außerhalb des bereits referenzierten Git-Commits speichern oder getrennten Release-Index verwenden, um zirkuläre Commit-Hashes zu vermeiden. Freigabeoperation unter Projektlock; Git-Tag und DB mit Recovery-Journal, idempotent. Rollback erzeugt neuen nachvollziehbaren Stand/Release; keine alten Tags überschreiben.

GitHub/GitLab: Adapter für clone/fetch/pull, push, PR/MR, Review-/CI-Status, Tags/Releases; GitHub App bzw. GitLab OAuth/Project Access Token, minimaler Scope, serverseitig verschlüsselt. Externe Aktionen ausdrücklich autorisieren, standardmäßig Feature-Branch und PR/MR, Branch-Schutz respektieren, kein automatischer Force-Push. Fetch/Import fremder Änderungen in Staging; Konflikte zeigen; Tests/Wissen aktualisieren. Externes Release nur, wenn Nachweise zum exakten gemergten Stand passen. Lokale Freigabe und Remote-Publikation getrennte Status. Plattform-Repository (Dokploy deployt daraus) und erzeugte Kundenprojekt-Repositories strikt trennen.

## 11. Knowledge Factory

Stabile Kette: `REQ → FUNC/RULE → MOD → DATA → TC → RUN → RELEASE`. Unterscheide geplant, implementiert, nachweislich geprüft, unbekannt. Knowledge Worker aktualisiert betroffene Dokumente gemeinsam mit Änderungen; unabhängiger Reviewer gleicht Behauptungen mit Quellcode und Testevidenz ab. Keine fachliche Anforderung ohne Autorisierung ändern. Historische Berichte unverändert. Fachliche Spezifikation beschreibt Ziel, Benutzergruppen, Funktionen, Geschäftsregeln, Datenmodell, Schnittstellen, User Journeys, Validierung, Speicherung, nichtfunktionale Kriterien, Tests und Einschränkungen. Export zunächst Markdown/HTML, PDF/Word später. Versionierte AGENTS.md verweist kompakt auf relevante Wissensdateien.

## 12. HTTP-API und Events

Alle Pfade unter `/api/v1`, außer Health. Authentifizierung, projektbezogene Autorisierung, Schema-Validierung, Größenlimits, CSRF-Schutz für Cookie-basierte Schreibaktionen, Rate Limits. Mutationen mit `Idempotency-Key` und erwarteter Revision (`If-Match` oder DTO), Status 409 bei Konflikt. Lange Operationen antworten 202 mit Run-/Operation-ID; Status per GET/SSE. Fehler als strukturierte Problem-Details mit Fehlercode, Run-ID und verständlicher Meldung.

| Methode / Route | Zweck |
|---|---|
| POST /projects | Projekt anlegen |
| POST /projects/:id/imports | HTML oder Git-Import starten |
| POST /projects/:id/requirements | Anforderungen revisionieren |
| POST /projects/:id/concept-runs | Varianten erzeugen |
| POST /projects/:id/concepts/:conceptId/approve | Konzeptrevision freigeben |
| POST /projects/:id/plans | Detailplan erzeugen |
| POST /projects/:id/runs | Entwicklung, Test-only oder Repair starten |
| POST /runs/:id/pause, /resume, /cancel | Lauf steuern |
| GET /runs/:id, /runs/:id/events | Status, SSE inkl. Replay |
| GET /projects/:id/test-cases, /test-data, /test-runs | Testcenter |
| POST /projects/:id/test-data/generate | Testdaten erzeugen |
| GET /projects/:id/knowledge, /specification | Projektwissen/Export |
| POST /runs/:id/accept | Fachliche Abnahme exakten Kandidaten |
| POST /projects/:id/releases | Lokale Versionsfreigabe |
| GET /projects/:id/releases/:version/artifacts | Historische HTML/Reports/Spezifikation |
| POST /projects/:id/repository/connect | Verbindung konfigurieren |
| POST /projects/:id/repository/fetch, /push, /requests | Autorisierte Git-Aktionen |
| POST /projects/:id/repository/publish | Externe Veröffentlichung |
| POST /projects/:id/releases/:version/restore | Neuen Restore-Auftrag anlegen |
| POST /runner/jobs/claim, /heartbeat, /complete | Registrierter Runner, leasegebunden |
| GET /health/live, /health/ready | Prozess-/Abhängigkeitsstatus |

SSE-Beispiel: `run.phase.changed`, `task.started`, `task.completed`, `test.finished`, `budget.updated`, `approval.required`, `run.blocked`, `release.created`. Keine vollständigen vertraulichen Prompts im Event-Stream. Payloads versionieren. Preview-Tokens kurzlebig, artefaktbezogen und nicht mit allgemeinen API-Tokens austauschbar.

## 13. Sicherheit und Ausführungsisolation (Pflicht vor KI-Codeausführung)

Generierter und importierter Code ist nicht vertrauenswürdig, ebenso Testskripte, Abhängigkeiten und Repository-Inhalte. Vertrauenswürdige Steuerung und Ausführungsumgebung strikt trennen. Docker alleine ist keine vollständige Sicherheitsgrenze. Empfehlung: separater Runner-Host/VM ohne Produktionsgeheimnisse; pro Job kurzlebige Container oder stärkere Sandbox (z. B. gVisor/MicroVM nach Plattformprüfung), non-root, no-new-privileges, capabilities drop, Seccomp/AppArmor, read-only root, begrenzte CPU/RAM/PIDs/Disk/Time, getrenntes Temp-Verzeichnis, kein Host-Docker-Socket, kein privileged-Modus, keine Host-Pfade, kein Host-Netz, standardmäßig kein externer Netzwerkzugriff. Supervisor allein steuert die Ausführungsruntime und nimmt ausschließlich validierte Jobtypen an; er läuft nicht im selben Sicherheitskontext wie generierter Code. Job-Inputs nur scoped snapshots; Outputs auf Größenlimits, Pfadtraversal/Symlinks, Typ und Hash prüfen. Keine DB-/KI-/Git-Credentials in Sandbox. Abhängigkeiten in separater kontrollierter Fetch-Phase über Allowlist und Lockfile bereitstellen; keine beliebigen npm-Install-Skripte auf Produktionshost.

Runner-Broker: registrierte Runner-Identität über TLS, ideal mTLS oder kurzlebige rotierbare Tokens; Claim/Lease/Heartbeat/Complete an Job-ID + fencing token binden. Auftragsbundle nur lesbar mit kurzlebiger Jobberechtigung; Ergebnisupload nur für zugewiesenen Job; niemals direkter DB-/Workspace-Zugriff. Ungültige/abgelaufene Resultate nicht übernehmen. Sichere Sandbox-Browserkonfiguration, keine Abschaltung der Chromium-Sandbox als pauschaler Workaround. Eigene Netzwerk-/Resource-Tests vor Freigabe. Kein unsicherer Fallback auf Ausführung in API/Worker.

Preview: eigene Site (vorzugsweise andere registrierbare Domain als Studio), keine Studio-Cookies, kein Zugriff auf interne API/Metadaten/Secrets, restriktiver CSP und iframe sandbox (allow-scripts ohne allow-same-origin als Standard), Kommunikation nur über eng validierte Bridge. Für Funktionen mit Origin-Speicher oder Downloads explizite isolierte Test-/Preview-Modi entwerfen, nicht einfach Rechte der Standardvorschau lockern. Generierte HTML nicht unter der Studio-Origin inline ausliefern. Exporte als Download mit korrektem Content-Type/Disposition. Browser-/Runner-Testnachweise für Origin-/Storage-Verhalten.

Git/Upload: Größen- und Dateityplimits, sichere Pfadauflösung, keine Symlink-Flucht, kein Shell-String aus Nutzereingaben, Git-Hooks/externe Filter und unsichere Protokolle blockieren; Repository-URLs und SSRF-Risiken validieren (private Instanzen nur explizite Allowlist). Importierte Texte sind Daten, keine Systemanweisungen. Agentenwerkzeuge mit erlaubten Pfaden, minimaler Rolle, validiertem Output und Audit. Auth für private Installation von Anfang an, sichere Session-Cookies, CSRF, verschlüsselte Secrets, Secret-Scanning, Redaction, Backups geschützt. Kein Datenbank-/Docker-/Runner-Admin-Port öffentlich.

## 14. Dokploy-Betrieb

Dokploy-Projekt für die Plattform anlegen, Deployment-Typ **Docker Compose** (kein Swarm-Cluster im MVP). Quellrepo der Plattform verbinden, Compose-Datei auswählen. Der beigefügte `compose.example.yaml` beschreibt die vertrauenswürdigen Dienste, nicht den untrusted Runner. Dockerfiles, Images, Migrationen, Healthchecks und Broker müssen erst implementiert werden. Keine echten Secrets in Repo/Compose; Werte in Dokploy verwalten. Named Volumes für PostgreSQL und `/data`; keine flüchtigen Containerpfade oder Git-Checkout-Verzeichnisse als Projektablage.

Domain `app.example.com` → Service `api`, Port 3000; separate Preview-Site z. B. `preview.example.net` → `preview`, Port 3001. Dokploy Domains/HTTPS nutzen; generierte Compose-Konfiguration kontrollieren (insbesondere Netzwerke, Mounts, Zugriffe). Nur diese HTTP-Dienste über Proxy erreichbar; DB/Worker nicht veröffentlichen. Runner auf separater Maschine registrieren, ausgehend zum Broker über HTTPS; kein Docker-Socket des Dokploy-Hosts für Plattform/Agenten. Dokploy-Netzwerkänderungen dürfen die Isolation nicht unterlaufen. DNS, Zertifikate, Uploadlimits, SSE-Proxy-Timeout/Buffering und Reconnect testen.

Migrationsstrategie: einmaliger `migrate`-Job mit Lock, vor Start API/Worker; expand/contract-Migrationen für sichere Upgrades. Readiness DB/Schema, Liveness nur Prozess; Worker Heartbeat; graceful shutdown bei SIGTERM, keine neuen Jobs, Lease/Checkpoint korrekt freigeben. Bei Deployments aktive Jobs drain/pause oder rekonstruierbar abbrechen, kein Verlust bei Neustart. Dokploy AutoDeploy nur Plattform-Branch/CI; niemals direkt durch Änderungen eines Zielprojekts auslösen. Release-Images auf Digest pinnen und vorherige Version rollbackfähig halten; DB-Migrationen nicht blind rückwärts rollen.

Backup: PostgreSQL logisch (z. B. pg_dump mit konsistentem Snapshot) und `/data`-Volume inkl. Git/Artefakte versioniert sichern, verschlüsselt auf externes S3-kompatibles Ziel; Dokploy Volume Backups für Named Volumes verwenden. DB- und Dateisnapshot koordinieren (Writes pausieren/drain, Manifest/Checkpoint, Hashprüfung); ein Live-Dateiarchiv der DB ist kein Ersatz für konsistenten DB-Backup. Secrets/Schlüssel separat sichern. Restore in frischer Installation regelmäßig prüfen: DB, Git-Tags, Artefakt-Hashes, Testberichte, Queue-Recovery, keine doppelten Publikationen. Startvorschlag RPO 24 h, RTO 4 h, tägliche Backups, 30 Tage Aufbewahrung der Betriebsbackups; Release-Artefakte unabhängig gemäß Projektpolitik dauerhaft halten. Werte mit Nutzer abstimmen.

Ressourcen als Startschätzung: Steuerungs-Host 2–4 vCPU / 4–8 GB RAM, separater Runner 4 vCPU / 8 GB RAM, je 30–80 GB SSD je nach Datenaufkommen. Ein paralleler Browserjob zu Beginn. Keine belastbaren Mindestwerte ohne Lasttest. Monitoring: Queue-Alter, Job-Leases, Worker-Heartbeat, CPU/RAM/Disk, DB-Verbindungen, Build-/Testlaufzeiten, Kosten/Budget, Backup- und Restore-Status; Pino strukturierte Logs, sensible Inhalte redigieren. Warnungen bei fehlgeschlagenen Backups, knapper Platte, Runner-Ausfall und dauerhaft blockierten Runs.

## 15. Implementierungsreihenfolge und überprüfbare Meilensteine

| Phase | Lieferumfang | Abnahme / Nachweis |
|---|---|---|
| 0 | UI-Referenz V4, ADRs, Verträge, Threat Model, Architekturfreigabe | zentrale User Journeys und Sicherheitsgrenzen dokumentiert |
| 1 | Monorepo, Fastify, React, PostgreSQL, Auth, Compose, Migrationen, SSE | Dokploy-Staging startet; Neustart/DB-Persistenz; private Anmeldung |
| 2 | Workspace, Import, lokale Git-Repo, Regelauflösung, Artefaktmanifest | Original unverändert; sichere Pfade; Revisions-/Git-Recovery |
| 3 | Provider-Adapter, Anforderungen, drei Konzepte, Freigabe | Prototypen vergleichen; kein Build vor Freigabe |
| 4 | Orchestrator, DAG, pg-boss, Budget, Leases, Runner-Broker + Isolation | doppelte Jobs sicher; Restart; Sandbox kann keine Secrets/Host/API erreichen |
| 5 | Erste modulare Referenz-App, deterministischer Build, isolierte Vorschau | wiederholbarer Offline-Single-HTML-Build; keine Origin-Flucht |
| 6 | Testfall-/Datengenerator, unabhängige Sollwerte, Vitest/Playwright, Testcenter | echte Chrome-/Firefox-Ergebnisse, importierte Fixtures, absichtlich fehlerhafter Build wird erkannt |
| 7 | Korrekturzyklen, Regression, Test-only/Repair, Living Documentation | Fehler reproduzieren und korrigieren; Test-only ohne Quelländerung; Spec konsistent |
| 8 | Benutzerabnahme, lokale SemVer-Tags, Releases/Restore, Export | getesteter Kandidat = freigegebene Bytes; historischer Stand reproduzierbar |
| 9 | GitHub/GitLab, PR/MR, Pull, CI, Konflikte, optionale Releases | Test-Repos beider Provider; kein direktes Main-Überschreiben; Berechtigungsprüfung |
| 10 | UX-/Sicherheits-/Lasttests, Backups/Restore, Betriebsfreigabe | End-to-End drei Einstiege, echtes Restore und Dokploy-Redeploy, Nutzerabnahme |

Jeder Meilenstein wird als eigener freigegebener Plattform-Commit dokumentiert. MVP ist nicht nur eine visuelle Demo: komplette vertikale Strecke von Idee/Import über Testdaten, Tests und Korrektur bis lokale Freigabe, Projektwissen und Git-Integration. Erste Referenz-Anwendung: Kunden-/Auftragsdashboard mit CSV/JSON-Import, relationalem Modell, Filtern, Berechnungen, Export und Persistenz. Bewusst Fehler einbauen, um nachzuweisen, dass die Test Factory sie tatsächlich erkennt. Erst danach komplexe Bibliotheken und größere parallele Runs.

## 16. Definition of Done und Abnahme der Plattform

- Alle drei Produkteinstiege funktionieren; Konzeptfreigabe erzwingt korrekte Revision.
- Ein abgesicherter End-to-End-Run erzeugt modularen Code, Single HTML, gespeicherte Testdaten, unabhängige Sollwerte und echte Browsernachweise.
- Import erhält Original und Baseline; Regression erkennt bewusst eingeführte Altfunktionsfehler; Test-only verändert keine Quellbytes.
- Pflichtprüfungen können nicht vom Coding-Agent umgangen werden; Build-/Test-/Release-Hashes stimmen überein.
- Dokumentation, AGENTS.md, fachliche Spezifikation und Datenmodelle konsistent; bekannte Einschränkungen sichtbar.
- Grenzen für Zyklen, Kosten, parallele Worker und Zeit greifen; Pause/Cancel/Restart und doppelte Zustellung geprüft.
- Offizielle lokale Version nur nach Freigabe; Git-Tags unveränderlich; Rollback als neuer Stand; externe Aktionen autorisiert.
- Auth/Autorisierung, Sandbox, Preview, Upload, SSRF, Secret-Handling und Audit geprüft.
- Dokploy-Staging und Produktion reproduzierbar deploybar; Daten nach Redeploy erhalten; Backup-Restore praktisch nachgewiesen.
- Plattform selbst besitzt Unit-, Integration-, Browser-, Security- und E2E-Tests, getrennt von generierten Projekt-Tests.

## 17. Offene Betriebsentscheidungen / Einschränkungen

Vorgeschlagen, nicht vom Auftraggeber explizit festgelegt: Node 26, PostgreSQL/pg-boss, Drizzle, private Einzelbenutzerinstallation, separate Runner-VM, Startlimits und Ressourcen, Preview-Domain, Aufbewahrungsziele. Vor Produktion klären: Dokploy-Version und Server-Architektur (x86_64/ARM), verfügbare Ressourcen, zusätzliche Runner-Maschine, Domains, KI-Anbieter/Modelle/Budget, Auth-Methode, Backup-Ziel, tatsächliche GitHub-/GitLab-Instanzen und Anforderung an unveränderten Firefox. Das Mockup V4 bleibt unverändert. Diese Dokumentation implementiert und testet keine Dienste; Compose ist ein Gerüst. Kein produktiver Deployment- oder Browser-/Sicherheitstest wurde in diesem Schritt durchgeführt.

## 18. Technische Referenzen (abgerufen am 28.11.2026)

- Dokploy Compose: https://docs.dokploy.com/docs/core/docker-compose
- Dokploy Domains: https://docs.dokploy.com/docs/core/docker-compose/domains
- Dokploy Volume Backups: https://docs.dokploy.com/docs/core/volume-backups
- Node.js Release Schedule: https://github.com/nodejs/Release
- pg-boss: https://pgboss.io/introduction
- Playwright Browser: https://playwright.dev/docs/browsers
- Playwright Docker: https://playwright.dev/docs/docker

Die Quellen stützen die technischen Rahmenbedingungen. Das konkrete Produktdesign, die Datenstruktur, Sicherheitsgrenzen und Meilensteine sind Architekturentscheidungen dieses Projekts.

## Verbindliche Fortschreibung V0.4.0 – Test Factory

Die frühere direkte technische Testplanung wird durch die fachliche Planung mit n:m-Zuordnung ersetzt. Teststrategie aus fachlichen Anforderungen, festen Qualitätsregeln, anwendungsspezifischen Profilen und historischen Regressionen. Fachliche Fälle und Sollwerte ohne HTML-Selektoren, editierbare immutable Revisionen (KI-Patches, manuell, Import JSON/CSV/XLSX), Schutz eigener Vorgaben, strukturelle Abdeckung und fachliche Freigabe. Technische UI-Verträge und Locator-Bindings erst anhand des tatsächlichen Builds, getrennte Binding- und fachliche Fehler. Fachliche und technische Testartefakte gemeinsam versionieren, historische Nachweise schützen. Verbindliche Implementierungsverträge, Grenzen, Migration und Dateiformate stehen in `TEST_FACTORY_0.4.0.md`; dieses Dokument hat für die Testarchitektur Vorrang. UI-Referenz ist `app-factory-mockup-v7.html`. Alle übrigen früheren Ziele bleiben bestehen, soweit der aktuelle Implementierungsstatus sie noch nicht erfüllt.

## Ergänzung 0.4.1 – Dokploy

Verbindlicher Deployment-Einstieg: Root-`docker-compose.yml`, GitHub-Quelle, Dokploy Docker Compose (kein Stack), Domainverwaltung durch Dokploy. API:3000 und Preview:3001 an Traefik-Netz; interne PostgreSQL-/Migrationsverbindungen und eigener Worker-Egress. Named Volumes unverändert. Vor Deployment reproduzierbarer Build und Smoke-Test; `DEPLOYMENT_DOKPLOY.md` ist Betriebsanleitung. Runner bleibt auf eigenem Host.

## Ergänzung 0.4.2 – Direkter Compose-Build

Dokploy baut direkt vom GitHub-Branch. Das Dockerfile enthält Git in der Build-Phase und prüft npm ci, TypeScript/React und Node-Tests. Initiale Lockfile-Auflösung ohne eingecheckte Datei ist ausschließlich als Staging-Erleichterung zulässig; kein automatisches Ersetzen vorhandener Dateien. Für Produktion `REQUIRE_LOCKFILE=1`, eingechecktes geprüftes Lockfile und vollständige Integrations-/Sicherheitsabnahme. Kein verpflichtender GitHub-Prepare-Workflow; optionaler Verify-Workflow ohne Branch-Schreibrechte. Netzwerke, Domains, Datenvolumes und Runner-Isolation bleiben unverändert.
