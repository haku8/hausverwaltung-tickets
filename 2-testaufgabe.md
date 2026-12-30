# Testaufgabe Extended — Fullstack-Entwickler:in

## Briefing

### Worum es uns geht

Du baust ein kleines Ticketing-System für eine Hausverwaltung. Eine genau beschriebene App baut ein KI-Agent heute weitgehend allein. Deshalb geben wir dir einen klaren Rahmen, lassen aber wichtige Entscheidungen offen. Uns interessiert dein Anteil:

- Wie planst du, bevor Code entsteht?
- Was hältst du für wichtig, und was lässt du bewusst weg?
- Wie führst du deine Agenten, und wann greifst du ein?
- Woher weißt du, dass das Ergebnis stimmt?

### Ablauf

| Schritt | Aufwand | Was passiert |
|---|---|---|
| Aufgabe | ca. 3 bis 5 Stunden eigener Zeit | Du planst und baust. Wie lange deine Agenten laufen, spielt keine Rolle. |
| Abgabe | Donnerstag, 17. Dezember 2026, 12 Uhr | Du lädst uns in dein privates GitHub-Repository ein. |
| Gespräch | ca. 1 Stunde, nach Absprache | Wir melden uns am Freitag, 18. Dezember. Im Gespräch arbeiten wir gemeinsam mit deiner Lösung weiter. |

### Tech-Stack

| Technologie | Vorgabe |
|---|---|
| Frontend | React mit TypeScript |
| Backend | **Freie Wahl:** Next.js mit Prisma oder Django |
| Datenbank | SQLite reicht (kein Docker nötig) |
| UI-Komponenten | Freie Wahl, zum Beispiel shadcn/ui |
| KI-Werkzeuge | Ausdrücklich erwünscht: Claude Code, Codex, Cursor, eigene Skills, mehrere Agenten |

Falls deine Lösung selbst ein Sprachmodell nutzt, muss sie sich auch ohne deinen API-Schlüssel ausprobieren lassen.

### Fragen

Kannst du uns jederzeit stellen. Oder du triffst eine Annahme, schreibst sie auf und arbeitest weiter.

**Unsicher, ob du richtig liegst?** Schick uns gern vor dem Bauen deinen Plan in ein paar Stichpunkten. Wir sagen dir kurz, ob er am Ziel vorbeigeht. Das ist freiwillig und zählt nicht gegen dich.

---

## Der Fall

Firma, Personen und Nachrichten sind erfunden.

Mieter melden Schäden an ihren Wohnungen. Die Verwaltung bearbeitet die Meldungen, ändert den Status und klärt Fragen über Kommentare. Sabine Berger, die Geschäftsführerin, schreibt uns dazu:

> Montags ist es am schlimmsten. Übers Wochenende läuft alles auf: E-Mails, WhatsApp, Anrufbeantworter. Bis ich weiß, was wirklich wichtig ist, ist es halb elf. Neulich ist zwischen lauter Beschwerden über Fahrräder ein Rohrbruch untergegangen.
>
> Ich will um acht wissen, was zu tun ist, und dass nichts verloren geht. Abtippen wollen wir die Nachrichten nicht.
>
> Aufträge über 500 Euro brauchen vorher die Freigabe vom Eigentümer.

Ihr Sachbearbeiter, Herr Yilmaz, ist skeptisch: „Wenn das Ding einmal etwas Falsches rausschickt, bin ich derjenige, der angerufen wird."

In `nachrichten.json` liegt der Posteingang von diesem Wochenende: 14 Nachrichten, unvollständig und durcheinander, manche zu laut und manche zu leise. Es ist Montag, der 14. Dezember 2026, 7:30 Uhr.

| Haus | Eigentümer | Kontakt laut Akte |
|---|---|---|
| Lindenstr. 4 | Jürgen Hoffmann | j.hoffmann@hoffmann-immo.example |
| Am Markt 12 | Dr. Martin Seidel | praxis@dr-seidel.example |
| Gartenweg 7 | Ute Voigt | u.voigt@mail.example |

| Betrieb | Wofür |
|---|---|
| Rohr & Co | Wasser und Sanitär |
| Wärme Nord | Heizung, mit Wartungsvertrag |
| Elektro Franke | Elektrik |
| Tischlerei Voss | Türen und Fenster |

---

## Deine Aufgabe

Baue eine **mehrseitige Webanwendung**, mit der die Hausverwaltung an diesem Montag wirklich arbeiten kann.

### 1. Datenmodell

Entwirf ein Datenmodell mit mindestens:

- **Meldung:** Titel, Beschreibung, Kategorie, Dringlichkeit, Status, Haus, Mieter, Erstellungsdatum
- **Kommentar:** Text, Autor, Zeitstempel, zugehörige Meldung
- **Nachricht:** der Originaltext aus dem Posteingang und was daraus geworden ist
- **Freigabe:** Betrag, Eigentümer, Ergebnis, Zeitpunkt

Weitere Modelle sind willkommen.

### 2. Posteingang

Die Nachrichten aus `nachrichten.json` werden eingelesen und zu Meldungen. Später müssen weitere Nachrichten im selben Format dazukommen können, ohne bisherige Arbeit zu überschreiben.

**Deine Entscheidung:** Was macht eine Nachricht dringend? Wann gehören mehrere zusammen? Was passiert, wenn eine Nachricht mehrere Anliegen enthält oder gar kein Schaden ist? Was darf das System selbst tun, und was muss ein Mensch bestätigen?

### 3. Workflow

```
Neu → Geprüft → In Arbeit → Erledigt
```

- Schritte lassen sich nicht überspringen.
- Eine erledigte Meldung lässt sich mit Begründung wieder öffnen.
- Nur die Verwaltung ändert den Status. Jeder Wechsel wird mit Zeitstempel gespeichert.
- Kostet ein Auftrag mehr als 500 Euro, geht die Meldung erst nach Freigabe in Arbeit. Die Verwaltung fragt die Freigabe an und trägt das Ergebnis ein.

**Deine Entscheidung:** Wo und wie setzt du diese Regeln durch? Was passiert, wenn der Preis nach der Freigabe steigt oder Gefahr besteht und niemand erreichbar ist?

### 4. Rollen und Seiten

Ein echter Login ist nicht nötig, ein Umschalter genügt. Was eine Rolle sehen und tun darf, muss trotzdem auf dem Server gelten.

**Verwaltung:**

| Seite | Welche Frage sie beantwortet |
|---|---|
| **Dashboard** | Was ist heute zuerst zu tun, und warum? Wo hängt etwas? |
| **Posteingang** | Was ist hereingekommen, und was wurde daraus? |
| **Meldungen** | Alle Meldungen mit Filter und je einer Detailseite: Nachrichten, Status, Verlauf, Kommentare, Kosten |
| **Freigaben** | Worauf warten wir bei welchem Eigentümer? |

**Mieter:**

- neue Meldung erstellen
- nur eigene Meldungen sehen und ihren Status verfolgen
- Kommentare lesen und schreiben
- keine Kosten und keine internen Notizen sehen

### 5. Kommentare

Jede Meldung hat einen Verlauf, älteste Einträge oben, mit Autor und Zeitstempel. Beide Rollen können schreiben, leere Kommentare werden abgelehnt. Die Verwaltung kann interne Notizen schreiben, die Mieter nicht sehen.

### 6. Bonus (freiwillig)

Höchstens eine Sache, zum Beispiel Antwortentwürfe, die ein Mensch prüft und freigibt, oder eine eigene Idee. Ein Bonus gleicht keinen wackeligen Kern aus.

### Nicht nötig

Echte Anbindung an E-Mail oder WhatsApp, tatsächlicher Versand, Datei-Uploads, Deployment, Docker und mobile Optimierung.

---

## Was wir mindestens erwarten

**Eine kleine, echte Anwendung, die man benutzen und prüfen kann.** Stell dir vor, sie ist der Anfang eines Produkts, an dem wir gemeinsam weiterbauen. Ein sauberes Datenmodell, klare Regeln und sinnvolle Tests sind uns wichtiger als eine schicke Oberfläche, hinter der wenig steckt.

**Diese Abläufe spielen wir mit deiner Abgabe selbst durch:**

1. Anwendung nach der README auf einem frischen Rechner einrichten, starten und die Tests ausführen.
2. Auf dem Dashboard den wichtigsten Punkt öffnen, die Meldung bearbeiten und prüfen, ob alle Seiten den neuen Stand zeigen.
3. Einen Auftrag über 500 Euro eintragen, die Freigabe einholen und erst dann in Arbeit setzen. Wir probieren auch, die Regel zu umgehen.
4. Als Mieter eine Meldung erstellen, kommentieren und prüfen, dass fremde Meldungen, Kosten und interne Notizen nicht sichtbar sind.
5. Die Anwendung neu starten und weitere Nachrichten einlesen. Die bisherige Arbeit muss noch da sein, und jede Nachricht lässt sich weiter zuordnen.

**Das genügt uns nicht, auch wenn es gut aussieht:**

- eine einzelne Seite, die Nachrichten nur sortiert oder zusammenfasst
- ein Klick-Prototyp oder ein Dashboard mit fest eingetragenen Inhalten
- Änderungen, die nach dem Neuladen verschwinden
- ein Konzept ohne lauffähige Anwendung

**Wenn die Zeit knapp wird,** kürze in dieser Reihenfolge: Bonus, Gestaltung, Filter. Halte die fünf Abläufe lieber einfach, aber vollständig. Was fehlt, schreibst du in die README.

## Abgabe

Ein privates GitHub-Repository. Lade uns bitte als Collaborator ein, unter *Settings → Collaborators → Add people*:

- GitHub-Handle: `onesoftwaresolutions`
- oder per E-Mail: one.softwaresolutions@yahoo.com

Ins Repository gehören:

- [ ] **Anwendung und README:** Einrichtung, Start, Tests und wie man neue Nachrichten einliest
- [ ] **Automatisierte Tests** für die Stellen, an denen ein Fehler am meisten Schaden anrichten würde. Welche das sind, entscheidest du.
- [ ] **Arbeitsunterlagen**, so wie sie entstanden sind: zum Beispiel Plan, Spezifikation, Tickets, `AGENTS.md` oder `CLAUDE.md`. Die Form ist dir überlassen, Chatverläufe brauchen wir nicht.
- [ ] **Sinnvolle Git-Historie**, nicht ein einzelner Commit
- [ ] **Ein bis zwei Seiten von dir**, gern in Stichpunkten und in deinen eigenen Worten:
  - Was hast du gebaut, was bewusst nicht, und warum?
  - Was war unklar, und wie hast du entschieden?
  - Was hast du deinen Agenten überlassen, was nicht?
  - Wo musstest du korrigieren oder die Richtung ändern? Zwei oder drei Beispiele mit Anlass.
  - Woher weißt du, dass die richtigen Dinge oben stehen? Wo würdest du der Lösung noch nicht trauen?

Bitte keine Zugangsdaten oder privaten Inhalte ins Repository legen.

## Bewertung

| Kriterium | Was wir anschauen |
|---|---|
| Funktioniert es? | Die fünf Abläufe laufen durchgängig |
| Verständnis des Falls | Wichtiges erkannt, Zusammenhänge gesehen, Unsicherheit benannt |
| Fundament | Datenmodell, Regeln auf dem Server, klare Struktur, erweiterbar |
| Planung und Agentenführung | Plan vor Code, sinnvolle Arbeitspakete, begründete Eingriffe |
| Verlässlichkeit | Passende Tests, bekannte Schwächen offen benannt |
| Bedienbarkeit | Frau Berger versteht ohne Erklärung, was sie tun soll |

Nicht bewertet werden die Menge an Code, aufwendiges Design und die Wahl der KI-Werkzeuge.

## Das Gespräch danach

- Du zeigst uns deine Lösung und wie du vorgegangen bist.
- Wir geben ein paar neue Nachrichten hinein und schauen gemeinsam, was passiert.
- Du baust mit deinem eigenen Setup eine kleine Änderung ein, und wir schauen dir dabei zu. Sie muss nicht fertig werden.

Halte dafür deine Entwicklungsumgebung bereit. Sonst musst du nichts vorbereiten.

Eine perfekte Lösung gibt es nicht. Wenn du an einer Stelle anders entscheidest, als wir es erwarten, und es gut begründest, ist das ein Pluspunkt.
