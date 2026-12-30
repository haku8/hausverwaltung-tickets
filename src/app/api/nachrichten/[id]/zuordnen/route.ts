import { liesSitzung } from "@/lib/session";
import { ordneNachrichtZu, RegelFehler } from "@/lib/service";
import { antwortOderFehler, feld, sucheZurueck } from "@/lib/http";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const nachrichtId = Number(id);
  const sitzung = await liesSitzung();
  const form = await request.formData();
  const zurueck = sucheZurueck(form, "/posteingang");
  return antwortOderFehler(async () => {
    if (sitzung.rolle !== "verwaltung") throw new RegelFehler("Nur die Verwaltung darf zuordnen.", 403);
    const meldungId = Number(feld(form, "meldungId"));
    if (!Number.isInteger(meldungId) || meldungId <= 0) throw new RegelFehler("Bitte eine Ziel-Meldung wählen.");
    await ordneNachrichtZu({ nachrichtId, meldungId, rolle: sitzung.rolle, autor: sitzung.autor });
    return "Nachricht zugeordnet";
  }, zurueck);
}
