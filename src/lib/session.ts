import { cookies } from "next/headers";
import { DEMO_MIETER, istVerwaltung, type MieterIdentitaet, type Rolle } from "./access";

export const AUTOR_VERWALTUNG = "Sabine Berger";

export interface Sitzung {
  rolle: Rolle;
  mieter: MieterIdentitaet;
  autor: string;
}

export async function liesSitzung(): Promise<Sitzung> {
  const jar = await cookies();
  const rolle: Rolle = istVerwaltung(jar.get("rolle")?.value) ? "verwaltung" : "mieter";
  const mieterName = jar.get("mieter")?.value ?? DEMO_MIETER[0].name;
  const mieter = DEMO_MIETER.find((m) => m.name === mieterName) ?? DEMO_MIETER[0];
  return {
    rolle,
    mieter,
    autor: rolle === "verwaltung" ? AUTOR_VERWALTUNG : mieter.name,
  };
}
