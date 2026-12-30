import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { liesSitzung } from "@/lib/session";
import { importiereNachrichten } from "@/lib/import";
import { antwortOderFehler, feld, sucheZurueck, verwaltungPflicht } from "@/lib/http";
import { RegelFehler } from "@/lib/service";

/** Entweder JSON-Array im Body (API) oder Formular mit Text / Dateipfad (UI). */
export async function POST(request: Request) {
  const { rolle } = await liesSitzung();
  try {
    verwaltungPflicht(rolle);
  } catch (e) {
    if (request.headers.get("accept")?.includes("application/json")) {
      return NextResponse.json({ error: (e as Error).message }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/?fehler=" + encodeURIComponent((e as Error).message), "http://localhost"), { status: 303 });
  }

  if (request.headers.get("content-type")?.includes("application/json")) {
    try {
      const body = await request.json();
      const roh = Array.isArray(body) ? body : body?.nachrichten;
      const ergebnis = await importiereNachrichten(roh);
      return NextResponse.json(ergebnis);
    } catch (e) {
      const nachricht = e instanceof SyntaxError ? "Ungültiges JSON." : (e as Error).message;
      return NextResponse.json({ error: nachricht }, { status: 400 });
    }
  }

  const form = await request.formData();
  const zurueck = sucheZurueck(form, "/posteingang");
  return antwortOderFehler(async () => {
    let gelesen: unknown;
    try {
      const text = (feld(form, "nachrichten") ?? "").trim();
      if (text) {
        gelesen = JSON.parse(text);
      } else {
        const angabe = (feld(form, "datei") ?? "nachrichten.json").trim();
        const datei = path.resolve(process.cwd(), angabe);
        if (!datei.startsWith(process.cwd())) throw new RegelFehler("Datei außerhalb des Projektverzeichnisses nicht erlaubt.");
        gelesen = JSON.parse(fs.readFileSync(datei, "utf8"));
      }
    } catch (e) {
      if (e instanceof RegelFehler) throw e;
      throw new RegelFehler("Datei oder JSON-Text konnte nicht gelesen werden: ungültiges JSON.");
    }
    const ergebnis = await importiereNachrichten(gelesen);
    return `Import: ${ergebnis.neu} neu, ${ergebnis.uebersprungen} bereits vorhanden, ${ergebnis.meldungenNeu} Meldungen erstellt`;
  }, zurueck, "Import abgeschlossen");
}
