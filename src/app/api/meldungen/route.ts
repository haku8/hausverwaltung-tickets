import { NextResponse } from "next/server";
import { liesSitzung } from "@/lib/session";
import { erstelleMeldung } from "@/lib/service";
import { antwortOderFehler, feld, sucheZurueck } from "@/lib/http";

export async function POST(request: Request) {
  const { autor, rolle, mieter } = await liesSitzung();
  const form = await request.formData();
  const zurueck = sucheZurueck(form, "/mieter/neu");
  const erstellte = await antwortOderFehler(async () => {
    const m = await erstelleMeldung({
      titel: feld(form, "titel"),
      beschreibung: feld(form, "beschreibung"),
      haus: feld(form, "haus") ?? "",
      mieter: rolle === "verwaltung" ? (feld(form, "mieter") ?? "") : mieter.name,
      wohnung: feld(form, "wohnung"),
      kategorie: feld(form, "kategorie"),
      dringlichkeit: feld(form, "dringlichkeit"),
      autor,
      rolle,
    });
    return `/meldungen/${m.id}`;
  }, zurueck, "Meldung erstellt");
  // Bei Erfolg direkt zur neuen Detailseite (antwortOderFehler liefert else Redirect auf zurueck)
  return erstellte;
}
