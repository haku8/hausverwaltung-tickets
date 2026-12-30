export type Rolle = "verwaltung" | "mieter";

export interface MieterIdentitaet {
  name: string;
  haus?: string;
}

export const ROLLEN: Rolle[] = ["verwaltung", "mieter"];

/** Demo-Mieter; der Umschalter waehlt einen davon. Kein echtes Login. */
export const DEMO_MIETER: MieterIdentitaet[] = [
  { name: "Lena Krüger" },
  { name: "T. Novak" },
  { name: "R. Behrens" },
  { name: "Helga Petersen" },
  { name: "Paul Winter" },
  { name: "Daniel Osei" },
  { name: "Aydin" },
  { name: "Aidin" },
];

export function istVerwaltung(rolle: string | undefined | null): boolean {
  return rolle === "verwaltung";
}

/** Mieter duerfen ausschliesslich eigene Meldungen sehen. */
export function istEigeneMeldung(mieterDerMeldung: string | null | undefined, identitaet: MieterIdentitaet): boolean {
  if (!mieterDerMeldung) return false;
  return mieterDerMeldung.trim().toLowerCase() === identitaet.name.trim().toLowerCase();
}

export interface MeldungVertraulich {
  mieter: string | null;
  haus: string;
}

export function darfMeldungSehen(
  rolle: string | undefined | null,
  meldung: MeldungVertraulich,
  identitaet: MieterIdentitaet,
): boolean {
  if (istVerwaltung(rolle)) return true;
  return istEigeneMeldung(meldung.mieter, identitaet);
}

/**
 * Server-Sichtbarkeitsfilter: entfernt Kosten, Freigaben, interne Notizen und
 * Statusprotokoll-Autoren, bevor Daten an einen Mieter ausgeliefert werden.
 */
export function sichtbareKommentare<T extends { intern: boolean }>(
  rolle: string | undefined | null,
  kommentare: T[],
): T[] {
  if (istVerwaltung(rolle)) return kommentare;
  return kommentare.filter((k) => !k.intern);
}

export function sichtbareMeldung<T extends { mieter: string | null }>(
  rolle: string | undefined | null,
  meldung: T,
): Omit<T, "kosten" | "kostenQuelle" | "auftraggeber" | "freigabeBetrag" | "notfallUebersteuerung" | "notfallBegruendung" | "antwortEntwurf"> | T {
  if (istVerwaltung(rolle)) return meldung;
  const { kosten: _k, kostenQuelle: _kq, auftraggeber: _a, freigabeBetrag: _f, notfallUebersteuerung: _n, notfallBegruendung: _nb, antwortEntwurf: _ae, ...rest } =
    meldung as T & Record<string, unknown>;
  return rest as Omit<T, "kosten" | "kostenQuelle" | "auftraggeber" | "freigabeBetrag" | "notfallUebersteuerung" | "notfallBegruendung" | "antwortEntwurf">;
}
