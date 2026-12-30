import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analysierePosteingang, type RohrNachricht } from "../src/lib/ingest";

const roh = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "nachrichten.json"), "utf8"),
) as RohrNachricht[];

const plan = analysierePosteingang(roh);
const meldungFuer = (...ids: number[]) =>
  plan.meldungen.filter((m) => ids.every((id) => m.nachrichtIds.includes(id)));

describe("Posteingang: Nothing gets lost", () => {
  it("behaelt alle 14 Originalnachrichten mit Verarbeitungsstatus", () => {
    expect(roh).toHaveLength(14);
    expect(plan.nachrichten).toHaveLength(14);
    expect(plan.nachrichten.map((n) => n.id)).toEqual(roh.map((n) => n.id));
    for (const n of plan.nachrichten) {
      expect(n.originaltext).toBe(roh.find((r) => r.id === n.id)?.text);
      expect(n.verarbeitung).toBeTruthy();
      expect(n.zusammenfassung).toBeTruthy();
    }
  });

  it("erkennt Nachrichten ohne Schaden, ohne sie zu verwerfen", () => {
    const keine = plan.nachrichten.filter((n) => n.verarbeitung === "Kein Schaden").map((n) => n.id);
    expect(keine.sort((a, b) => a - b)).toEqual([1, 9, 13, 14]);
    expect(plan.nachrichten.find((n) => n.id === 9)?.pruefHinweis).toMatch(/Betrugsverdacht/);
  });
});

describe("Posteingang: Gruppierung und Splitting", () => {
  it("fasst Nachricht 5 und 8 trotz Aidin/Aydin und AB-Schrift zu einer Meldung zusammen", () => {
    const gruppe = meldungFuer(5, 8);
    expect(gruppe).toHaveLength(1);
    expect(gruppe[0].haus).toBe("Lindenstr. 4");
    expect(gruppe[0].dringlichkeit).toBe("Kritisch");
    expect(gruppe[0].kosten).toBe(1240);
  });

  it("haengt Aktualisierungen an die bestehende Meldung statt neu anzulegen", () => {
    expect(meldungFuer(2, 7)).toHaveLength(1);
    expect(meldungFuer(4, 12)).toHaveLength(1);
  });

  it("zerlegt die Mehrfachnachricht 10 in drei Anliegen inklusive Gasgeruch", () => {
    const betroffene = plan.meldungen.filter((m) => m.nachrichtIds.includes(10));
    expect(betroffene).toHaveLength(3);
    const gas = betroffene.find((m) => m.kategorie === "Gas");
    expect(gas?.dringlichkeit).toBe("Kritisch");
    expect(betroffene.map((m) => m.kategorie).sort()).toEqual(["Gas", "Nebenkosten", "Türen und Schlüssel"]);
  });
});

describe("Posteingang: Dringlichkeit nach Signal statt Lautstaerke", () => {
  it("stuft leise Funken, Wasser von oben, Heizung mit Baby und Gasgeruch als Kritisch ein", () => {
    for (const id of [2, 3, 5, 8, 10]) {
      expect(plan.meldungen.some((m) => m.nachrichtIds.includes(id) && m.dringlichkeit === "Kritisch")).toBe(true);
    }
  });

  it("laesst die laute Fahrradbeschwerde nicht nach oben springen", () => {
    const fahrrad = meldungFuer(4, 12)[0];
    expect(fahrrad.dringlichkeit).toBe("Normal");
    expect(plan.nachrichten.find((n) => n.id === 4)?.pruefHinweis).toMatch(/Ausrufezeichen/);
  });

  it("erkennt englische Nachricht und Schlosserbetrag", () => {
    const osei = meldungFuer(11)[0];
    expect(osei.kosten).toBe(180);
    expect(plan.nachrichten.find((n) => n.id === 11)?.pruefHinweis).toMatch(/Englisch/);
  });

  it("klassifiziert zusaetzliche Nachrichten im selben Format", () => {
    const weitere: RohrNachricht[] = [{
      id: 15,
      kanal: "WhatsApp",
      eingang: "2026-12-14T07:20",
      von: "M. Weber, Lindenstr. 4",
      betreff: null,
      text: "Guten Morgen, im Flur vor Wohnung 1. OG tropft es seit heute Nacht von der Decke, ich habe einen Eimer hingestellt.",
    }];
    const neu = analysierePosteingang(weitere);
    expect(neu.meldungen).toHaveLength(1);
    expect(neu.meldungen[0].dringlichkeit).toBe("Kritisch");
    expect(neu.meldungen[0].kategorie).toBe("Wasser");
  });
});
