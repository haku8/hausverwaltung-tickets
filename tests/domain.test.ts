import { describe, expect, it } from "vitest";
import {
  freigabeBlockiert,
  prioritaet,
  statusWechselErlaubt,
  type MeldungRegelSicht,
} from "../src/lib/domain";
import { darfMeldungSehen, sichtbareKommentare, sichtbareMeldung } from "../src/lib/access";

const basis = (overrides: Partial<MeldungRegelSicht> = {}): MeldungRegelSicht => ({
  status: "Neu",
  dringlichkeit: "Normal",
  kosten: null,
  freigaben: [],
  ...overrides,
});

describe("Workflow: Statusfolge", () => {
  it("erlaubt nur die vier aufeinanderfolgenden Schritte", () => {
    expect(statusWechselErlaubt(basis(), "Geprueft")).toEqual({ ok: true });
    expect(statusWechselErlaubt(basis(), "InArbeit").ok).toBe(false);
    expect(statusWechselErlaubt(basis(), "Erledigt").ok).toBe(false);
    expect(statusWechselErlaubt(basis({ status: "Geprueft" }), "InArbeit")).toEqual({ ok: true });
    expect(statusWechselErlaubt(basis({ status: "InArbeit" }), "Erledigt")).toEqual({ ok: true });
    expect(statusWechselErlaubt(basis({ status: "Erledigt" }), "InArbeit").ok).toBe(false);
  });

  it("oeffnet Erledigt nur mit Begruendung wieder auf Neu", () => {
    const m = basis({ status: "Erledigt" });
    expect(statusWechselErlaubt(m, "Neu").ok).toBe(false);
    expect(statusWechselErlaubt(m, "Neu", { begruendung: "   " }).ok).toBe(false);
    expect(statusWechselErlaubt(m, "Neu", { begruendung: "Schaden nicht behoben" })).toEqual({ ok: true });
  });
});

describe("Freigaberegel ab 500 Euro", () => {
  it("blockiert InArbeit erst oberhalb von 500 Euro", () => {
    expect(statusWechselErlaubt(basis({ status: "Geprueft", kosten: 500 }), "InArbeit").ok).toBe(true);
    expect(statusWechselErlaubt(basis({ status: "Geprueft", kosten: 501 }), "InArbeit").ok).toBe(false);
  });

  it("laesst InArbeit nach genehmigter Freigabe zu", () => {
    const m = basis({ status: "Geprueft", kosten: 1240, freigaben: [{ betrag: 1240, ergebnis: "Genehmigt" }] });
    expect(freigabeBlockiert(m).blockiert).toBe(false);
    expect(statusWechselErlaubt(m, "InArbeit")).toEqual({ ok: true });
  });

  it("entwertet die Freigabe, wenn der Preis danach steigt", () => {
    const m = basis({ status: "Geprueft", kosten: 1400, freigabeBetrag: 1240, freigaben: [{ betrag: 1240, ergebnis: "Genehmigt" }] });
    const block = freigabeBlockiert(m);
    expect(block.blockiert).toBe(true);
    expect(block.grund).toMatch(/gestiegen/);
    expect(statusWechselErlaubt(m, "InArbeit").ok).toBe(false);
  });

  it("erlaubt Notuebersteuerung nur bei Kritisch, dokumentierter Unerreichbarkeit und Begruendung", () => {
    const gefahr = basis({
      status: "Geprueft", dringlichkeit: "Kritisch", kosten: 1240,
      freigaben: [{ betrag: 1240, ergebnis: "NichtErreichbar" }],
    });
    expect(statusWechselErlaubt(gefahr, "InArbeit", { notfall: true, begruendung: "Wasser von oben, Eigentümer nicht erreichbar" }).ok).toBe(true);
    expect(statusWechselErlaubt(gefahr, "InArbeit").ok).toBe(false);
    expect(statusWechselErlaubt(basis({ ...gefahr, dringlichkeit: "Normal" }), "InArbeit", { notfall: true, begruendung: "Dringend nötig" }).ok).toBe(false);
    expect(statusWechselErlaubt(basis({ ...gefahr, freigaben: [{ betrag: 1240, ergebnis: "Ausstehend" }] }), "InArbeit", { notfall: true, begruendung: "Dringend nötig" }).ok).toBe(false);
    expect(statusWechselErlaubt(gefahr, "InArbeit", { notfall: true, begruendung: "kurz" }).ok).toBe(false);
  });
});

describe("Dashboard-Prioritaet", () => {
  it("setzt den leisen Rohrbruch mit Termin und Freigabe vor die laute Fahrradbeschwerde", () => {
    const jetzt = new Date("2026-12-14T07:30:00");
    const wasser = prioritaet({
      id: 3, titel: "Wasserschaden / Wasser von oben", haus: "Lindenstr. 4",
      status: "Neu", dringlichkeit: "Kritisch", kosten: 1240,
      beschreibung: "Decke im Bad durchfeuchtet. Wir haben Montag um 9 Uhr Zeit",
    }, jetzt);
    const fahrrad = prioritaet({
      id: 5, titel: "Fahrräder im Hausflur / Fluchtweg", haus: "Am Markt 12",
      status: "Neu", dringlichkeit: "Normal", kosten: null,
    }, jetzt);
    expect(wasser.punkte).toBeGreaterThan(fahrrad.punkte);
    expect(wasser.gruende.join(" ")).toMatch(/Freigabe/);
    expect(wasser.gruende.join(" ")).toMatch(/9:00/);
  });
});

describe("Rollen-Sichtbarkeit (Server)", () => {
  const mieter = { name: "Lena Krüger" };
  const eigene = { mieter: "Lena Krüger", haus: "Lindenstr. 4", kosten: 90, antwortEntwurf: "Geheim" };

  it("laesst Mieter nur eigene Meldungen sehen", () => {
    expect(darfMeldungSehen("mieter", eigene, mieter)).toBe(true);
    expect(darfMeldungSehen("mieter", { ...eigene, mieter: "R. Behrens" }, mieter)).toBe(false);
    expect(darfMeldungSehen("verwaltung", { ...eigene, mieter: "R. Behrens" }, mieter)).toBe(true);
  });

  it("entfernt Kosten, interne Notizen und Entwuerfe vor der Auslieferung an Mieter", () => {
    const kommentare = [
      { text: "Öffentlich", intern: false },
      { text: "Intern: Aktennotiz", intern: true },
    ];
    expect(sichtbareKommentare("mieter", kommentare).map((k) => k.text)).toEqual(["Öffentlich"]);
    expect(sichtbareKommentare("verwaltung", kommentare)).toHaveLength(2);
    const gefiltert = sichtbareMeldung("mieter", eigene);
    expect(gefiltert).not.toHaveProperty("kosten");
    expect(gefiltert).not.toHaveProperty("antwortEntwurf");
    expect(sichtbareMeldung("verwaltung", eigene)).toHaveProperty("kosten", 90);
  });
});
