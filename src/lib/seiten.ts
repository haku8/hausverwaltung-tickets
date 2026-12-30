import { redirect } from "next/navigation";
import { liesSitzung } from "./session";
import { meldungFuerSitzung } from "./zugriff";

export async function verwaltungOderWeiter() {
  const sitzung = await liesSitzung();
  if (sitzung.rolle !== "verwaltung") redirect("/meldungen");
  return sitzung;
}

export async function meldungOder404(id: number) {
  const sitzung = await liesSitzung();
  try {
    const meldung = await meldungFuerSitzung(id, sitzung);
    return { sitzung, meldung };
  } catch {
    redirect("/meldungen?fehler=" + encodeURIComponent("Meldung nicht gefunden oder nicht sichtbar."));
  }
}
