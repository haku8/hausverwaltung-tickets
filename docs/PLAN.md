# Plan vor Code

Stand: 14.12.2026, 07:30 Uhr (Montag), vor der Implementierung.

## Ziel

Eine kleine, echte Mehrseiten-Anwendung, mit der Frau Berger um 08:00 Uhr weiss, was zuerst zu tun ist, und bei der keine Nachricht verloren geht. Herr Yilmaz braucht nachvollziehbare Regeln statt stiller Automatismen.

## Arbeitspakete

| # | Paket | Inhalt | Ergebnis |
|---|---|---|---|
| 1 | Fall verstehen | 14 Nachrichten lesen, Eigentuemer-/Betriebstabelle aus der Aufgabenstellung uebernehmen, Risiken markieren | `docs/SPEC.md` |
| 2 | Datenmodell & Regeln | Prisma/SQLite-Schema; reine Funktionen fuer Statusuebergaenge, Freigabe-, Notfall- und Prioritaetsregeln; Rollen-Sichtbarkeit | `prisma/schema.prisma`, `src/lib/domain.ts`, `src/lib/access.ts` |
| 3 | Posteingang-Import | Deterministische Klassifizierung, Gruppierung, Splitting, Kein-Schaden-Erkennung; idempotent nach Nachricht-ID; Nachrichten bleiben unveraendert | `src/lib/ingest.ts`, `scripts/import.ts` |
| 4 | Server-Endpunkte | Alle Schreibaktionen als Route Handler mit Rollenpruefung und Regeldurchsetzung auf dem Server | `src/app/api/**` |
| 5 | Seiten | Dashboard, Posteingang, Meldungen + Detail, Freigaben, Neue Meldung (Mieter), Rollen-Umschalter | `src/app/**` |
| 6 | Tests | Regeln (Workflow/Freigabe/Notfall/Sichtbarkeit), Import (Gruppierung/Splitting/Idempotenz), HTTP-Integration (Umgehungsversuche, Rollen, Neustart) | `tests/**` |
| 7 | Dokumentation & Abgabe | README, Entscheidungen, Rueckblick, Git-Historie | `README.md`, `docs/ENTSCHEIDUNGEN.md`, `UEBER_MICH.md` |

## Bewusste Grenzen

- Kein Sprachmodell im Betrieb: Der Import ist regelbasiert und deterministisch, damit er ohne API-Key funktioniert und jedes Ergebnis begruendbar ist. Unsicherheit wird als Pruefhinweis markiert statt geraten.
- Kein Versand von E-Mails/WhatsApp, keine echte Authentifizierung (Rollen-Umschalter mit Server-Pruefung), kein Datei-Upload, kein Deployment.
- Bonus nur eine Sache: Antwortentwurf, den ein Mensch explizit freigeben muss (Herr Yilmaz' Sorge vor falschem Rausschicken).

## Reihenfolge bei Zeitmangel

Bonus -> Gestaltung -> Filter. Die fuenf Durchspiel-Ablaeufe bleiben vollstaendig.
