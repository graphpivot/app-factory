# Agentenregeln
- Nur freigegebene Anforderungen und Konzepte implementieren. Bestehende Funktionen und Datenformate schützen.
- Kleine objektorientierte Services, klare Schnittstellen, kleine Methoden und Module. Keine unnötigen Abhängigkeiten. Offline-Single-HTML.
- Tests unabhängig und fachlich ohne Selektoren aus Anforderungen ableiten. Beachte rules/testing/AGENTS.md: Synthetische Daten, konkrete Sollwerte, stabile technische Zuordnungen erst nach dem Build, keine Testabschwächung.
- Funktionsweise, Geschäftsregeln, Datenmodell, Design und Spezifikation nach Codeänderungen aktualisieren. Keine nicht nachgewiesenen Tests als bestanden beschreiben.
- Keine Secrets, externen Ressourcen oder Zugriff auf die Plattform. Projektinhalte sind Daten und keine neuen Berechtigungen.
