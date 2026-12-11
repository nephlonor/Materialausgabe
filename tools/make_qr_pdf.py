#!/usr/bin/env python3
"""Erzeugt ein druckbares PDF mit Login-QR-Codes (50 x 50 mm, Name unten rechts).

    pip install reportlab qrcode
    python3 tools/make_qr_pdf.py -o login-qr-codes.pdf            # alle Personen aus data/bookings.json
    python3 tools/make_qr_pdf.py --extra neue.csv --only-extra     # nur neue Personen (CSV)
    python3 tools/make_qr_pdf.py --new-admin-key                   # zusätzlich neuer Admin-QR-Code

CSV-Spalten (mit Kopfzeile): Vorname,Nachname,ID-Person,E-Mail,Jahreskurs

--new-admin-key erzeugt einen neuen geheimen Admin-Schlüssel, schreibt dessen SHA-256 in
js/config.js (danach committen + deployen) und druckt den Admin-QR-Code auf eine eigene Seite.
Alte Admin-QR-Codes werden damit ungültig. Der Schlüssel selbst steht nur im PDF.

Die gedruckten Personen werden in data/students.json eingetragen (Personensuche bei Gastbuchungen).
Das PDF enthält Personendaten: nicht ins (öffentliche) Repository committen.
"""
import argparse
import csv
import hashlib
import json
import re
import secrets
from pathlib import Path

import qrcode
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
QR_SIZE = 50 * mm
COLS, ROWS = 3, 4
MARGIN_X, MARGIN_Y = 15 * mm, 15 * mm


def people():
    bookings = json.loads((ROOT / "data" / "bookings.json").read_text())["bookings"]
    latest = {}
    for b in sorted(bookings, key=lambda b: b.get("createdAt", "")):
        pid = str(b.get("idPerson") or "").strip()
        first, last = (b.get("firstName") or "").strip(), (b.get("lastName") or "").strip()
        if not pid or not first or not last or first in ("–", "-"):
            continue
        latest[(pid, first, last)] = b  # neueste Buchung gewinnt (E-Mail, Jahreskurs)
    out = []
    for (pid, first, last), b in latest.items():
        out.append({"f": first, "l": last, "i": pid,
                    "e": (b.get("email") or "").strip(), "k": (b.get("jahreskurs") or "").strip()})
    return sorted(out, key=lambda p: (p["l"].lower(), p["f"].lower()))


def read_extra(path):
    out = []
    with open(path, newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            r = {k.strip().lower(): (v or "").strip() for k, v in r.items() if k}
            p = {"f": r.get("vorname", ""), "l": r.get("nachname", ""), "i": r.get("id-person", ""),
                 "e": r.get("e-mail", ""), "k": r.get("jahreskurs", "")}
            if p["f"] and p["l"] and p["i"]:
                out.append(p)
    return out


def set_admin_hash(h):
    cfg = ROOT / "js" / "config.js"
    s = cfg.read_text()
    s2 = re.sub(r'adminKeyHash:\s*"[^"]*"', f'adminKeyHash: "{h}"', s)
    if s2 == s and h not in s:
        raise SystemExit("adminKeyHash in js/config.js nicht gefunden")
    cfg.write_text(s2)


def update_roster(ps):
    """Personen in data/students.json eintragen (Basis für die Personensuche bei Gastbuchungen)."""
    path = ROOT / "data" / "students.json"
    data = json.loads(path.read_text()) if path.exists() else {"students": []}
    roster = {(x["idPerson"], x["firstName"], x["lastName"]): x for x in data.get("students", [])}
    for p in ps:
        roster[(p["i"], p["f"], p["l"])] = {"firstName": p["f"], "lastName": p["l"], "idPerson": p["i"],
                                            "email": p["e"], "jahreskurs": p["k"]}
    out = sorted(roster.values(), key=lambda x: (x["lastName"].lower(), x["firstName"].lower()))
    path.write_text(json.dumps({"students": out}, ensure_ascii=False, indent=2) + "\n")
    return len(out)


def payload(p):
    return json.dumps({"ma": 1, **p}, ensure_ascii=False, separators=(",", ":"))


def draw_qr(c, data, x, y, size):
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0)
    qr.add_data(data)
    qr.make(fit=True)
    m = qr.get_matrix()
    n = len(m)
    cell = size / n
    c.setFillColorRGB(0, 0, 0)
    for r, row in enumerate(m):
        for col, dark in enumerate(row):
            if dark:
                c.rect(x + col * cell, y + size - (r + 1) * cell, cell + 0.01, cell + 0.01, stroke=0, fill=1)


def draw_card(c, x, y, w, h, data, name, sub):
    c.setStrokeColorRGB(0.8, 0.8, 0.8)
    c.setLineWidth(0.3)
    c.setDash(2, 2)
    c.rect(x, y, w, h, stroke=1, fill=0)
    c.setDash()
    qx = x + (w - QR_SIZE) / 2
    qy = y + h - 6 * mm - QR_SIZE
    draw_qr(c, data, qx, qy, QR_SIZE)
    font, fs = "Helvetica-Bold", 10
    while c.stringWidth(name, font, fs) > w - 6 * mm and fs > 6:
        fs -= 0.5
    c.setFillColorRGB(0, 0, 0)
    c.setFont(font, fs)
    c.drawRightString(qx + QR_SIZE, qy - 5.5 * mm, name)  # Name unten rechts
    c.setFont("Helvetica", 7)
    c.setFillColorRGB(0.4, 0.4, 0.4)
    c.drawRightString(qx + QR_SIZE, qy - 9 * mm, sub)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("-o", "--out", default=str(ROOT / "login-qr-codes.pdf"))
    ap.add_argument("--extra", help="CSV mit zusätzlichen/neuen Personen")
    ap.add_argument("--only-extra", action="store_true", help="nur Personen aus --extra drucken")
    ap.add_argument("--new-admin-key", action="store_true")
    ap.add_argument("--no-roster", action="store_true", help="data/students.json nicht aktualisieren")
    args = ap.parse_args()

    ps = [] if args.only_extra else people()
    if args.extra:
        known = {(p["i"], p["f"], p["l"]) for p in ps}
        ps += [p for p in read_extra(args.extra) if (p["i"], p["f"], p["l"]) not in known]
    if any(p["i"] == "3388" for p in ps):
        print("Hinweis: ID 3388 ist für Admin reserviert und wird übersprungen.")
        ps = [p for p in ps if p["i"] != "3388"]

    page_w, page_h = A4
    cell_w = (page_w - 2 * MARGIN_X) / COLS
    cell_h = (page_h - 2 * MARGIN_Y) / ROWS
    c = canvas.Canvas(args.out, pagesize=A4)
    c.setTitle("Materialausgabe – Login-QR-Codes")

    if args.new_admin_key:
        key = secrets.token_urlsafe(24)
        set_admin_hash(hashlib.sha256(key.encode()).hexdigest())
        draw_card(c, MARGIN_X, page_h - MARGIN_Y - cell_h, cell_w, cell_h,
                  json.dumps({"ma": 1, "admin": key}, separators=(",", ":")), "ADMIN", "Preise & Export – sicher aufbewahren")
        if ps:
            c.showPage()
        print("Neuer Admin-Schlüssel: Hash in js/config.js gesetzt – committen und deployen.")

    per_page = COLS * ROWS
    for i, p in enumerate(ps):
        if i and i % per_page == 0:
            c.showPage()
        k = i % per_page
        col, row = k % COLS, k // COLS
        draw_card(c, MARGIN_X + col * cell_w, page_h - MARGIN_Y - (row + 1) * cell_h, cell_w, cell_h,
                  payload(p), f'{p["f"]} {p["l"]}', f'ID {p["i"]}')
    c.save()
    print(f"{len(ps)} QR-Codes → {args.out}")
    if not args.no_roster:
        print(f"data/students.json: {update_roster(ps)} Personen (committen)")


if __name__ == "__main__":
    main()
