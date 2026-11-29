# Test Factory – verbindliche Regeln
- Fachliche Testfälle enthalten keine CSS-Selektoren, DOM-IDs oder Playwright-Skripte. Fachliche Ziele, Aktionen, Daten und exakte Sollwerte separat definieren.
- Jede freigegebene Anforderung kann mehrere Fälle haben; jeder Fall kann mehrere Anforderungen prüfen. ID-Zuordnung ist noch kein Nachweis der fachlichen Vollständigkeit.
- Pflichtstandard: Start ohne unbehandelte JS-Fehler und unerwartete Netzwerkabhängigkeiten, Desktop- und Mobile-Layout; jeden ausführbaren Fall in Chrome und Playwright-Firefox prüfen.
- Weitere Qualitätsbereiche aus profiles.json gemäß Anwendungsart berücksichtigen und nicht anwendbare oder nicht automatisierbare Prüfungen begründen. Testtiefe steuert den Umfang, nicht die Pflichtstandards.
- Revisionsänderungen transparent machen. Fachliche Sollwerte und manuelle/importierte Daten niemals eigenmächtig ändern. Historische Nachweise erhalten. Löschen nur im aktiven Entwurf; bei fehlender Pflichtabdeckung ist die Freigabe gesperrt.
- Erst nach fachlicher Freigabe technische Zuordnungen am tatsächlichen Build erzeugen. Rollen/Labels/Test-IDs bevorzugen. Abweichende Zuordnungen begründen; tatsächlich im Browser auf Eindeutigkeit prüfen. Keine künstlich erfundenen Elemente und keine abgeschwächten Assertions.
- Importierte Anwendungen im Testmodus unverändert lassen. Vor Änderungen Baseline erfassen; vorhandene Fälle als logische Regressionen erhalten. Originale importierter Testdateien lokal archivieren, keine vertraulichen Daten an Modelle oder Remote-Repository senden.
- Ergebnisse als geplant, technisch zugeordnet, ausgeführt, bestanden oder fehlgeschlagen unterscheiden. Bindungsfehler getrennt von Assertion- und Umgebungsfehlern dokumentieren. Keine KI-Aussage ersetzt einen echten Test.
