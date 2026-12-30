import { NextResponse } from "next/server";
import { DEMO_MIETER } from "@/lib/access";
import { feld, sucheZurueck } from "@/lib/http";

export async function POST(request: Request) {
  const form = await request.formData();
  const rolle = feld(form, "rolle") === "verwaltung" ? "verwaltung" : "mieter";
  const mieter = DEMO_MIETER.find((m) => m.name === feld(form, "mieter"))?.name ?? DEMO_MIETER[0].name;
  const zurueck = sucheZurueck(form, rolle === "verwaltung" ? "/" : "/meldungen");

  const response = NextResponse.redirect(new URL(zurueck, "http://localhost"), { status: 303 });
  response.cookies.set("rolle", rolle, { path: "/", sameSite: "lax", httpOnly: true });
  response.cookies.set("mieter", mieter, { path: "/", sameSite: "lax", httpOnly: true });
  return response;
}
