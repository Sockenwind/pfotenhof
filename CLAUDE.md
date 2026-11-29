# Arbeitsregeln für Claude

- **Sprache:** Deutsch – im Spiel und in der Kommunikation.
- **Konzept:** Das Spielkonzept steht im Dokument „Pfotenhof – Spielkonzept“ (claude.ai, Slug `a593f5cd-e4a6-41d3-9ca1-a079efbc5641`). Entscheidungen dort nachtragen.
- **Absprachen:** Größere neue Features und Balance-Änderungen vorher besprechen. Fehlerbehebungen dürfen direkt erfolgen.
- **Grafiken:** Über ElevenLabs (Modell `gpt-image-2.5-sunburst`) mit dem leeren Zwinger als Stilvorlage, mehrere Objekte pro Bild. Credits sparsam einsetzen und vorher die Kosten nennen (ca. 190 Credits je Bild ohne Vorlage, ca. 430 mit Vorlage, Standard sind 4 Varianten). Aufbereitung mit `python3 tools/assets.py`.
- **Veröffentlichen:** Neue Stände gehen ins Artefakt „Pfotenhof – Entwicklung“ (Slug `a458feed-c628-465f-a54b-e29cf954601e`). Veröffentlicht werden `index.html`, `style.css`, `js/`, `assets/sprites.json` und `assets/sprites/` (nicht `assets/raw/`).
- **Vor dem Veröffentlichen testen:** `node tools/server.js . 8768` starten, dann `node tools/smoketest.js` und `node tools/stufe2test.js`. Siehe README.
- **Spielstand-Schlüssel:** Entwicklung `pfotenhof.dev.save`.
