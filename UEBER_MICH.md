# Über mich / Rückblick

*Persönliche Einordnung zur Abgabe, in eigenen Worten.*

## Was ich gebaut habe – und was bewusst nicht

Gebaut habe ich eine kleine, aber vollständige Mehrseiten-Anwendung: 14 Nachrichten aus dem Wochenende landen unverändert im Posteingang, werden regelbasiert zu neun Meldungen gruppiert bzw. aufgeteilt und auf dem Dashboard nach Sachlichkeit statt Lautstärke sortiert. Die Verwaltung kann Meldungen schrittweise bearbeiten, Kosten und Freigaben pflegen, Kommentare und interne Notizen schreiben, Nachrichten manuell zuordnen und Antwortentwürfe prüfen. Mieter sehen nur ihre eigenen Meldungen, können kommentieren und neue Meldungen anlegen. Alle Regeln laufen auf dem Server; SQLite sorgt dafür, dass ein Neustart nichts vernichtet.

Bewusst **nicht** gebaut habe ich ein Sprachmodell im Betrieb, einen echten Login, E-Mail-/WhatsApp-Versand, Datei-Uploads, Deployment oder eine aufwendige UI. Der Grund ist durchgehend derselbe: Die Aufgabe dreht sich um Vertrauen und Nachvollziehbarkeit, nicht um Glanz. Ein LLM hätte ohne API-Key nicht ausprobiert werden können und hätte bei „Sicherung rausgemacht“ oder „vielleicht nur Farbe“ geraten; ein regelbasierter Parser kann dagegen für jede Einstufung eine Begründung und einen Prüfhinweis ausgeben. Den Rollen-Umschalter erlaubt die Aufgabenstellung explizit – solange jede Seite und jeder Endpunkt die Rolle serverseitig prüft, genügt das für den Zweck. Versand und echte Freigabe-Kommunikation fehlen absichtlich, weil Herr Yilmaz genau davor Angst hat: „Wenn das Ding einmal etwas Falsches rausschickt, bin ich derjenige, der angerufen wird.“ Deshalb ist auch der einzige Bonus ein Antwortentwurf, der erst nach menschlichem Klick sichtbar wird.

## Was unklar war und wie ich entschieden habe

Die spannendsten Unklarheiten steckten in den Nachrichten selbst, nicht in der Technik:

- **Ist Nachricht 7 eine neue Meldung?** „Hat sich erledigt, Sicherung rausgemacht“ klingt nach Abschluss, ist aber dieselbe Steckdose wie Nachricht 2. Ich habe sie an Meldung 2 gehängt und als Prüfhinweis vermerkt: Die akute Gefahr ist entschärft, der Defekt bleibt. Automatisch schließen darf das System nicht.
- **Wie laut ist „NOTFALL“?** Nachricht 4 schreit wegen Fahrräder im Fluchtweg, Nachricht 5 flüstert über Wasser durch die Decke. Ich habe Dringlichkeit an Sachsignale gekoppelt (Wasser von oben, Funken, Gasgeruch, Baby/16 °C) und Lautstärke nur als Prüfhinweis markiert. Die Fahrräder bleiben `Normal` mit Brandschutz-Hinweis; der Wasserschaden ist `Kritisch`.
- **Was bedeutet Eigentümer Hoffmanns Freigabe bis 1.000 €?** Strenger gewinnt: Die Unternehmensgrenze von 500 € gilt zusätzlich. Das ist in den Stammdaten und im Prüfhinweis festgehalten, statt die 1.000 € als Ausnahme einzubauen.
- **Darf es bei Gefahr und Unerreichbarkeit eine Notübersteuerung geben?** Ein harter Ausschluss hätte bei echtem Wasserschaden und abwesendem Eigentümer die Arbeit blockiert; ein simpler „Notfall“-Checkbox hätte die 500-€-Regel ausgehöhlt. Deshalb nur die Kombination aus `Kritisch`, dokumentierter Anfrage mit `NichtErreichbar` und schriftlicher Begründung – protokolliert als interne Notiz.
- **Was passiert, wenn der Preis nach der Freigabe steigt?** Die alte Genehmigung deckt nur ihren eigenen Betrag. Eine Erhöhung erzeugt automatisch eine neue ausstehende Anfrage und sperrt `InArbeit` erneut. Das war mir wichtiger als ein schicker Freigabe-Dialog.
- **Nachricht 9 (neue IBAN):** Kein Schaden, aber Zeitdruck, Fremd-Adresse und angebliche Unerreichbarkeit. Ich habe sie als Kein-Schaden-Nachricht mit deutlichem Betrugsverdacht im Posteingang behalten und nirgends eine Bankänderung vorgesehen.

## Was ich den Agenten überlassen habe – und was nicht

Plan und Fallanalyse habe ich vor dem ersten Code geschrieben (`docs/PLAN.md`, `docs/SPEC.md`) und die 14 Nachrichten einzeln durchgearbeitet, bevor irgendeine Regel entstand. Den Agenten habe ich dann die Umsetzung in klaren Paketen überlassen: Schema und reine Regeln, Parser/Import, API-Endpunkte, Seiten, Tests, Doku. Dabei habe ich bewusst vorgegeben, dass `src/lib/domain.ts` keine Datenbank- und keine UI-Abhängigkeit bekommt – das war die wichtigste architektonische Entscheidung, weil dadurch die gefährlichsten Regeln direkt testbar sind.

Nicht überlassen habe ich die Bewertung der Nachrichten, die Wahl der Freigabe- und Notfallregeln und die Frage, was das System *nicht* tun darf. Bei jedem Paket habe ich die tatsächlichen Import-Ergebnisse gegen die 14 Nachrichten geprüft und bei Abweichungen eingegriffen, statt Tests einfach anzupassen, bis sie grün sind. Die Integrationstests habe ich als eigenes Durchspiel aller fünf Abläufe verstanden, nicht als Dekoration.

## Wo ich korrigieren musste

Drei Beispiele, in denen der erste Entwurf nicht gereicht hat:

1. **Schlagworte statt Sachverstand:** Die erste Klassifizierung stufte die Fahrradbeschwerde wegen „NOTFALL“ als kritisch ein und verwechselte in Nachricht 7 „Sicherung“ mit „Versicherung“. Ich habe die Muster auf Wortgrenzen und Sachsignale umgestellt und mit einem Test gegen genau diese beiden Fälle festgehalten.
2. **Zwei Nachrichten, eine Person, kein Haus:** Nachricht 5 („Aidin“, unbekannte Nummer, „Lindenstraße zweiter Stock rechts“) und Nachricht 8 („Aydin“, Haus aus der Handwerker-Mail) wurden zunächst nicht zusammengeführt – der leise Rohrbruch wäre in zwei Tickets zerfallen. Ich habe die Zuordnung über Name/Wohnung/Haus-Ableitung ergänzt und zusätzlich einen Prüfhinweis „Haus bitte bestätigen“ gesetzt, damit die Automatik nicht stillschweigend rät. Ähnlich musste ich „3. OG“ beim Splitten von Nachricht 10 und die englische Nachricht 11 („locked out“, „locksmith“) nachbessern.
3. **Lücken im Server-Schutz, die erst die Tests gefunden haben:** Eigentümer-Stammdaten wurden nur beim CLI-Seed, nicht beim API-Import angelegt; ein Formularfeld für das Redirect-Ziel wurde ungeprüft übernommen; im Statusverlauf standen interne Enums statt lesbarer deutscher Statusnamen. Alles drei habe ich auf dem Server bzw. in der Anzeige behoben und die Tests geschärft (unter anderem um einen absichtlich unvollständigen Import-Payload).

## Woher ich weiß, dass die richtigen Dinge oben stehen – und wo ich noch nicht traue

Dass der Wasserschaden oben steht, ist kein Bauchgefühl: Die Prioritätsfunktion in `src/lib/domain.ts` gibt Punkte für `Kritisch`, ungenehmigte 1.240 €, den angekündigten 9-Uhr-Termin und das Alter, und ein Test prüft explizit, dass dieser Punkt vor der lauten Fahrradbeschwerde liegt. Das Dashboard zeigt zu jeder Zeile die Begründung, damit Frau Berger die Sortierung nachvollziehen und bei Bedarf widersprechen kann. Die fünf Abläufe aus der Aufgabenstellung sind zusätzlich per HTTP gegen eine frische Datenbank durchgespielt – inklusive Umgehungsversuchen bei der 500-€-Regel, Mieter-Isolation, Server-Neustart und inkrementellem Import (24 Tests insgesamt).

Trotzdem würde ich der Lösung an einigen Stellen noch nicht blind vertrauen: Der Parser ist auf diesen Fall und ähnliche Formulierungen zugeschnitten. Kommt eine ganz neue Nachricht mit unbekanntem Haus, ungewöhnlichem Schadenbild oder anderer Sprache, kann er sie falsch einordnen oder fälschlich als „Kein Schaden“ markieren – dann helfen nur Prüfhinweise und die manuelle Zuordnung im Posteingang. Die Eigentümer-Freigabe wird im System dokumentiert, aber nicht wirklich versendet; der Nachweis beruht auf der manuellen Eintragung durch die Verwaltung. Und der Rollen-Umschalter ist kein Login: Er schützt vor versehentlichem Zugriff, nicht vor jemandem, der aktiv Cookies manipuliert. Für den nächsten Schritt würde ich zuerst die Import-Unsicherheit sichtbarer machen (z. B. Confirmed-vs-Vorschlag im Posteingang) und erst danach an echte Authentifizierung oder einen Anbindungsweg denken.
