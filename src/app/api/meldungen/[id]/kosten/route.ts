import { liesSitzung } from "@/lib/session";
import { trageKostenEin, RegelFehler } from "@/lib/service";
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
    await trageKostenEin({
      meldungId,
      kosten: zahlOderNull(form, "kosten"),
      kostenQuelle: feld(form, "kostenQuelle"),
      auftraggeber: feld(form, "auftraggeber"),
      rolle: sitzung.rolle,
    });
    return "Kosten aktualisiert";
  }, zurueck);
}
