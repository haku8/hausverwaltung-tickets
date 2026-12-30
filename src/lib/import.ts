import { prisma } from "./db";
import { analysierePosteingang, aehnlich, type RohrNachricht } from "./ingest";
import { EIGENTUEMER } from "./stammdaten";
import { RegelFehler } from "./service";

/** Prueft die Minimalstruktur, bevor irgendetwas in die Datenbank geschrieben wird. */
export function validiereRohNachrichten(roh: unknown): RohrNachricht[] {
  if (!Array.isArray(roh)) throw new RegelFehler("Erwartet ein JSON-Array von Nachrichten.");
  return roh.map((eintrag, i) => {
    const m = eintrag as Record<string, unknown> | null;
    const nr = i + 1;
    if (!m || typeof m !== "object") throw new RegelFehler(`Nachricht ${nr} ist kein Objekt.`);
    if (!Number.isInteger(m.id) || (m.id as number) <= 0) throw new RegelFehler(`Nachricht ${nr}: id muss eine positive ganze Zahl sein.`);
    for (const f of ["kanal", "eingang", "von", "text"]) {
      if (typeof m[f] !== "string" || !(m[f] as string).trim()) {
        throw new RegelFehler(`Nachricht ${nr}: "${f}" muss ein nichtleerer Text sein.`);
      }
    }
    if (Number.isNaN(Date.parse(m.eingang as string))) {
      throw new RegelFehler(`Nachricht ${nr}: "eingang" ist kein gueltiges Datum.`);
    }
    if (m.betreff !== null && m.betreff !== undefined && typeof m.betreff !== "string") {
      throw new RegelFehler(`Nachricht ${nr}: "betreff" muss Text oder null sein.`);
    }
    return {
      id: m.id as number,
      kanal: m.kanal as string,
      eingang: m.eingang as string,
      von: m.von as string,
      betreff: (m.betreff as string | null | undefined) ?? null,
      text: m.text as string,
    };
  });
}

export interface ImportErgebnis {
  gelesen: number;
  neu: number;
  uebersprungen: number;
  meldungenNeu: number;
  zugeordnet: number;
  keinSchaden: number;
  hinweise: string[];
}

/**
 * Idempotenter Import: Nur IDs, die noch nicht in der Datenbank liegen, werden
 * verarbeitet. Bisherige Meldungen, Status, Kommentare, Kosten und Freigaben
 * werden nie angefasst. Passt eine neue Nachricht zu einer bestehenden Meldung,
 * wird sie dieser zugeordnet statt eine Dublette zu erzeugen.
 */
export async function importiereNachrichten(rohUnbekannt: unknown): Promise<ImportErgebnis> {
  const roh = validiereRohNachrichten(rohUnbekannt);
  const ids = roh.map((m) => m.id);
  const vorhanden = await prisma.nachricht.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  const vorhandeneIds = new Set(vorhanden.map((n) => n.id));
  const neu = roh.filter((m) => !vorhandeneIds.has(m.id));

  const ergebnis: ImportErgebnis = {
    gelesen: roh.length,
    neu: neu.length,
    uebersprungen: roh.length - neu.length,
    meldungenNeu: 0,
    zugeordnet: 0,
    keinSchaden: 0,
    hinweise: [],
  };
  if (!neu.length) return ergebnis;

  for (const e of EIGENTUEMER) {
    await prisma.eigentuemer.upsert({ where: { haus: e.haus }, update: e, create: e });
  }

  const plan = analysierePosteingang(neu);
  const bestehende = await prisma.meldung.findMany({
    where: { status: { not: "Erledigt" } },
    select: { id: true, haus: true, kategorie: true, mieter: true, wohnung: true, titel: true },
  });

  await prisma.$transaction(async (tx) => {
    // 1. Originaltexte zuerst anlegen – nichts geht verloren, auch bei Spaeterzuordnung.
    for (const n of plan.nachrichten) {
      await tx.nachricht.create({
        data: {
          id: n.id,
          kanal: n.kanal,
          eingang: n.eingang,
          von: n.von,
          betreff: n.betreff,
          originaltext: n.originaltext,
          verarbeitung: "Kein Schaden", // wird unten konkretisiert
          zusammenfassung: n.zusammenfassung,
          pruefHinweis: n.pruefHinweis,
          vorschlagKategorie: n.vorschlagKategorie,
          vorschlagDringlichkeit: n.vorschlagDringlichkeit,
        },
      });
    }

    const zugeordneteNachrichtIds = new Set<number>();
    const alleMeldungen = [...bestehende];

    // 2. Geplante Meldungen anlegen oder an bestehende Meldung anhaengen.
    for (const m of plan.meldungen) {
      const match = findeBestehendeMeldung(bestehende, m);
      if (match) {
        for (const nid of m.nachrichtIds) {
          await tx.nachrichtZuordnung.create({
            data: { nachrichtId: nid, meldungId: match.id, grund: m.zuordnungsGrund[nid] ?? "Gleiches Haus, Sachgebiet und Betroffene/r" },
          });
          await tx.nachricht.update({
            where: { id: nid },
            data: {
              verarbeitung: "Zugeordnet",
              zusammenfassung: `→ bestehende Meldung #${match.id} ${match.titel}`,
            },
          });
          zugeordneteNachrichtIds.add(nid);
          ergebnis.zugeordnet++;
        }
        if (m.interneNotiz) {
          await tx.kommentar.create({
            data: {
              meldungId: match.id,
              autor: "System (Posteingang)",
              rolle: "system",
              intern: true,
              text: `Neue Nachricht(en) ${m.nachrichtIds.join(", ")} zugeordnet:\n${m.interneNotiz}`,
            },
          });
        }
        continue;
      }

      const erstellt = await tx.meldung.create({
        data: {
          titel: m.titel,
          beschreibung: m.beschreibung,
          kategorie: m.kategorie,
          dringlichkeit: m.dringlichkeit,
          status: "Neu",
          haus: m.haus,
          mieter: m.mieter,
          wohnung: m.wohnung,
          kosten: m.kosten,
          kostenQuelle: m.kostenQuelle,
          erstellungsdatum: m.erstellungsdatum,
        },
      });
      ergebnis.meldungenNeu++;
      alleMeldungen.push({ id: erstellt.id, haus: erstellt.haus, kategorie: erstellt.kategorie, mieter: erstellt.mieter, wohnung: erstellt.wohnung, titel: erstellt.titel });
      await tx.statusWechsel.create({
        data: {
          meldungId: erstellt.id,
          von: null,
          nach: "Neu",
          autor: "System (Posteingang)",
          rolle: "system",
          grund: "Automatisch aus dem Posteingang erstellt; Prüfung durch Verwaltung erforderlich.",
        },
      });
      if (m.interneNotiz) {
        await tx.kommentar.create({
          data: {
            meldungId: erstellt.id,
            autor: "System (Posteingang)",
            rolle: "system",
            intern: true,
            text: m.interneNotiz,
          },
        });
      }
      for (const nid of m.nachrichtIds) {
        await tx.nachrichtZuordnung.create({
          data: { nachrichtId: nid, meldungId: erstellt.id, grund: m.zuordnungsGrund[nid] ?? null },
        });
        await tx.nachricht.update({
          where: { id: nid },
          data: { verarbeitung: "Meldung erstellt", zusammenfassung: `→ #${erstellt.id} ${erstellt.titel} (${erstellt.dringlichkeit}, ${erstellt.kategorie})` },
        });
        zugeordneteNachrichtIds.add(nid);
      }
    }

    ergebnis.keinSchaden = plan.nachrichten.filter((n) => !zugeordneteNachrichtIds.has(n.id)).length;

    // 3. Kontext-Hinweise an die betroffenen Meldungen haengen (nie als externes Schreiben).
    for (const hinweis of plan.hinweise) {
      ergebnis.hinweise.push(hinweis);
      const ziel = alleMeldungen.find((b) =>
        (hinweis.includes("Hoffmann") && b.haus === "Lindenstr. 4" && b.kategorie === "Wasser") ||
        (hinweis.includes("Wärme Nord") && b.kategorie === "Heizung"),
      );
      if (ziel) {
        await tx.kommentar.create({
          data: { meldungId: ziel.id, autor: "System (Posteingang)", rolle: "system", intern: true, text: `Posteingang-Hinweis: ${hinweis}` },
        });
      }
    }
  });

  return ergebnis;
}

function findeBestehendeMeldung(
  bestehende: { id: number; haus: string; kategorie: string; mieter: string | null; wohnung: string | null; titel: string }[],
  m: { haus: string | null; kategorie: string; mieter: string | null; wohnung: string | null; nachrichtIds: number[] },
) {
  return bestehende.find((b) => {
    if (m.haus && b.haus !== m.haus) return false;
    if (b.kategorie !== m.kategorie) return false;
    if (m.mieter && b.mieter && aehnlich(m.mieter, b.mieter)) return true;
    if (m.wohnung && b.wohnung && m.wohnung === b.wohnung) return true;
    return false;
  });
}
