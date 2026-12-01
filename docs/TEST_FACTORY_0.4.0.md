# Test Factory V0.4.0 – Fachliche Planung, Revision und Ausführung

Status: implementierter Staging-Kandidat. Dieses Dokument konkretisiert und ersetzt bei Widersprüchen die bisherige Testarchitektur in der Bauspezifikation. Keine Produktionsfreigabe.

## Ablauf und Zuständigkeiten

1. Auftrag und Konzept bestätigen, Testtiefe beim Auftragsstart wählen (basic / standard / deep). Die freigegebenen Anforderungen sind verbindlich und können nicht durch eine KI-Testplanrevision umgeschrieben werden.
2. `TestPlanner` erzeugt einen fachlichen Plan mit Anforderungen, Kategorien, Datenprofilen, logischen Aktionen und exakten Sollwerten. Die KI erhält die allgemeinen Prüfprofile und den Anwendungskontext; sie soll Risiken, Negativ- und Grenzfälle sowie nicht anwendbare Bereiche dokumentieren. `FunctionalPlanValidator` fügt immer G_START_CHECK, G_LAYOUT_DESKTOP und G_LAYOUT_MOBILE hinzu; diese sind nicht löschbar. Die Browserausführung prüft zusätzlich unbehandelte JS-Fehler und unerwartete Netzwerkanforderungen. Alle Fälle werden für Chrome und Playwright-Firefox vorgesehen. Weitere Standardkategorien sind Empfehlungen, keine vollständig deterministische Suite.
3. `PlanRevisions` speichert jede Revision mit Fixtures, Diff, Abdeckung und SHA-256. Die UI erlaubt manuelle Änderungen und Importe, KI-Patches und Löschen aktiver Fälle. KI darf manuelle/importierte Fälle und Daten nicht eigenmächtig ändern. Löschung einer Pflichtprüfung ohne strukturellen Ersatz sperrt die Freigabe; Historie bleibt erhalten. Eine Zuordnung ist kein Beweis für vollständige fachliche Abdeckung. Ein unabhängiger Modellreview prüft den bestätigten Plan vor Coding. Standardmäßig manuelle Freigabe; optional automatische Freigabe bei Neuentwicklungen.
4. Architektur und Coding erhalten den bestätigten Plan und logische UI-Verträge. Fachlicher Plan und Sollwerte bleiben in Korrekturzyklen unverändert.
5. `UiContractManager` ermittelt nach dem Build eine technische Zuordnung aus dem tatsächlichen HTML/JS und logischen Schritten. Rollen, Labels, data-testid, CSS oder exakte globale Funktionsreferenzen. Geänderte Zuordnungen erfordern Begründung. Compiler prüft Vollständigkeit und Eindeutigkeit der Zuordnungsdatensätze. Der isolierte Runner prüft DOM-Eindeutigkeit im jeweiligen Benutzerzustand und führt nur deklarative Aktionen aus. Fehlende/mehrdeutige Elemente sind Binding-Fehler, Assertion-Fehler sind getrennt; Browserstartfehler sind Umgebungsfehler. Die KI-basierte semantische Richtigkeit der Zuordnung ist nicht formal beweisbar.
6. `RegressionCatalog` übernimmt vorhandene technische Fälle als logische Regressionen; bisherige Locator sind Hinweise. `ExecutionPlanComposer` erhält historische IDs und vergibt für neue Tests eindeutige IDs. Baseline bei Änderungen, reiner Testmodus ohne Änderung des Originals. Unbekannte Funktionen bleiben eine Grenze der Analyse. Kein vollautomatisches DOM-Crawling oder allgemeine technische Testskript-Generierung.
7. `EvidenceValidator` gleicht freigegebenen fachlichen Plan, technische Bindings, ausführbare Suite, getesteten Build und Nachweise ab. Historische Releases und Testberichte unverändert erhalten. Fachliche Abnahme vor Release erforderlich.

## Fachliche Testdefinition (JSON)

Bei der initialen Testplanung stammen freigegebene Anforderungstexte direkt aus dem Auftrag. Der Agent referenziert ihre IDs in den Testfällen. Wiederholt er einen freigegebenen Text in seiner JSON-Antwort, verwendet die Anwendung den gespeicherten Wortlaut. Die Zuordnung der Testfälle und die Abdeckung mit fachlichen Sollwerten werden weiterhin geprüft.

Nach den drei Konzeptentwürfen erstellt der Worker einen bearbeitbaren Anforderungsvorschlag aus dem ursprünglichen Auftrag. `POST /api/projects/:id/factory/:run/refine-concept` legt für eine ausgewählte Variante und einen Änderungswunsch einen neuen Konzeptauftrag an. Die neue Runde enthält wieder drei Entwürfe. Der aktualisierte Anforderungsvorschlag berücksichtigt die bisherigen Änderungswünsche und den zuletzt bearbeiteten Entwurf der Anforderungsliste. Die Testplanung verwendet die ausdrücklich über `approve` bestätigte Liste. Bereits gespeicherte Konzeptaufträge ohne KI-Vorschlag können den bisherigen Auftragstext als Ausgangspunkt für die Liste verwenden.

Für synthetische Testdatensätze erlaubt `profile` die Werte `valid` und `invalid`. Ohne Angabe gilt `valid`. Bei einem unbekannten Wert fordert der initiale Testplaner einmal eine korrigierte Antwort an und prüft anschließend den vollständigen Plan. Bleibt der Wert ungültig, nennt die Fehlermeldung die ID des Testdatensatzes.

Dieselbe einmalige Korrektur gilt, wenn ein fachliches Ziel technische Selektoren oder Locator-Felder enthält. Die Meldung nennt Testfall-ID und Schrittnummer. Der Korrekturauftrag verlangt fachliche Beschreibungen bei gleicher Testabdeckung und gleichen fachlichen Sollwerten.

Vor dem Speichern der ersten Revision prüft der Worker die Abdeckung der Anforderungen und fordert bei Lücken einmal automatisch neue fachliche Sollprüfungen an. Ergänzungen verlangen neue IDs und mindestens eine geschlossene Prüflücke. Vorhandene Fälle, Daten und Anforderungstexte bleiben erhalten. Falls nach dem Versuch noch Lücken offen sind, speichert der Worker den Entwurf zur manuellen Prüfung, auch wenn automatische Freigabe gewählt wurde. Die Lücken sperren die Freigabe. Im Studio zeigt die Aktion **Fehlende Prüfungen mit KI ergänzen** die offenen Anforderungen und kann auch bei bereits gespeicherten Entwürfen erneut eine Ergänzung anstoßen.

Lehnt der unabhängige Review einen bestätigten Testplan ab, kehrt der Auftrag zur Testplanfreigabe zurück. Das Studio zeigt die vollständige Review-Begründung zum aktuellen Entwurf mit Zeilenumbrüchen. Ein neuer Entwurf braucht eine erneute Freigabe und einen erneuten Review vor der Umsetzung.

Ein Testfall kann mehrere Anforderungen prüfen. Beispiel (ein Datensatzprofil mit ID `orders-zero` muss vorhanden sein):

```json
{
  "id": "TC-NULLPREIS",
  "title": "Auftrag mit Nullpreis importieren",
  "requirements": ["R2", "R3"],
  "category": "Import und Datenqualität",
  "viewport": "desktop",
  "steps": [
    {"action": "upload", "target": "Auftragsdatei importieren", "dataset": "orders-zero"},
    {"action": "text", "target": "Gesamtsumme", "expected": "0,00 €"}
  ]
}
```

Fachliche Ziele sind Beschreibungen, keine HTML-IDs, CSS-Selektoren oder Locator-Objekte. Der technische Plan entsteht separat. Eine logische Aktion muss von der unterstützten DSL abgedeckt sein: click, fill, select, upload, text, value, visible, reload, download, overflow, call, healthy. Kein beliebiger Unit-Test- oder Skript-Interpreter; reine Fachlogik ist über ausdrücklich bereitgestellte Browser-Funktionsschnittstellen prüfbar. Alle aktiven Fälle sind Pflichtfälle. Es gibt noch keine optionale Priorität oder individuelle Browserauswahl. Die Testtiefe steuert KI-Vorschläge, nicht eine garantierte Anzahl oder vollständige Last-/Sicherheits-/Accessibility-Audits.

## Manuelle Eingabe und Import

- Testfälle: JSON-Array oder UTF-8-CSV (Komma, Kopfzeile) / XLSX mit `id,title,category,viewport,requirements,steps`; letzte zwei Spalten enthalten JSON-Arrays. Bestehende IDs werden nach Benutzerbestätigung ersetzt.
- Testdaten: JSON-Zeilenarray, CSV oder XLSX; Datenprofil mit ID, Feldtypen, Beziehungen, Seed, Gültigkeitsprofil. CSV-Zahlen werden anhand des Feldtyps umgewandelt (Dezimalpunkt). XLSX: ein Blatt, Werte statt Formeln, höchstens 40 Spalten und 1.000 Zeilen. Dateien höchstens 1 MiB; XLSX wird im separaten isolierten Runner verarbeitet. Originalbytes werden lokal als Base64 mit Hash archiviert; normalisierte Daten und Import-Metadaten werden versioniert. Der Test-Runner erzeugt JSON/CSV/XLSX aus den normalisierten Zeilen neu, nicht bytegenau aus Originaldateien; Tests defekter Dateiformate/Formatierungsdetails sind daher begrenzt.
- Manuelle Datenprofile und Testfälle sind bearbeitbar. Ein bewusst ungültiges Datenprofil benötigt einen Test mit nachfolgendem Sollwert. Nur synthetische bzw. zur Verarbeitung freigegebene Daten verwenden: Normalisierte Daten können im Projekt-Git und im Kontext des KI-Anbieters landen. Keine Geheimnisse oder Produktivdaten importieren.
- Grenzen: maximal 160 aktive Testfälle (inkl. Standards), 25 Schritte je Fall, bis zu 100 Profile, explizite Daten max. 1.000 Zeilen, generierte max. 10.000 je Profil; Runner-/Payload-/KI-Limits zusätzlich. Kein vollständiger Excel-Editor, kein direktes Importieren beliebiger Testprogramme. Manuelle Datenbearbeitung im React-Frontend als JSON.

## API und Artefakte

`POST /api/projects/:id/factory/:run/revise-tests` (tatsächlichen Routenpräfix in `apps/api/factory-routes.ts` beachten): `hash` der aktuellen Planrevision und entweder `instruction` (KI-Änderung), `patch` (upsertCases, removeCases, upsertDatasets, removeDatasets, addRequirements mit Q_-IDs) oder `file` (kind, name, base64, bei Daten schema). Veraltete Revisionen werden abgelehnt. `approve-tests` erwartet den aktuellen fachlichen Hash. Der alte direkte technische Freigabepfad ist ersetzt. Technische Planvalidierung bleibt als Laufzeit- und Legacy-Vertrag erforderlich.

Run-Artefakte: `functional-revision-N.json`, `functional-revision-N-diff.json`, `revision-N-fixture-ID.json`, `approved-functional-plan.json`, `cycle-N-bindings.json`, `approved-test-plan.json` (ausführbare Suite), `cycle-N-plan.json`, `cycle-N-report.json`, `knowledge.json`, Evidence-Manifest. Historische Reports werden nicht umgeschrieben. Originaldateien `test-import-*.json` bleiben lokal; die zugehörigen `test-import-meta-*.json` können in Release-Evidence übernommen werden.

## Migration und Betrieb

Plattform und Runner gemeinsam aktualisieren; vorab Backup. Keine laufenden oder wartenden V0.3-Aufträge automatisch fortsetzen, sondern neu starten. Historische technische Testformate bleiben lesbar (Einzelanforderung als Legacy-Attribut). Keine allgemeine Datenbankmigration für bestehende Releases nötig. Vollständiger npm-Build, Live-KI/PG/Runner/Dokploy sowie Browser-Frontend und Remote-Requests müssen im Staging geprüft werden. Lokale Tests verwenden Model-/Runner-Testdoubles, echte Git- und Dateioperationen; lokale Chromium-Interpreterprüfung ist kein Nachweis für produktiven Chrome/Firefox oder die React-Oberfläche.
