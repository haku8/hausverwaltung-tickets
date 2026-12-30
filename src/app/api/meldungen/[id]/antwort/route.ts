import { liesSitzung } from "@/lib/session";
import { gebeAntwortFrei, schlageAntwortVor, RegelFehler } from "@/lib/service";
import { antwortOderFehler, feld, sucheZurueck } from "@/lib/http";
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
    if (feld(form, "aktion") === "freigeben") {
      await gebeAntwortFrei({ meldungId, text: feld(form, "text"), autor: sitzung.autor, rolle: sitzung.rolle });
      return "Antwort geprüft und gespeichert";
    }
    await schlageAntwortVor({ meldungId, rolle: sitzung.rolle });
    return "Antwortentwurf erstellt – bitte prüfen";
  }, zurueck);
}
