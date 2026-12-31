import { NextResponse } from "next/server";
import { RegelFehler } from "./service";
import { istVerwaltung } from "./access";

/** Relativer Redirect: Host und Port bleiben immer erhalten (auch hinter Proxy oder auf :3000). */
export function umleitung(ziel: string, status = 303): NextResponse {
  const pfad = ziel.startsWith("/") && !ziel.startsWith("//") ? ziel : "/";
  return new NextResponse(null, { status, headers: { Location: pfad } });
}

export function mitParameter(ziel: string, name: "ok" | "fehler", wert: string): string {
  const [pfad, query] = ziel.split("?");
  const params = new URLSearchParams(query);
  params.set(name, wert);
  return `${pfad}?${params.toString()}`;
}

export function sucheZurueck(form: FormData, fallback = "/"): string {
  const raw = form.get("zurueck");
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

export async function antwortOderFehler<T>(
  fn: () => Promise<T> | T,
  zurueck: string,
  okMeldung?: string,
): Promise<NextResponse> {
  try {
    const ergebnis = await fn();
    let ziel = typeof ergebnis === "string" && ergebnis.startsWith("/") ? ergebnis : zurueck;
    const meldung = typeof ergebnis === "string" && !ergebnis.startsWith("/") ? ergebnis : okMeldung;
    if (meldung) ziel = mitParameter(ziel, "ok", meldung);
    return umleitung(ziel);
  } catch (e) {
    if (e instanceof RegelFehler) {
      return umleitung(mitParameter(zurueck, "fehler", e.message));
    }
    throw e;
  }
}

export function verwaltungPflicht(rolle: string): void {
  if (!istVerwaltung(rolle)) throw new RegelFehler("Diese Aktion ist nur für die Verwaltung erlaubt.", 403);
}

export function feld(form: FormData, name: string): string | undefined {
  const v = form.get(name);
  return typeof v === "string" ? v : undefined;
}

export function zahlOderNull(form: FormData, name: string): number | null {
  const roh = (form.get(name) ?? "").toString().trim();
  if (!roh) return null;
  const n = Number(roh.replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

export function flag(form: FormData, name: string): boolean {
  return form.get(name) === "on" || form.get(name) === "true" || form.get(name) === "1";
}
