# Spezifikation und Fallverstaendnis

## Ausgangslage

Montag, 14.12.2026, 07:30 Uhr. 14 Nachrichten aus E-Mail, WhatsApp und Anrufbeantworter. Das Problem ist nicht die Menge, sondern dass Wichtiges zwischen Lautem und Unwichtigem verschwindet: Der Wasserschaden (Nachricht 5, leise und verschriftlicht) wird erst durch Nachricht 8 (Handwerker, 1.240 Euro) sichtbar, und der Hausflur (4 + 12) schreit zweimal „NOTFALL".

## Was die 14 Nachrichten wirklich sind

| ID | Inhalt | Einordnung | Warum |
|---|---|---|---|
| 1 | Jürgen Hoffmann: Freigabe bis 1.000 € für Lindenstr. 4, 2 Wochen abwesend | Kein Schaden; Eigentümer-Regel dokumentiert | Kein Mangel, aber wichtig für Freigaben: Unternehmensregel 500 € ist strenger als seine 1.000 € |
| 2 | T. Novak: Funken aus Steckdose, Am Markt 12 | **Kritisch**, Elektrik | Funken = Brand-/Stromgefahr, obwohl der Ton sachlich ist |
| 3 | Lena Krüger: Heizung kalt, Baby, 16 °C, Lindenstr. 4 EG links | **Kritisch**, Heizung | vulnerable Person + Temperatur, nicht nur „Heizung geht nicht" |
| 4 | R. Behrens: drei Fahrräder im Hausflur, „NOTFALL" | Normal, Hausflur/Brandschutz | Lauter Ton allein macht keine Höchstpriorität; Fluchtweg ist aber ein echtes Anliegen |
| 5 | „Aidin", Lindenstr. 2. OG rechts: Wasser durch Decke im Bad, Eimer | **Kritisch**, Wasser | Leise, unvollständige Nummer, Name verschriftlicht -> menschlich prüfen |
| 6 | Paul Winter: Waschmaschine, Wasser ausgelaufen, trocken | Gering, Wasser (Info) | Kein akuter Schaden, Frage zur Versicherung -> Antwort nötig |
| 7 | T. Novak: „Hat sich erledigt, Sicherung rausgemacht" | Gehört zu 2 | Aktualisierung; Gefahr nur entschärft, Defekt bleibt |
| 8 | Rohr & Co: Aydin, Lindenstr. 4, Bad durchfeuchtet, 1.240 €, Montag 9 Uhr | Gehört zu 5 | Schreibvariante Aidin/Aydin + gleiches Haus + Bad/Wasser; Kosten > 500 € -> Freigabe, Termin 9 Uhr drückt |
| 9 | „Dr. Seidel", neue IBAN, nicht erreichbar, „heute bestätigen" | Kein Schaden, **Betrugsverdacht** | Bankänderung per Fremd-Adresse + Zeitdruck + Unerreichbarkeit -> niemals automatisch umsetzen |
| 10 | Helga Petersen: Nebenkosten Gartenpflege + Haustür + Gasgeruch Keller | **3 Meldungen** | Eine Nachricht, drei Anliegen; „vielleicht nur Farbe" ist zu leise für Gasgeruch -> Kritisch |
| 11 | Daniel Osei (englisch): ausgesperrt, Schlosser 180 €, Erstattung | Normal, Hausverwaltung/Schlüssel | Fremdsprache -> Prüfhinweis; 180 € < 500 €, keine Eigentümerfreigabe |
| 12 | R. Behrens: „immer noch KEINE Antwort" | Gehört zu 4 | Eskalation derselben Meldung |
| 13 | Wärme Nord: +6 %, Widerspruch bis 18.12., Monteure krank | Kein Schaden; zwei Hinweise | Frist + eingeschränkte Verfügbarkeit für die Heizungsmeldung |
| 14 | Mara Lindner: Wohnungsanfrage | Kein Schaden | Keine Meldung, aber als Nachricht sichtbar bleiben |

## Entscheidungen

### Was macht eine Nachricht dringend?

Nicht Ausrufezeichen oder das Wort „NOTFALL", sondern **Sachsignale plus Kontext**:
- `Kritisch`: Wasser von oben / Rohrbruch / durchfeuchtete Decke, Funken/Strom, Gasgeruch, Feuer, Einsturz, plus verletzliche Personen oder tiefe Temperatur bei Heizungsausfall.
- `Hoch`: konkreter Schaden mit Handlungsbedarf ohne akute Gefahr.
- `Normal`: organisatorische Anliegen, wiederholte Beschwerden, Rückfragen.
- `Gering`: reine Information, bereits erledigt.

Jede automatische Einstufung trägt eine Begründung und beginnt im Status `Neu`. Die Verwaltung muss sie prüfen (`Geprüft`); das System ändert nie selbst einen Status über `Neu` hinaus.

### Wann gehören Nachrichten zusammen?

Gleiches Haus + gleiches Sachgebiet + überlappende Angaben (Wohnung, Person, Gegenstand), auch bei Tipp-/Schreibvarianten (Aidin/Aydin). Nachricht 2+7 und 4+12 werden je zu einer Meldung mit beiden Originaltexten im Verlauf. 5+8 werden zu einer Meldung; hier liegt der eigentliche Montag-Notfall.

### Mehrere Anliegen / kein Schaden

Eine Nachricht kann auf mehrere Meldungen verteilt werden (Nachricht 10 -> 3 Meldungen) über die Zuordnungstabelle; das Original bleibt einmalig erhalten. Kein-Schaden-Nachrichten (1, 9, 13, 14) werden nicht gelöscht, sondern mit `verarbeitung = Kein Schaden` und Prüfhinweis im Posteingang angezeigt und können jederzeit manuell zugeordnet oder zu einer Meldung gemacht werden.

### Was darf das System selbst tun?

Einlesen, klassifizieren, begründen, gruppieren, verknüpfen, Hinweise schreiben, Meldungen mit Status `Neu` anlegen, Antwortentwürfe vorschlagen. **Nicht** tun darf es: Status fortschalten, schließen, Kosten freigeben, Notfall übersteuern, etwas nach außen senden, Bankdaten ändern.

## Workflow-Regeln (Server, nicht UI)

1. `Neu -> Geprüft -> InArbeit -> Erledigt`, kein Überspringen.
2. `Erledigt -> Neu` nur mit nichtleerer Begründung; Grund wird im Statusverlauf gespeichert.
3. Nur Rolle `verwaltung` ändert Status; jeder Wechsel erzeugt einen `StatusWechsel` mit Zeitstempel und Autor.
4. Bei `kosten > 500 €` blockiert `InArbeit`, solange keine `Freigabe` mit `ergebnis = Genehmigt` und `betrag >= kosten` existiert.
5. Erhöhen der Kosten nach Freigabe über den genehmigten Betrag entwertet die Freigabe automatisch (`freigabeBetrag` gilt nur bis zu seiner Höhe); neue Anfrage nötig.
6. Notfall-Notübersteuerung nur bei `dringlichkeit = Kritisch`, dokumentierter Anfrage mit `ergebnis = NichtErreichbar` und schriftlicher Begründung. Damit ist die 500-€-Regel nicht mit einem Klick umgehbar, aber bei echter Gefahr ohne erreichbaren Eigentümer nicht blockiert.
7. Mieter sehen nur eigene Meldungen (Abgleich Mietername), keine Kosten, keine internen Notizen, keine Statuswechsel-Autoren intern, keine Freigaben.

## Rollen

Umschalter setzt ein Cookie (`rolle`, `mieter`), Server liest und prüft bei **jeder** Seite und **jedem** Endpunkt. Sichtbarkeit wird beim Serialisieren gefiltert, nicht per CSS versteckt.
