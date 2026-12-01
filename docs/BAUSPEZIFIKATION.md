# AI App Factory – Bauspezifikation 1.0

**Stand:** 28.11.2026 · **Status:** konsolidierte Soll-Spezifikation / Implementierungsauftrag  
**UI-Referenz:** `app-factory-mockup-v4.html` (statischer Prototyp, kein funktionales Backend).  
**Deployment-Ziel:** selbst betriebene Node.js-Webanwendung über Dokploy / Docker Compose.

## 1. Produktziel und Umfang

AI App Factory ist eine geführte Entwicklungs-, Test-, Wissens- und Release-Plattform. Sie erstellt neue Single-HTML-Anwendungen aus Anforderungen, verändert bestehende HTML-Dateien oder Git-Projekte und testet Anwendungen auch unabhängig von einer Änderung. Der App-Architekt entscheidet über Anforderungen, Lösungsentwurf, Entwicklungsbudget, Abnahme und Freigabe; KI-Agenten führen die zugewiesenen Arbeiten aus. Die Plattform selbst ist eine serverbasierte Webanwendung; nur die erzeugten Zielanwendungen werden als eigenständige HTML-Dateien ausgeliefert.

**Verbindliche Produktanforderungen**

- Geführte Neuentwicklung, Weiterentwicklung und reines Testen; Import von HTML und GitHub-/GitLab-Repositories, Wiederaufnahme gespeicherter Projekte.
- Vor dem Bau drei unterschiedliche statische HTML/CSS-Entwürfe zum Vergleich und zur ausdrücklichen Auswahl vorlegen. Der ausgewählte Entwurf dient als Gestaltungsgrundlage für die Umsetzung der freigegebenen Anforderungen.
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

