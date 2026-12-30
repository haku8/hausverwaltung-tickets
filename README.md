# Hausverwaltung · Meldungen

Eine kleine, lauffähige Mehrseiten-Anwendung für den Montagmorgen um 07:30 Uhr: 14 Nachrichten aus E-Mail, WhatsApp und Anrufbeantworter werden zu nachvollziehbaren Meldungen, ohne dass etwas verloren geht oder das System eigenmächtig nach außen handelt.

Stack: **Next.js 15 (App Router, React 19, TypeScript) · Prisma 6 · SQLite · Vitest**. Kein API-Key, kein Sprachmodell im Betrieb, kein Docker.

---

## 1. Einrichtung auf einem frischen Rechner

Voraussetzungen: Node.js 20+ und npm (getestet mit Node 22 / npm 10 unter Windows).

```powershell
npm install
npm run setup
npm run dev
```

`npm run setup` führt `prisma generate && prisma db push && tsx scripts/seed.ts` aus: Es legt die SQLite-Datenbank `prisma/dev.db`, die Stammdaten (Eigentümer) und aus `nachrichten.json` die ersten 9 Meldungen an. Danach ist die Anwendung unter **http://localhost:3000** erreichbar.

Die `.env` enthält nur `DATABASE_URL="file:./dev.db"` – keine Zugangsdaten. Beim ersten `npm install` kann npm Warnungen zu blockierten Install-Skripten (Prisma/esbuild) ausgeben; `npm run setup` generiert den Prisma-Client trotzdem explizit. Falls die Datenbank je neu aufgebaut werden soll: `Remove-Item prisma/dev.db; npm run setup`.

Für einen Produktions-Build: `npm run build && npm start`.

## 2. Tests

```powershell
npm test
```

24 Tests in drei Dateien:

| Datei | Was geprüft wird |
|---|---|
| `tests/domain.test.ts` | Statusfolge ohne Sprünge, Wiederöffnen nur mit Begründung, 500-€-Grenze, Preis erhöht nach Freigabe, enge Notfall-Regel, Dashboard-Priorität, Server-Sichtbarkeit nach Rolle |
| `tests/ingest.test.ts` | Alle 14 Originalnachrichten bleiben erhalten, Kein-Schaden + Betrugsverdacht, Gruppierung (2+7, 4+12, 5+8 trotz Aidin/Aydin), Splitting von Nachricht 10, Dringlichkeit nach Sachsignal statt Lautstärke, neue Nachricht im selben Format |
| `tests/integration.test.ts` | Startet die gebaute App gegen eine eigene `prisma/test.db` und spielt alle fünf Abläufe aus der Aufgabenstellung per HTTP durch – inklusive Umgehungsversuchen, Rollenwechsel, Neustart und inkrementellem Import |

Vor `npm test` einmal `npm run build` ausführen, falls der Integrationstest gegen eine geänderte App läuft (der Test nutzt `next start`).

## 3. Weitere Nachrichten einlesen

Neue Nachrichten im selben JSON-Format wie `nachrichten.json` (Array von Objekten mit `id`, `kanal`, `eingang`, `von`, `betreff`, `text`):

```powershell
npm run import -- pfad/zu/weiteren-nachrichten.json
```

Alternativ in der Oberfläche (nur Rolle **Verwaltung**): **Posteingang → Weitere Nachrichten einlesen** – entweder einen Dateinamen relativ zum Projektverzeichnis angeben oder ein JSON-Array direkt einfügen. Dasselbe geht per `POST /api/import` mit `Content-Type: application/json` und dem Array im Body.

Der Import ist **idempotent über `Nachricht.id`**: bereits vorhandene IDs werden übersprungen, bestehende Meldungen, Status, Kommentare, Kosten und Freigaben werden nie überschrieben. Passt eine neue Nachricht zu einer bestehenden offenen Meldung (Haus + Thema + Person/Wohnung), wird sie dieser zugeordnet statt eine Dublette anzulegen. Jede Nachricht bleibt im Posteingang mit Originaltext, Einordnung, Prüfhinweis und Zuordnung sichtbar; die Verwaltung kann Zuordnungen auch manuell korrigieren.

## 4. Mit der Anwendung arbeiten

Oben rechts schaltet man zwischen **Verwaltung** (Sabine Berger) und **Mieter** um und wählt dabei einen Demo-Mieter. Es gibt kein echtes Login, aber **jede Seite und jeder Endpunkt prüft die Rolle auf dem Server**; Sichtbarkeit wird vor der Auslieferung gefiltert, nicht per CSS versteckt.

**Verwaltung:**
- **Dashboard** (`/`): „Was ist heute zuerst zu tun, und warum?“ mit Begründungen (Gefahr, ungenehmigte Kosten, Termindruck, Alter), „Wo hängt etwas?“ und Nachrichten ohne Ticket.
- **Posteingang** (`/posteingang`): alle Originalnachrichten, was daraus wurde, Prüfhinweise, Import, manuelle Zuordnung.
- **Meldungen** (`/meldungen`, Detail `/meldungen/[id]`): Filter, Statuswechsel mit Protokoll, Verlauf, Kommentare (auch intern), Originalnachrichten, Kosten, Freigaben, Antwortentwurf (Bonus).
- **Freigaben** (`/freigaben`): Eigentümer laut Akte, ausstehende Anfragen, Entscheidungen eintragen.

**Mieter:** `/mieter/neu` (eigene Meldung anlegen), `/meldungen` (nur eigene Meldungen und deren Status), Detailseite (Kommentare lesen/schreiben). Keine Kosten, keine internen Notizen, keine Freigaben.

### Regeln (Server, nicht Oberfläche)

1. `Neu → Geprüft → InArbeit → Erledigt`, kein Überspringen. `Erledigt → Neu` nur mit Begründung.
2. Nur Verwaltung ändert Status; jeder Wechsel wird mit Zeitstempel und Autor in `StatusWechsel` protokolliert.
3. `kosten > 500 €` blockiert `InArbeit`, bis eine `Freigabe` mit `ergebnis = Genehmigt` und `betrag >= kosten` vorliegt. Steigen die Kosten danach, wird automatisch eine neue Anfrage erzeugt und der Wechsel erneut gesperrt.
4. Notfall-Übersteuerung nur bei `Kritisch` **+** dokumentierter Freigabeanfrage mit `NichtErreichbar` **+** schriftlicher Begründung (≥ 10 Zeichen). Kein allgemeiner Bypass.
5. Kommentare: älteste zuerst, Autor + Zeitstempel, beide Rollen, leer wird abgelehnt; interne Notizen der Verwaltung sind für Mieter unsichtbar.
6. **Bonus (eine Sache):** Antwortentwurf auf der Detailseite. Er wird nie automatisch versandt oder gespeichert, sondern erst nach expliziter Prüfung und Freigabe durch die Verwaltung als sichtbarer Kommentar.

Die Regeln liegen als reine Funktionen in `src/lib/domain.ts` und werden in `src/lib/service.ts` vor jedem Schreibvorgang angewendet.

## 5. Die fünf Abläufe zum Nachvollziehen

1. `npm install && npm run setup && npm test && npm run dev` – Dashboard zeigt den Wasserschaden (Nachricht 5 + 8) vor den lauten Fahrradbeschwerden (4 + 12).
2. Dashboard → „Wasserschaden / Wasser von oben …“ → auf der Detailseite Status auf `Geprüft` setzen. Listen, Dashboard und Verlauf zeigen den neuen Stand sofort.
3. Kosten `1240` eintragen → Freigabe bei Jürgen Hoffmann erscheint unter `/freigaben`, `InArbeit` bleibt gesperrt. Versuche, direkt `InArbeit` zu setzen, als Mieter zu wechseln oder „Notfall“ ohne `NichtErreichbar` zu aktivieren, werden mit klarer Fehlermeldung abgewiesen. Nach `Genehmigt` ist `InArbeit` möglich; eine spätere Kostenerhöhung sperrt erneut.
4. Rolle Mieter (z. B. Lena Krüger) → neue Meldung anlegen, kommentieren. Fremde Meldungen, Kosten und interne Notizen sind weder in der Liste noch per direkter URL/API erreichbar.
5. Server stoppen und neu starten → alle Änderungen sind da. Unter `/posteingang` weitere Nachrichten im JSON-Format einlesen; alte Arbeit bleibt unangetastet, neue Nachrichten sind sichtbar und zuordenbar.

## 6. Arbeitsunterlagen und bekannte Grenzen

- `docs/PLAN.md` – Plan vor dem ersten Code
- `docs/SPEC.md` – Analyse aller 14 Nachrichten und Regelentscheidungen
- `docs/ENTSCHEIDUNGEN.md` – Architektur, Datenmodell, Agentenführung und Korrekturen
- `UEBER_MICH.md` – eigener Rückblick
- `AGENTS.md` – Hinweise für weitere Arbeit an diesem Repository

Bewusst **nicht** gebaut: echtes Login/Auth, E-Mail-/WhatsApp-Versand, Datei-Upload, Deployment, Sprachmodell im Betrieb, Mobile-Optimierung. Der Parser ist regelbasiert und auf diesen Fall zugeschnitten; unklare Fälle werden als Prüfhinweis markiert statt geraten. Bei neuen Nachrichten mit ungewohnten Formulierungen oder völlig neuen Häusern ist menschliche Prüfung nötig (siehe `UEBER_MICH.md`).
