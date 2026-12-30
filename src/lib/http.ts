import { NextResponse } from "next/server";
import { RegelFehler } from "./service";
import { istVerwaltung } from "./access";

export function sucheZurueck(form: FormData, fallback = "/"): string {
  const raw = form.get("zurueck");
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

export async function antwortOderFehler<T>(fn: () => Promise<T> | T, zurueck: string, okMeldung?: string): Promise<NextResponse> {
  try {
    const ergebnis = await fn();
    const ziel = typeof ergebnis === "string" && ergebnis.startsWith("/") ? ergebnis : zurueck;
    const url = new URL(ziel, "http://localhost");
    const meldung = typeof ergebnis === "string" && !ergebnis.startsWith("/") ? ergebnis : okMeldung;
    if (meldung) url.searchParams.set("ok", meldung);
    return NextResponse.redirect(url, { status: 303 });
  } catch (e) {
    if (e instanceof RegelFehler) {
      const url = new URL(zurueck, "http://localhost");
      url.searchParams.set("fehler", e.message);
      return NextResponse.redirect(url, { status: 303 });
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
