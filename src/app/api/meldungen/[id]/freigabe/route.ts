import { prisma } from "@/lib/db";
import { liesSitzung } from "@/lib/session";
import { frageFreigabeAn, trageFreigabeErgebnisEin, RegelFehler } from "@/lib/service";
import { antwortOderFehler, feld, sucheZurueck, zahlOderNull } from "@/lib/http";
import { meldungFuerSitzung } from "@/lib/zugriff";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const meldungId = Number(id);
  const sitzung = await liesSitzung();
  const form = await request.formData();
  const zurueck = sucheZurueck(form, `/meldungen/${id}`);
  return antwortOderFehler(async () => {
    try {
      await meldungFuerSitzung(meldungId, sitzung);
    } catch {
      throw new RegelFehler("Meldung nicht gefunden oder nicht sichtbar.", 404);
    }
    const aktion = feld(form, "aktion");
    if (aktion === "ergebnis") {
      const freigabeId = Number(feld(form, "freigabeId"));
      if (!Number.isInteger(freigabeId)) throw new RegelFehler("Freigabe ungültig.");
      const f = await prisma.freigabe.findUnique({ where: { id: freigabeId } });
      if (!f || f.meldungId !== meldungId) throw new RegelFehler("Freigabe gehört nicht zu dieser Meldung.", 404);
      await trageFreigabeErgebnisEin({
        freigabeId,
        ergebnis: feld(form, "ergebnis") ?? "",
        nachweis: feld(form, "nachweis"),
        rolle: sitzung.rolle,
      });
    } else {
      await frageFreigabeAn({
        meldungId,
        betrag: zahlOderNull(form, "betrag"),
        nachweis: feld(form, "nachweis"),
        rolle: sitzung.rolle,
      });
    }
    return "Freigabe aktualisiert";
  }, zurueck);
}
