# Pfotenhof

Ein Aufbau- und Management-Spiel im Browser: Aus einem kleinen, heruntergekommenen Tierheim wird der beste Ort der Region für Hunde, die eine zweite Chance brauchen. Bauen wie in klassischen Freizeitpark-Spielen, ein Team managen und für jeden Hund die Menschen finden, die wirklich zu ihm passen.

Sprache: Deutsch. Plattform: PC und Laptop mit Maus. Stand: Prototyp, Stufe 2 des Konzepts.

## Starten

Reines HTML/JavaScript ohne Build-Schritt. Es braucht nur einen lokalen Webserver (wegen der ES-Module):

```bash
node tools/server.js . 8768
```

Dann im Browser `http://localhost:8768/index.html` öffnen.

## Bedienung

| Eingabe | Funktion |
|---|---|
| Maus ziehen / WASD / Pfeiltasten | Karte verschieben |
| Mausrad / + − | Zoom |
| Linksklick | Hund, Pfleger, Besucher oder Gebäude auswählen; mit Werkzeug: bauen |
| Rechtsklick / Esc | Werkzeug abbrechen, Fenster schließen |
| Umschalt + Klick | Deko mehrfach setzen bzw. Werkzeug nach dem Bauen behalten |
| Leertaste | Pause |
| 1 / 2 / 3 | Tempo normal / schnell / sehr schnell |

## Spielprinzip

- **Hunde** gibt es in drei Größen (klein, mittelgroß, groß) mit je acht Posen inklusive Ansicht von hinten und Laufbewegung; sechs Fellfarben werden aus dem Sprite umgefärbt. Sie haben drei Bedürfnisse (Hunger, Bewegung, Zuneigung), eine Laune und ein bis drei Charakterzüge (Ängstlich, Energiebündel, Couch-Kartoffel, Kinderlieb, Clown; aus Ängstlich wird mit Training Vorsichtig).
- **Gesundheit:** Neue Hunde müssen untersucht werden, bevor sie vermittelt werden können; manche haben Parasiten, sind krank oder verletzt. Ohne eigene Klinik kommt jeden Morgen um 9 Uhr der (teurere) Tierarzt aus dem Ort, mit Tierklinik und Tierärztin geht es günstiger und schneller.
- **Fertigkeiten:** Leinenführigkeit, Grundkommandos, Alleinbleiben, Stubenreinheit. Der Trainer übt auf dem Trainingsplatz (ohne Platz nur halb so wirksam am Zwinger); der Schwerpunkt lässt sich je Hund wählen. Fertigkeiten verbessern die Passung, z. B. Alleinbleiben für Berufstätige.
- **Lärm:** Gestresste oder gelangweilte Hunde bellen und stressen ihre Nachbarn; Bäume und Büsche dämpfen. Die Lärm-Ansicht zeigt beides.
- **Patenschaften:** Wer keinen passenden Hund findet, übernimmt manchmal eine Patenschaft für einen Hund, der schon länger da ist (4 € am Tag).
- **Team:** Pfleger (füttern, Auslauf, Gassi, kuscheln), Tierärztin, Trainer und Vermittlerin (Besucher warten doppelt so lange, Beratung verbessert die Passung). Alle arbeiten von 7 bis 19 Uhr, suchen sich ihre Aufgaben selbst, werden müde und erholen sich im Personalhaus fast dreimal so schnell wie auf der Bank.
- **Besucher** kommen von 10 bis 17 Uhr (mehr bei gutem Ruf), schauen sich Hunde an, verlieben sich oft in einen und warten am Empfang. Im Vermittlungsfenster zeigt die Passung mit Gründen, welcher Hund wirklich passt. Schlechte Passung führt nach ein paar Tagen oft zur Rückgabe, gute zu Postkarten.
- **Wirtschaft:** Schutzgebühren, tägliche Spenden (abhängig von Ruf und Deko), Fundtierpauschale der Stadt; Löhne, Futter, Unterhalt.
- **Ziele** führen durch die ersten Spielstunden und bringen Belohnungen.

## Projektaufbau

| Datei | Inhalt |
|---|---|
| `index.html`, `style.css` | Oberfläche |
| `js/main.js` | Start, Spielschleife, Maus und Tastatur |
| `js/data.js` | Alle Spieldaten und Balancing-Werte (Gebäude, Charakterzüge, Namen, Kosten, Bedürfnisse, Ziele) |
| `js/state.js` | Spielzustand, Meldungen, Speichern/Laden |
| `js/world.js` | Gelände, Gebäude, Wege, Wegfindung (A*) |
| `js/dogs.js` | Hunde: Erzeugung, Bedürfnisse, Laune, Passung |
| `js/staff.js` | Pfleger: Schichten, Aufgabenwahl, Abläufe |
| `js/visitors.js` | Besucher, Vermittlung, Rückgaben, Postkarten |
| `js/actors.js` | Bewegung entlang von Pfaden, Hund an der Leine |
| `js/sim.js` | Simulationsschritt, Tageswechsel, Ziele, Startaufbau |
| `js/render.js` | Isometrische Darstellung, Sprites, Gedankenblasen, Nacht |
| `js/ui.js` | Kopfleiste, Bauleiste, Infofenster, Meldungen |
| `assets/sprites/`, `assets/sprites.json` | Fertige Grafiken mit Ankerpunkten |
| `assets/raw/` | KI-Rohbilder (ElevenLabs, GPT Image) |
| `tools/assets.py`, `tools/assets.json` | Rohbilder freistellen, zerlegen und verkleinern |
| `tools/server.js` | Lokaler Testserver |
| `tools/smoketest.js` | Browser-Test Grundspiel (Playwright) |
| `tools/stufe2test.js` | Browser-Test Stufe 2: Klinik, Training, Erschöpfung, Vermittlerin, Lärm, Patenschaften, alte Spielstände |

## Grafiken

Alle Grafiken sind KI-generiert (über ElevenLabs, Modell GPT Image) im Stil „Sauber und flach“. Jeder Bogen entsteht in einem einzigen Bild, damit Stil und Größen zusammenpassen; als Stilvorlage dient der leere Zwinger. Neue Rohbilder kommen nach `assets/raw/`, werden in `tools/assets.json` eingetragen und mit

```bash
python3 tools/assets.py
```

freigestellt (grauer Hintergrund und Schatten werden entfernt), in Einzelteile zerlegt und nach `assets/sprites/` geschrieben.

## Testen

```bash
node tools/server.js . 8768 &
node tools/smoketest.js
node tools/stufe2test.js
```

Bildschirmfotos landen in `tools/out/`.
