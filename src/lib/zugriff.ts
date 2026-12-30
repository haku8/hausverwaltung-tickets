import { prisma } from "./db";
import { darfMeldungSehen } from "./access";
import type { Sitzung } from "./session";
import { RegelFehler } from "./service";

/** Server-seitige Sichtbarkeitspruefung vor jeder Aktion auf einer Meldung. */
export async function meldungFuerSitzung(id: number, sitzung: Sitzung) {
  const meldung = await prisma.meldung.findUnique({ where: { id } });
  if (!meldung || !darfMeldungSehen(sitzung.rolle, meldung, sitzung.mieter)) {
    throw new RegelFehler("Meldung nicht gefunden oder nicht sichtbar.", 404);
  }
  return meldung;
}
