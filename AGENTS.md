# AGENTS.md – Hinweise für weitere Arbeit an diesem Repository

Diese Anwendung ist ein bewusst schlankes, aber regelstrenges Ticketing-System für eine Hausverwaltung. Wenn du (Mensch oder Agent) hier weiterarbeitest, halte die folgenden invarianten Grenzen ein.

## Grundhaltung

- **Regeln gehören auf den Server, nicht in die Oberfläche.** Keine Status-, Kosten-, Freigabe- oder Sichtbarkeitsentscheidung darf nur im Client oder per CSS getroffen werden.
- **Nichts geht verloren.** Originalnachrichten in `Nachricht` sind unveränderlich; Statuswechsel in `StatusWechsel` sind ein Protokoll, keine überschreibbaren Felder.
- **Das System handelt nicht eigenmächtig nach außen.** Kein E-Mail-/WhatsApp-Versand, kein automatisches Freigeben, kein automatisches Fortschalten über `Neu`, keine Bankdatenänderung. Alles, was die Verwaltung bestätigen muss, braucht eine explizite Aktion.
- **Unsicherheit sichtbar machen statt raten.** Neue Klassifizierungsregeln immer mit Begründung (`zusammenfassung`) und, wenn nötig, `pruefHinweis` versehen.

## Karte des Codes

| Pfad | Verantwortung |
|---|---|
| `docs/PLAN.md`, `docs/SPEC.md`, `docs/ENTSCHEIDUNGEN.md` | Plan vor Code, Analyse der 14 Nachrichten, Entscheidungen und Korrekturen |
| `prisma/schema.prisma` | Datenmodell (Meldung, Nachricht, NachrichtZuordnung, Kommentar, StatusWechsel, Freigabe, Eigentuemer) |
| `src/lib/domain.ts` | **Reine** Geschäftsregeln: Statusfolge, Freigabe ab 500 €, Notfall, Priorität. Keine DB-/UI-Abhängigkeit! |
| `src/lib/access.ts` | Rollen und Sichtbarkeitsfilter vor der Auslieferung |
| `src/lib/session.ts`, `src/lib/zugriff.ts` | Cookie-Sitzung (Demo-Umschalter), Zugriffsprüfung pro Meldung |
| `src/lib/ingest.ts` | Deterministischer Parser/Klassifizierer/Gruppierer/Splitter für Nachrichten |
| `src/lib/import.ts` | Validierung + idempotente Persistenz, Zuordnung zu bestehenden Meldungen |
| `src/lib/service.ts` | Schreibaktionen: Regeln prüfen, dann transaktional schreiben und protokollieren |
| `src/lib/http.ts`, `src/lib/seiten.ts`, `src/lib/ui.tsx`, `src/lib/stammdaten.ts` | Formular-/Redirect-Helfer, Seiten-Schutz, UI-Bausteine, Eigentümer/Betriebe |
| `src/app/api/**` | POST-Route-Handler: erst Sitzung + Rolle + Meldungssichtbarkeit, dann Service |
| `src/app/**` | Server Components: Dashboard, Posteingang, Meldungen + Detail, Freigaben, Mieter/neu |
| `scripts/seed.ts`, `scripts/import.ts` | CLI-Einrichtung und inkrementeller Import |
| `tests/**` | Domain-, Import- und HTTP-Integrationstests |

## Was beim Ändern zu beachten ist

1. **Neue Regel → zuerst `src/lib/domain.ts`, dann `src/lib/service.ts`, dann Test.** Die Regeln müssen ohne laufende App per `npm test` prüfbar sein.
2. **Neuer Schreib-Endpunkt → immer** `liesSitzung()`, Rollenprüfung, `meldungFuerSitzung()` (oder explizite Verwaltungsprüfung) und `sucheZurueck()` für Redirects.
3. **Neue Mieter-Sichtbarkeit → `src/lib/access.ts` erweitern**, nie nur ein `if (rolle === ...)` in einer Seite einbauen.
4. **Neues Nachrichtenformat → `validiereRohNachrichten` in `src/lib/import.ts` erweitern** und einen Fall in `tests/ingest.test.ts` ergänzen.
5. **UI-Texte auf Deutsch**, schlicht und ohne externe UI-Bibliothek; Status-Anzeige über `STATUS_ANZEIGE` aus `src/lib/ui.tsx` (keine rohen Enums `Geprueft`/`InArbeit` im Verlauf).
6. **Keine Zugangsdaten, privaten Daten oder `.db`-Dateien committen.** `.env` enthält ausschließlich `DATABASE_URL="file:./dev.db"`.

## Befehle

```powershell
npm install
npm run setup          # prisma generate + db push + seed aus nachrichten.json
npm run dev            # http://localhost:3000
npm run build          # vor Integrationstest und Produktionsstart
npm test               # 24 Tests, inkl. HTTP-Durchspiel gegen prisma/test.db
npm run import -- <datei.json>
```

Der Integrationstest startet `next start` auf Port 3123 mit einer temporären `prisma/test.db` und räumt sie danach auf. Er setzt einen Produktions-Build (`npm run build`) voraus.

## Bekannte Schwächen (bewusst offen)

- Der Import ist regelbasiert und auf die 14 Nachrichten plus ähnliche Fälle zugeschnitten; bei neuen Formulierungen, neuen Häusern oder ganz neuen Themen sind Prüfhinweise und manuelle Zuordnung nötig.
- Keine echte Authentifizierung: Der Rollen-Umschalter setzt ein Cookie; auf dem Server wird es geprüft, aber es ist kein Login/Session-Schutz gegen aktives Manipulieren des Cookies.
- Kein Versand, kein Datei-Upload, keine Mobile-Optimierung, kein Deployment.
- Freigaben werden im System dokumentiert, aber nicht automatisch an Eigentümer versendet; der Nachweis wird von der Verwaltung eingetragen.
