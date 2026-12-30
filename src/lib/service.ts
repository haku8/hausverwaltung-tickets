import { prisma } from "./db";
import {
  freigabeBlockiert,
  statusWechselErlaubt,
  type FreigabeErgebnis,
} from "./domain";
import { istVerwaltung } from "./access";

export class RegelFehler extends Error {
  constructor(message: string, public httpStatus = 400) {
    super(message);
    this.name = "RegelFehler";
  }
}

function textPflicht(value: unknown, feld: string): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) throw new RegelFehler(`${feld} darf nicht leer sein.`);
  return s;
}

export async function aendereStatus(input: {
  meldungId: number;
  ziel: string;
  begruendung?: string;
  notfall?: boolean;
  autor: string;
  rolle: string;
}) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf den Status ändern.", 403);
  const m = await prisma.meldung.findUnique({
    where: { id: input.meldungId },
    include: { freigaben: true },
  });
  if (!m) throw new RegelFehler("Meldung nicht gefunden.", 404);

  const begruendung = (input.begruendung ?? "").trim();
  const entscheidung = statusWechselErlaubt(
    { ...m, freigaben: m.freigaben.map((f) => ({ betrag: f.betrag, ergebnis: f.ergebnis })) },
    input.ziel,
    { begruendung, notfall: input.notfall },
  );
  if (!entscheidung.ok) throw new RegelFehler(entscheidung.reason);

  const wiederOeffnen = m.status === "Erledigt" && input.ziel === "Neu";
  const notfall = Boolean(input.notfall && input.ziel === "InArbeit" && freigabeBlockiert(m).blockiert);

  const aktualisiert = await prisma.$transaction(async (tx) => {
    const row = await tx.meldung.update({
      where: { id: m.id },
      data: {
        status: input.ziel,
        aktualisiertAm: new Date(),
        geschlossenAm: input.ziel === "Erledigt" ? new Date() : null,
        oeffnungsgrund: wiederOeffnen ? begruendung : null,
        notfallUebersteuerung: notfall ? true : wiederOeffnen ? false : m.notfallUebersteuerung,
        notfallBegruendung: notfall ? begruendung : wiederOeffnen ? null : m.notfallBegruendung,
      },
    });
    await tx.statusWechsel.create({
      data: {
        meldungId: m.id,
        von: m.status,
        nach: input.ziel,
        autor: input.autor,
        rolle: input.rolle,
        grund: begruendung || (notfall ? "Notfall-Übersteuerung" : null),
      },
    });
    if (notfall) {
      await tx.kommentar.create({
        data: {
          meldungId: m.id,
          autor: input.autor,
          rolle: "verwaltung",
          intern: true,
          text: `NOTFALL-ÜBERSTEUERUNG der 500-€-Freigabe: ${begruendung}`,
        },
      });
    }
    return row;
  });
  return aktualisiert;
}

export async function trageKostenEin(input: {
  meldungId: number;
  kosten: number | null;
  kostenQuelle?: string;
  auftraggeber?: string;
  rolle: string;
}) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf Kosten eintragen.", 403);
  if (input.kosten !== null && (!Number.isFinite(input.kosten) || input.kosten < 0)) {
    throw new RegelFehler("Kosten müssen eine gültige Zahl ≥ 0 sein.");
  }
  const m = await prisma.meldung.findUnique({ where: { id: input.meldungId }, include: { freigaben: true } });
  if (!m) throw new RegelFehler("Meldung nicht gefunden.", 404);

  const genehmigt = Math.max(
    ...m.freigaben.filter((f) => f.ergebnis === "Genehmigt").map((f) => f.betrag),
    m.freigabeBetrag ?? 0,
  );
  const aktualisiert = await prisma.$transaction(async (tx) => {
    const row = await tx.meldung.update({
      where: { id: m.id },
      data: {
        kosten: input.kosten,
        kostenQuelle: input.kostenQuelle?.trim() || null,
        auftraggeber: input.auftraggeber?.trim() || null,
        aktualisiertAm: new Date(),
      },
    });
    // Betrag > 500 € und nicht durch eine bestehende Freigabe gedeckt:
    // Anfrage sichtbar machen (auch wenn der Preis nach einer Freigabe steigt).
    if (input.kosten !== null && freigabeBlockiert({ ...row, freigaben: m.freigaben }).blockiert) {
      const hatAusstehend = m.freigaben.some((f) => f.ergebnis === "Ausstehend" && f.betrag >= (input.kosten as number));
      if (!hatAusstehend) {
        const nachweis = genehmigt > 0
          ? `Kosten nach Freigabe auf ${input.kosten} € gestiegen – erneute Freigabe nötig`
          : "Freigabe vor Auftragsbeginn angefragt";
        await tx.freigabe.create({
          data: {
            meldungId: m.id,
            betrag: input.kosten,
            eigentuemer: await eigentuemerFuer(row.haus),
            ergebnis: "Ausstehend",
            nachweis,
          },
        });
        await tx.kommentar.create({
          data: {
            meldungId: m.id,
            autor: "System (Regel)",
            rolle: "system",
            intern: true,
            text: `${nachweis}. „In Arbeit“ ist bis zur Genehmigung gesperrt.`,
          },
        });
      }
    }
    return row;
  });
  return aktualisiert;
}

async function eigentuemerFuer(haus: string): Promise<string> {
  const e = await prisma.eigentuemer.findUnique({ where: { haus } });
  return e?.name ?? "Unbekannt";
}

export async function frageFreigabeAn(input: {
  meldungId: number;
  betrag?: number | null;
  nachweis?: string;
  rolle: string;
}) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf Freigaben anfragen.", 403);
  const m = await prisma.meldung.findUnique({ where: { id: input.meldungId }, include: { freigaben: true } });
  if (!m) throw new RegelFehler("Meldung nicht gefunden.", 404);
  const betrag = input.betrag ?? m.kosten;
  if (betrag === null || !Number.isFinite(betrag) || betrag <= 0) {
    throw new RegelFehler("Bitte einen Betrag für die Freigabe angeben.");
  }
  return prisma.freigabe.create({
    data: {
      meldungId: m.id,
      betrag,
      eigentuemer: await eigentuemerFuer(m.haus),
      ergebnis: "Ausstehend",
      nachweis: input.nachweis?.trim() || null,
    },
  });
}

export async function trageFreigabeErgebnisEin(input: {
  freigabeId: number;
  ergebnis: string;
  nachweis?: string;
  rolle: string;
}) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf Freigaben eintragen.", 403);
  const ergebnisse: FreigabeErgebnis[] = ["Genehmigt", "Abgelehnt", "NichtErreichbar"];
  if (!ergebnisse.includes(input.ergebnis as FreigabeErgebnis)) {
    throw new RegelFehler("Unbekanntes Freigabe-Ergebnis.");
  }
  const f = await prisma.freigabe.findUnique({ where: { id: input.freigabeId }, include: { meldung: true } });
  if (!f) throw new RegelFehler("Freigabe nicht gefunden.", 404);

  return prisma.$transaction(async (tx) => {
    const row = await tx.freigabe.update({
      where: { id: f.id },
      data: { ergebnis: input.ergebnis, entschiedenAm: new Date(), nachweis: input.nachweis?.trim() || f.nachweis },
    });
    if (input.ergebnis === "Genehmigt") {
      await tx.meldung.update({
        where: { id: f.meldungId },
        data: { freigabeBetrag: Math.max(f.meldung.freigabeBetrag ?? 0, f.betrag) },
      });
    }
    await tx.kommentar.create({
      data: {
        meldungId: f.meldungId,
        autor: "Verwaltung",
        rolle: "verwaltung",
        intern: true,
        text: `Freigabe ${f.betrag} € (${f.eigentuemer}): ${input.ergebnis}${input.nachweis ? ` – ${input.nachweis}` : ""}`,
      },
    });
    return row;
  });
}

export async function schreibeKommentar(input: {
  meldungId: number;
  autor: string;
  rolle: string;
  text: unknown;
  intern?: boolean;
}) {
  const text = textPflicht(input.text, "Kommentar");
  const intern = Boolean(input.intern) && istVerwaltung(input.rolle);
  return prisma.kommentar.create({
    data: { meldungId: input.meldungId, autor: input.autor, rolle: input.rolle, intern, text },
  });
}

export async function erstelleMeldung(input: {
  titel: unknown;
  beschreibung: unknown;
  haus: string;
  mieter: string;
  wohnung?: string;
  kategorie?: string;
  dringlichkeit?: string;
  autor: string;
  rolle: string;
}) {
  const titel = textPflicht(input.titel, "Titel");
  const beschreibung = textPflicht(input.beschreibung, "Beschreibung");
  const haus = textPflicht(input.haus, "Haus");
  const mieter = textPflicht(input.mieter, "Mieter");
  if (!istVerwaltung(input.rolle) && mieter.toLowerCase() !== input.autor.toLowerCase()) {
    throw new RegelFehler("Mieter können nur eigene Meldungen erstellen.", 403);
  }
  const dringlichkeit = ["Kritisch", "Hoch", "Normal", "Gering"].includes(input.dringlichkeit ?? "")
    ? input.dringlichkeit! : "Normal";
  return prisma.$transaction(async (tx) => {
    const m = await tx.meldung.create({
      data: {
        titel,
        beschreibung,
        haus,
        mieter,
        wohnung: input.wohnung?.trim() || null,
        kategorie: input.kategorie?.trim() || "Sonstiges",
        dringlichkeit,
        status: "Neu",
        erstellungsdatum: new Date(),
      },
    });
    await tx.statusWechsel.create({
      data: { meldungId: m.id, von: null, nach: "Neu", autor: input.autor, rolle: input.rolle, grund: "Neu erstellt" },
    });
    return m;
  });
}

/** Manuelle Zuordnung einer Nachricht (auch von „Kein Schaden“) zu einer Meldung. */
export async function ordneNachrichtZu(input: {
  nachrichtId: number;
  meldungId: number;
  rolle: string;
  autor: string;
}) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf Nachrichten zuordnen.", 403);
  const [n, m] = await Promise.all([
    prisma.nachricht.findUnique({ where: { id: input.nachrichtId } }),
    prisma.meldung.findUnique({ where: { id: input.meldungId } }),
  ]);
  if (!n || !m) throw new RegelFehler("Nachricht oder Meldung nicht gefunden.", 404);

  return prisma.$transaction(async (tx) => {
    await tx.nachrichtZuordnung.upsert({
      where: { nachrichtId_meldungId: { nachrichtId: n.id, meldungId: m.id } },
      update: { grund: "Manuell zugeordnet" },
      create: { nachrichtId: n.id, meldungId: m.id, grund: "Manuell zugeordnet" },
    });
    await tx.nachricht.update({
      where: { id: n.id },
      data: { verarbeitung: "Manuell zugeordnet", zusammenfassung: `→ #${m.id} ${m.titel}` },
    });
    await tx.kommentar.create({
      data: {
        meldungId: m.id,
        autor: input.autor,
        rolle: "verwaltung",
        intern: true,
        text: `Nachricht #${n.id} (${n.kanal}, ${n.von}) manuell zugeordnet:\n${n.originaltext}`,
      },
    });
    return m;
  });
}

/** Bonus: Antwortentwurf, der nie automatisch rausgeht, sondern geprueft werden muss. */
export async function schlageAntwortVor(input: { meldungId: number; rolle: string }) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf Entwürfe erstellen.", 403);
  const m = await prisma.meldung.findUnique({ where: { id: input.meldungId } });
  if (!m) throw new RegelFehler("Meldung nicht gefunden.", 404);
  const statusText: Record<string, string> = {
    Neu: "wir haben Ihre Meldung erhalten und prüfen sie heute Vormittag.",
    Geprueft: "wir haben Ihre Meldung geprüft und die nächsten Schritte eingeleitet.",
    InArbeit: "die Arbeiten sind beauftragt; wir melden uns, sobald wir einen Termin haben.",
    Erledigt: "die Meldung ist abgeschlossen. Bei weiteren Fragen melden Sie sich gern.",
  };
  const entwurf = `Guten Tag ${m.mieter ?? "Mieterin/Mieter"},\n\nzu Ihrer Meldung „${m.titel}“: ${statusText[m.status] ?? "wir kümmern uns darum."}\n\nMit freundlichen Grüßen\nHausverwaltung`;
  await prisma.meldung.update({ where: { id: m.id }, data: { antwortEntwurf: entwurf, antwortFreigegebenAm: null } });
  return entwurf;
}

export async function gebeAntwortFrei(input: {
  meldungId: number;
  text: unknown;
  autor: string;
  rolle: string;
}) {
  if (!istVerwaltung(input.rolle)) throw new RegelFehler("Nur die Verwaltung darf Antworten freigeben.", 403);
  const text = textPflicht(input.text, "Antwort");
  const m = await prisma.meldung.findUnique({ where: { id: input.meldungId } });
  if (!m) throw new RegelFehler("Meldung nicht gefunden.", 404);
  return prisma.$transaction(async (tx) => {
    const kommentar = await tx.kommentar.create({
      data: {
        meldungId: m.id,
        autor: `${input.autor} (geprüfte Antwort)`,
        rolle: "verwaltung",
        intern: false,
        text,
      },
    });
    await tx.meldung.update({
      where: { id: m.id },
      data: { antwortEntwurf: null, antwortFreigegebenAm: new Date() },
    });
    return kommentar;
  });
}
