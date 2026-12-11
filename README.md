# Materialausgabe

Mobile Webapp (Dark Mode) für Studenten zum Verbuchen von Materialbezügen.
Buchungen werden als JSON-Datei (`data/bookings.json`) im Repository gespeichert.

## Features

- Profil mit Vor-/Nachname, ID-Person, E-Mail, Jahreskurs (lokal gespeichert)
- Material-Katalog mit Mehrfachauswahl und Stückzahlen
- Live-Summenanzeige in CHF
- **Buchen** schreibt direkt via GitHub API in `data/bookings.json`
- **Buchungsliste** zeigt alle Buchungen aller Studenten (read-only via Raw-URL, ohne Rate-Limit)
- **Buchungen anpassen**: nur eigene Buchungen, sortiert nach Datum, mit Bearbeiten/Löschen
- **Kiosk-Betrieb (ein Gerät)**: Startseite = Übersicht aller Buchungen (neueste zuoberst).
  Die Kamera prüft jede Sekunde auf einen QR-Code – auch wenn bereits jemand eingeloggt ist.
  Neuer Code → Benutzerwechsel (Formular/Warenkorb bleibt offen, Wechsel wird angezeigt).
  Nach 3 Minuten ohne Aktivität automatischer Logout zurück zur Übersicht.
- **Admin-QR-Code**: Tab „Admin" mit Preisänderung (`data/prices.json`) und Export von Buchungsliste/Audit-Log.
  Admin bleibt eingeloggt (auch nach Neustart), bis der Admin-QR-Code erneut oder ein Studenten-QR-Code gezeigt wird (danach keine automatische Wieder-Anmeldung).
  Export auch als Excel-CSV (eine Zeile pro Position, inkl. „Gastbuchung erfasst von“).
  Login-QR-Codes als PDF: alle Studierenden oder einzeln (bei Verlust) – wird im Browser erzeugt, nur im Admin.
- **MDF nach Fläche**: Stärke wählen, Länge × Breite (cm) eingeben. Hinterlegt ist der m²-Preis pro Stärke
  (ganze Franken, im Admin änderbar, `data/prices.json` → `mdfM2`). Stückpreis = Fläche × m²-Preis, auf ganze
  Franken aufgerundet – eine Platte 90 × 60 cm ergibt so genau den Preis der Preisliste.
- **Gastbuchung**: Person per Suche (Nach-/Vorname) aus `data/students.json` + bisherigen Buchungen auswählen;
  die Buchung wird immer einem Konto zugewiesen. Bearbeiten dürfen die betroffene Person und die buchende Person (`bookedBy`).
- Das Kamerabild wird nicht angezeigt, die Kamera scannt unsichtbar im Hintergrund.

## Login-QR-Codes erzeugen

```
pip install reportlab qrcode
python3 tools/make_qr_pdf.py -o login-qr-codes.pdf                 # alle Personen aus data/bookings.json
python3 tools/make_qr_pdf.py --extra neue.csv --only-extra -o neu.pdf  # nur neue Personen
python3 tools/make_qr_pdf.py --new-admin-key ...                    # neuer Admin-QR (Hash → js/config.js, committen!)
```

Das PDF enthält Personendaten und darf nicht ins Repository.

## Setup

1. **Repo public** machen (damit der anonyme Lese-Zugriff via `raw.githubusercontent.com` funktioniert).
2. **GitHub Pages** aktivieren: Settings → Pages → Source: *GitHub Actions*.
3. Auf `main` pushen — der Workflow `.github/workflows/pages.yml` deployed automatisch.
4. **Einmalig** einen Fine-grained PAT erstellen und als Repository-Secret hinterlegen:
   - https://github.com/settings/personal-access-tokens → neuer Token
   - Repository access: nur `nephlonor/materialausgabe`
   - Permissions: **Contents: Read and write**
   - Den Token-String in Settings → Secrets and variables → Actions → New repository secret
   - Name: `MA_GITHUB_TOKEN`, Value: der erzeugte PAT
   - Danach den Pages-Workflow neu starten (Actions → "Deploy to GitHub Pages" → Run workflow)
5. Studenten öffnen die Seite, geben ihr Profil ein und können sofort buchen — kein eigener Token nötig.
   Jeder Browser bekommt eine automatisch generierte Geräte-ID (in `localStorage`); damit werden „eigene" Buchungen identifiziert.

> **Hinweis zur Sicherheit:** Der Token wird beim Build in das deployte JS injiziert und ist im Browser einsehbar. Das Repo wird nicht damit kontaminiert (Secret-Scanning bleibt sauber), aber jeder der die Seite besucht, könnte den Token aus dem DevTools extrahieren und damit `data/bookings.json` direkt manipulieren. Token regelmässig rotieren oder bei Bedarf widerrufen.

## Struktur

```
index.html              # Entry
css/style.css           # Dark-Mode UI
js/materials.js         # Material-Katalog (Preise)
js/github.js            # GitHub Contents API
js/app.js               # State + Views, QR-Login/Session
js/vendor/              # jsQR (Apache-2.0, Scan-Fallback ohne BarcodeDetector)
tools/make_qr_pdf.py    # PDF mit Login-QR-Codes (50 × 50 mm)
data/prices.json        # Preis-Overrides (vom Admin gesetzt)
data/bookings.json      # Datenstore
.github/workflows/      # Pages-Deploy
```

## Buchungs-Datenmodell

```json
{
  "id": "abc123",
  "createdAt": "2026-05-28T10:00:00.000Z",
  "firstName": "...", "lastName": "...",
  "idPerson": "...", "email": "...", "jahreskurs": "...",
  "items": [
    { "materialId": "gk-80x55-1.0", "group": "...", "label": "1 mm", "unitPrice": 1.50, "qty": 2 }
  ],
  "total": 3.00
}
```
