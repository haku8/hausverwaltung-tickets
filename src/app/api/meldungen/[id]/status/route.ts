import { liesSitzung } from "@/lib/session";
import { aendereStatus, RegelFehler } from "@/lib/service";
import { antwortOderFehler, feld, flag, sucheZurueck } from "@/lib/http";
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
    await aendereStatus({
      meldungId,
      ziel: feld(form, "ziel") ?? "",
      begruendung: feld(form, "begruendung"),
      notfall: flag(form, "notfall"),
      autor: sitzung.autor,
      rolle: sitzung.rolle,
    });
    return "Status geändert";
  }, zurueck);
}
