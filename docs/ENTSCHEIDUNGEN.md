# Entscheidungen, Architektur und Vorgehen

Dieses Dokument ergänzt `docs/PLAN.md` (vor Code) und `docs/SPEC.md` (Fallverständnis) um die tatsächlich umgesetzten Entscheidungen und die Korrekturen während der Arbeit.

## 1. Warum Next.js + Prisma + SQLite

Die Aufgabenstellung lässt das Backend frei, verlangt React/TypeScript und SQLite. Next.js App Router erlaubt Server Components für alle Leseseiten und schlanke POST-Route-Handler für Schreibaktionen – ohne getrenntes API-Projekt und ohne Client-State-Synchronisation. Alle Regeln laufen serverseitig; die Oberfläche ist im Wesentlichen HTML mit Formularen. Prisma liefert ein typisiertes Schema und Transaktionen für Statuswechsel + Protokoll + Freigaben.

SQLite liegt als Datei unter `prisma/dev.db` (gitignored). Damit ist „Neustart“ direkt überprüfbar: Es gibt keinen In-Memory-Store.

## 2. Datenmodell

| Modell | Rolle |
|---|---|
| `Meldung` | Zentraler Vorgang: Titel, Beschreibung, Kategorie, Dringlichkeit, Status, Haus, Mieter, Wohnung, Erstellungsdatum; dazu Kosten, Auftraggeber, Freigabe-Snapshot, Notfall-Grund, Antwortentwurf |
| `Nachricht` | Unveränderlicher Originaltext + Kanal/Absender/Betreff/Eingang + `verarbeitung`, `zusammenfassung`, `pruefHinweis` |
| `NachrichtZuordnung` | N:M-Verknüpfung mit Grund – erlaubt 5+8 → 1 Meldung **und** 1 Nachricht → 3 Meldungen (Nr. 10) |
| `Kommentar` | Text, Autor, Rolle, `intern`, Zeitstempel; in der Datenbank sortiert nach `zeitstempel asc` |
| `StatusWechsel` | Unveränderliches Protokoll (`von`, `nach`, `autor`, `rolle`, `grund`, `zeitstempel`) |
| `Freigabe` | Betrag, Eigentümer, Ergebnis (`Ausstehend`/`Genehmigt`/`Abgelehnt`/`NichtErreichbar`), Anfrage- und Entscheidungszeitpunkt, Nachweis |
| `Eigentuemer` | Stammdaten aus der Aufgabenstellung (Haus → Name + Kontakt) |

## 3. Was das System darf – und was nicht

`src/lib/ingest.ts` ist deterministisch, regelbasiert und ohne API-Key. Es klassifiziert, begründet, gruppiert, splittet und legt ausschließlich Meldungen im Status `Neu` an. Unsicherheit wird als `pruefHinweis` sichtbar gemacht (z. B. „Haus aus verknüpfter Nachricht erschlossen – bitte bestätigen“, „Sprachnachricht enthält unverständliche Stellen“, „Betrugsverdacht bei IBAN-Änderung“).

Das System **setzt nie selbst** einen Status über `Neu` hinaus, genehmigt keine Kosten, übersteuert keinen Notfall, versendet keine Nachricht und ändert keine Bankdaten. Die Notübersteuerung existiert nur als dokumentierte, eng begrenzte menschliche Aktion.

### Dringlichkeit nach Signal statt Lautstärke

`Kritisch` entsteht aus Sachsignalen: Wasser von oben / durchfeuchtete Decke, Funken/Strom, Gasgeruch, plus Kontext (Baby, 16 °C). „NOTFALL“ in der Fahrradbeschwerde (4 + 12) bleibt `Normal` und erhält einen Brandschutz-Prüfhinweis. Jede Einstufung trägt eine Begründung; das Dashboard sortiert zusätzlich nach ungenehmigter Freigabe, Handwerker-Termin 9:00 Uhr und Alter der Meldung.

## 4. Regeldurchsetzung auf dem Server

Alle Schreib-Endpunkte unter `src/app/api/**` lesen die Sitzung aus Cookies, prüfen die Rolle, prüfen über `meldungFuerSitzung`, ob die Meldung für diese Identität sichtbar ist, und rufen erst dann eine Service-Funktion auf. `src/lib/service.ts` ruft vor jedem Schreibvorgang die reinen Regeln in `src/lib/domain.ts` auf.

- **Freigabe:** `FREIGABE_GRENZE = 500`. `freigabeBlockiert` vergleicht `kosten` mit dem höchsten genehmigten Betrag. `trageKostenEin` legt bei einer Überschreitung automatisch eine neue ausstehende Anfrage plus interne Notiz an. Die Bestätigung über `/freigaben` setzt `freigabeBetrag` und protokolliert den Nachweis.
- **Notfall:** `notfallErlaubt` verlangt `Kritisch` + mindestens eine Freigabe mit `NichtErreichbar` + ≥ 10 Zeichen Begründung. Ohne diese Kombination ist die 500-€-Regel nicht umgehbar (geprüft in Domain- und HTTP-Tests).
- **Sichtbarkeit:** `darfMeldungSehen`, `sichtbareKommentare` und `sichtbareMeldung` filtern vor dem Rendern bzw. Serialisieren. Mieter erhalten gar keine Kostenfelder, keine Freigaben, keine internen Notizen und keine Zuordnungs-Originaltexte. Ein `intern=on`-Feld im Mieter-Formular wird serverseitig ignoriert.
- **Idempotenter Import:** `importiereNachrichten` prüft die Struktur (`validiereRohNachrichten`), überspringt bekannte `Nachricht.id` und verarbeitet nur neue Nachrichten in einer Transaktion. Für passende neue Nachrichten wird geprüft, ob sie zu einer bestehenden offenen Meldung gehören; dann wird verknüpft statt dupliziert.

## 5. Bonus: Antwortentwurf mit menschlicher Freigabe

Herr Yilmaz' Sorge vor falschem Rausschicken ist der Grund, warum der einzige Bonus genau hier liegt: Die Verwaltung kann einen textbausteinbasierten Entwurf erzeugen, ihn im Formular bearbeiten und explizit „Geprüft & als sichtbare Antwort speichern“ klicken. Erst dann entsteht ein normaler, öffentlicher Kommentar mit Autor-Zusatz. Vorher ist der Entwurf nur für die Verwaltung sichtbar und wird nie versandt.

## 6. Führung der Agenten und eigene Eingriffe

Der Plan (`docs/PLAN.md`) und die Fallanalyse (`docs/SPEC.md`) wurden **vor** dem Code geschrieben. Die Arbeit wurde in aufeinander aufbauende Pakete zerlegt: Datenmodell/Regeln → Import → Endpunkte → Seiten → Tests → Doku. Reine Regeln wurden bewusst von Datenbank und UI getrennt, damit sie direkt und ohne Server testbar sind.

Eigene Eingriffe und Korrekturen (Auswahl):

1. **Zu grobe Schlagwort-Erkennung im Import:** Ein erster Entwurf stufte Nachricht 4 wegen „NOTFALL“ als kritisch ein und erkannte `Versicherung` in „Sicherung rausgemacht“ als Versicherungsthema. Korrigiert durch wortgrenzenbasierte Muster, Sachsignal-Logik und explizite Prüfung der Testergebnisse gegen die 14 Nachrichten.
2. **Gruppierung über unvollständige Angaben:** Nachricht 5 („Aidin“, unbekannte Nummer, kein Haus im Text) und 8 („Aydin“, Haus aus Handwerker-Mail) wurden zunächst nicht zusammengeführt. Korrigiert durch Fuzzy-Abgleich von Name/Wohnung und Haus-Ableitung aus verknüpften Nachrichten – mit Prüfhinweis für die Verwaltung statt stiller Annahme.
3. **Mehrsprachigkeit und Satzgrenzen:** Nachricht 11 ist englisch („locked out“, „locksmith“); „3. OG“ wurde beim Splitten fälschlich als Satzende interpretiert. Beides über Tests gefunden und korrigiert.
4. **Test- vs. Produktverhalten:** Die Integrationstests deckten auf, dass Eigentümer-Stammdaten nur beim CLI-Seed, nicht aber beim direkten API-Import angelegt wurden, und dass ein `zurueck`-Feld unvalidiert als Redirect-Ziel übernommen werden konnte. Beides auf dem Server behoben (`EIGENTUEMER` beim Import upserten, `sucheZurueck` überall).
5. **Darstellung vs. Regel:** Der Statusverlauf zeigte zunächst interne Enums (`Geprueft`, `InArbeit`) statt „Geprüft“ / „In Arbeit“. Die Anzeige wurde vereinheitlicht; die Regeln selbst blieben unverändert.

Die Tests sind nicht nur „grün zu machen“, sondern als Nachweis der gefährlichsten Stellen angelegt: Status-Sprünge, Freigabe-Bypass, Preiserhöhung nach Freigabe, Mieter-Isolation, idempotenter Import und Persistenz nach Neustart.

## 7. Was bewusst weggelassen wurde

Kein Sprachmodell (Betrieb ohne API-Key, deterministische Begründbarkeit), kein echtes Login (Umschalter mit Server-Prüfung genügt laut Aufgabe), kein Versand, kein Datei-Upload, kein Deployment, kein aufwendiges UI-Framework. Filter und Gestaltung sind schlicht gehalten, damit die Regeln im Vordergrund stehen.
