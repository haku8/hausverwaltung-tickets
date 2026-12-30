/**
 * Reine Geschaeftsregeln. Diese Datei hat keine Datenbank- oder UI-Abhaengigkeit
 * und ist der Ort, an dem die Regeln des Falls durchgesetzt werden.
 */

export const STATUS_FOLGE = ["Neu", "Geprueft", "InArbeit", "Erledigt"] as const;
export type Status = (typeof STATUS_FOLGE)[number];

export const DRINGLICHKEITEN = ["Kritisch", "Hoch", "Normal", "Gering"] as const;
export type Dringlichkeit = (typeof DRINGLICHKEITEN)[number];

export const FREIGABE_GRENZE = 500;

export type FreigabeErgebnis = "Ausstehend" | "Genehmigt" | "Abgelehnt" | "NichtErreichbar";

export interface FreigabeSicht {
  betrag: number;
  ergebnis: string;
  entschiedenAm?: Date | null;
}

export interface MeldungRegelSicht {
  status: string;
  dringlichkeit: string;
  kosten: number | null;
  freigabeBetrag?: number | null;
  notfallUebersteuerung?: boolean;
  notfallBegruendung?: string | null;
  erstellungsdatum?: Date | string;
  freigaben?: FreigabeSicht[];
}

export type RegelErgebnis = { ok: true } | { ok: false; reason: string };

/** Hoechster genehmigter Betrag. Eine Freigabe gilt nur bis zu genau diesem Betrag. */
export function genehmigterBetrag(freigaben: FreigabeSicht[] = []): number | null {
  const genehmigt = freigaben
    .filter((f) => f.ergebnis === "Genehmigt")
    .map((f) => f.betrag);
  return genehmigt.length ? Math.max(...genehmigt) : null;
}

export function freigabeNoetig(kosten: number | null | undefined): boolean {
  return typeof kosten === "number" && kosten > FREIGABE_GRENZE;
}

/**
 * Prueft, ob eine Freigabe den aktuellen Auftragswert deckt.
 * Steigt der Preis nach der Freigabe, ist die alte Freigabe nicht mehr ausreichend.
 */
export function freigabeBlockiert(m: MeldungRegelSicht): { blockiert: boolean; grund?: string; fehlt?: number } {
  if (!freigabeNoetig(m.kosten)) return { blockiert: false };
  const kosten = m.kosten as number;
  const genehmigt = Math.max(genehmigterBetrag(m.freigaben) ?? 0, m.freigabeBetrag ?? 0);
  if (genehmigt >= kosten) return { blockiert: false };
  if (genehmigt > 0) {
    return {
      blockiert: true,
      grund: `Kosten auf ${formatEuro(kosten)} gestiegen; bestehende Freigabe deckt nur ${formatEuro(genehmigt)}.`,
      fehlt: kosten,
    };
  }
  return {
    blockiert: true,
    grund: `Auftrag über ${formatEuro(kosten)} benötigt vorher die Freigabe des Eigentümers (ab ${formatEuro(FREIGABE_GRENZE)}).`,
    fehlt: kosten,
  };
}

/**
 * Notfall-Notuebersteuerung: nur bei akuter Gefahr, dokumentierter erfolgloser
 * Kontaktaufnahme und schriftlicher Begruendung. Kein allgemein gueltiger Bypass.
 */
export function notfallErlaubt(m: MeldungRegelSicht): { ok: boolean; grund?: string } {
  if (m.dringlichkeit !== "Kritisch") {
    return { ok: false, grund: "Notübersteuerung nur bei Dringlichkeit „Kritisch“ möglich." };
  }
  const nichtErreichbar = (m.freigaben ?? []).some((f) => f.ergebnis === "NichtErreichbar");
  if (!nichtErreichbar) {
    return { ok: false, grund: "Zuerst eine Freigabe anfragen und „Nicht erreichbar“ dokumentieren." };
  }
  if (!m.notfallBegruendung || m.notfallBegruendung.trim().length < 10) {
    return { ok: false, grund: "Eine Begründung der Gefahr und der Erreichbarkeit (min. 10 Zeichen) ist Pflicht." };
  }
  return { ok: true };
}

/**
 * Einzige erlaubte Statusuebergaenge:
 *   Neu -> Geprueft -> InArbeit -> Erledigt
 *   Erledigt -> Neu (nur mit Begruendung)
 * Die Freigaberegel greift beim Wechsel nach „InArbeit“.
 */
export function statusWechselErlaubt(
  m: MeldungRegelSicht,
  ziel: string,
  optionen: { begruendung?: string; notfall?: boolean } = {},
): RegelErgebnis {
  if (!(STATUS_FOLGE.includes(ziel as Status))) {
    return { ok: false, reason: `Unbekannter Status „${ziel}“.` };
  }
  const von = m.status;

  if (von === ziel) return { ok: false, reason: "Meldung hat diesen Status bereits." };

  // Wiederoeffnen
  if (von === "Erledigt") {
    if (ziel !== "Neu") {
      return { ok: false, reason: "Eine erledigte Meldung kann nur mit Begründung wieder auf „Neu“ geöffnet werden." };
    }
    if (!optionen.begruendung || optionen.begruendung.trim().length < 3) {
      return { ok: false, reason: "Zum Wiederöffnen ist eine Begründung erforderlich." };
    }
    return { ok: true };
  }

  const index = STATUS_FOLGE.indexOf(von as Status);
  const zielIndex = STATUS_FOLGE.indexOf(ziel as Status);
  if (zielIndex !== index + 1) {
    return {
      ok: false,
      reason: `Status darf nicht übersprungen werden: ${von} → ${ziel} (nächster Schritt: ${STATUS_FOLGE[index + 1] ?? "Erledigt"}).`,
    };
  }

  if (ziel === "InArbeit") {
    const block = freigabeBlockiert(m);
    if (block.blockiert) {
      if (optionen.notfall) {
        const notfall = notfallErlaubt({ ...m, notfallBegruendung: optionen.begruendung });
        if (!notfall.ok) return { ok: false, reason: notfall.grund ?? "Notübersteuerung nicht zulässig." };
        return { ok: true };
      }
      return { ok: false, reason: block.grund ?? "Freigabe erforderlich." };
    }
  }

  return { ok: true };
}

export function formatEuro(betrag: number): string {
  return `${betrag.toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
}

export interface PrioritaetEintrag {
  punkte: number;
  gruende: string[];
}

const DRINGLICHKEIT_PUNKTE: Record<string, number> = {
  Kritisch: 100,
  Hoch: 60,
  Normal: 25,
  Gering: 5,
};

/**
 * Sortiert das Dashboard nach "Was ist heute zuerst zu tun, und warum?".
 * Nicht der lauteste Text gewinnt, sondern Gefahr + Blockade + Zeitdruck.
 */
export function prioritaet(
  m: MeldungRegelSicht & { id: number; titel: string; beschreibung?: string; haus: string },
  jetzt: Date,
): PrioritaetEintrag {
  let punkte = DRINGLICHKEIT_PUNKTE[m.dringlichkeit] ?? 10;
  const gruende: string[] = [`Dringlichkeit: ${m.dringlichkeit}`];

  if (m.status === "Neu") {
    punkte += 20;
    gruende.push("noch ungeprüft");
  }
  if (m.status === "Erledigt") {
    punkte -= 1000;
    gruende.push("erledigt");
  }
  const block = freigabeBlockiert(m);
  if (block.blockiert) {
    punkte += 15;
    gruende.push(`wartet auf Freigabe (${formatEuro(m.kosten ?? 0)})`);
  }
  if (m.erstellungsdatum) {
    const alterStunden = (jetzt.getTime() - new Date(m.erstellungsdatum).getTime()) / 3_600_000;
    if (alterStunden > 24) {
      punkte += Math.min(Math.round(alterStunden / 6), 20);
      gruende.push(`über ${Math.floor(alterStunden / 24)} Tage offen`);
    }
  }
  // Termin Druck: Rohr & Co kündigt Montag 9 Uhr an
  if (/9 Uhr|Montag um 9/i.test(`${m.titel} ${m.beschreibung}`) && m.status !== "Erledigt") {
    punkte += 25;
    gruende.push("Handwerker-Termin 9:00 Uhr");
  }
  return { punkte, gruende };
}
