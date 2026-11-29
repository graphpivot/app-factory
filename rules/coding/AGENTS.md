# Coding-Regeln für die Plattform

- TypeScript strict; sprechende Namen und explizite Schnittstellen. Klassen für Services mit klarer Verantwortung und injizierten Abhängigkeiten; reine Funktionen für Validierung und Berechnungen. Keine künstlichen Klassenhierarchien.
- Methoden klein und fokussiert halten. Mehrere fachliche Schritte in benannte private Methoden aufteilen; Seiteneffekte an Repository-/Adapter-Grenzen.
- HTTP-Routen delegieren an Services, Services nicht an HTTP. SQL ausschließlich in Repositories und Migrationen. React-Komponenten nach Ansicht und Aufgabe trennen.
- Keine globalen veränderbaren Projektzustände. Keine Shell-Strings. Keine beliebigen Pfade oder unsicheren Fallbacks.
- Fehler bewusst behandeln, nicht verschlucken. Keine erfundenen Fortschritts- oder Erfolgszustände.
- Vor Änderungen Tests und Abnahmekriterien definieren. Jede Korrektur mit Regressionstest, Dokumentation und nachvollziehbarem Git-Stand abschließen.
- Vermeide unnötige Abstraktionen. Abhängigkeiten pinnen und nach erfolgreichem Installieren Lockfile einchecken.
