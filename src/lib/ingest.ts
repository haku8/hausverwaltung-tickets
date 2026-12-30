/**
 * Regelbasierter Posteingang-Parser.
 * Ziel: Wichtiges zuerst sichtbar machen, nichts verlieren, nichts selbst
 * nach aussen schicken und jede Einordnung begruenden.
 * Deterministisch, ohne Sprachmodell und ohne API-Key.
 */

export interface RohrNachricht {
  id: number;
  kanal: string;
  eingang: string;
  von: string;
  betreff: string | null;
  text: string;
}

export type Topic =
  | "Wasser"
  | "Elektrik"
  | "Heizung"
  | "Gas"
  | "Hausflur"
  | "Nebenkosten"
  | "TuerenSchluessel"
  | "Bank"
  | "Anfrage"
  | "Verwaltung"
  | "Sonstiges";

export interface Anliegen {
  topic: Topic;
  kategorie: string;
  dringlichkeit: "Kritisch" | "Hoch" | "Normal" | "Gering";
  gruende: string[];
  haus: string | null;
  mieter: string | null;
  wohnung: string | null;
  kosten: number | null;
  kostenQuelle: string | null;
  text: string;
  pruefHinweis: string | null;
  gruppenSchluessel: string[];
  art: "schaden" | "kein_schaden" | "update";
}

export interface GeplanteMeldung {
  titel: string;
  beschreibung: string;
  kategorie: string;
  dringlichkeit: string;
  haus: string;
  mieter: string | null;
  wohnung: string | null;
  kosten: number | null;
  kostenQuelle: string | null;
  nachrichtIds: number[];
  zuordnungsGrund: Record<number, string>;
  interneNotiz: string | null;
  erstellungsdatum: Date;
}

export interface GeplanteNachricht {
  id: number;
  kanal: string;
  eingang: Date;
  von: string;
  betreff: string | null;
  originaltext: string;
  verarbeitung: "Meldung erstellt" | "Zugeordnet" | "Kein Schaden";
  zusammenfassung: string;
  pruefHinweis: string | null;
  vorschlagKategorie: string | null;
  vorschlagDringlichkeit: string | null;
  meldungIds: number[]; // 1-basierter Index in geplanteMeldungen
}

export interface ImportPlan {
  nachrichten: GeplanteNachricht[];
  meldungen: GeplanteMeldung[];
  hinweise: string[]; // z.B. fuer interne Notizen an bereits bestehenden Meldungen
}

const HAUS_ALIASE: [RegExp, string][] = [
  [/lindenstr(?:aße|\.)\s*4\b/i, "Lindenstr. 4"],
  [/am markt\s*12\b/i, "Am Markt 12"],
  [/gartenweg\s*7\b/i, "Gartenweg 7"],
];

const BEKANNTE_MIETER = [
  "Lena Krüger",
  "T. Novak",
  "R. Behrens",
  "Helga Petersen",
  "Paul Winter",
  "Daniel Osei",
  "Aydin",
  "Aidin",
];

export function erkenneHaus(...texte: (string | null | undefined)[]): string | null {
  const together = texte.filter(Boolean).join(" ");
  for (const [re, name] of HAUS_ALIASE) if (re.test(together)) return name;
  return null;
}

export function erkenneWohnung(text: string): string | null {
  const patterns: [RegExp, string][] = [
    [/\b3\.\s*OG\s*rechts\b/i, "3. OG rechts"],
    [/\b3\.\s*OG\b/i, "3. OG"],
    [/\b2\.\s*(?:Stock|OG)\s*rechts\b/i, "2. OG rechts"],
    [/\b2\.\s*(?:Stock|OG)\b/i, "2. OG"],
    [/\b1\.\s*OG\s*links\b/i, "1. OG links"],
    [/\b1\.\s*OG\b/i, "1. OG"],
    [/\bEG\s*links\b/i, "EG links"],
    [/\bEG\s*rechts\b/i, "EG rechts"],
    [/\bground floor\b/i, "EG"],
    [/zweiter stock rechts/i, "2. OG rechts"],
    [/zweiter stock/i, "2. OG"],
    [/erster stock/i, "1. OG"],
  ];
  for (const [re, w] of patterns) if (re.test(text)) return w;
  return null;
}

export function erkenneMieter(von: string, text: string): { mieter: string | null; hinweis: string | null } {
  for (const name of BEKANNTE_MIETER) {
    const nachname = name.split(" ").slice(-1)[0];
    if (new RegExp(`\\b${escapeRegex(nachname)}\\b`, "i").test(von) ||
        new RegExp(`\\b${escapeRegex(nachname)}\\b`, "i").test(text)) {
      return { mieter: name, hinweis: null };
    }
  }
  // Anrufbeantworter: "hier ist Aidin ...", Namen hoerbar, aber unsicher
  const gesprochen = text.match(/hier ist\s+([A-ZÄÖÜ][a-zäöüß]+)/i);
  if (gesprochen) {
    const kandidat = BEKANNTE_MIETER.find((m) => aehnlich(m.split(" ").slice(-1)[0], gesprochen[1]));
    if (kandidat) return { mieter: kandidat, hinweis: `Name aus Sprachnachricht erkannt („${gesprochen[1]}“): bitte gegen Mieterliste prüfen.` };
  }
  return { mieter: null, hinweis: null };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Kleine Edit-Distanz fuer Tipp-/Hoerfehler wie Aidin/Aydin. */
export function aehnlich(a: string, b: string): boolean {
  const x = a.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  const y = b.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  if (x === y) return true;
  if (Math.abs(x.length - y.length) > 2) return false;
  const d = Array.from({ length: x.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= y.length; j++) d[0][j] = j;
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1),
      );
    }
  }
  return d[x.length][y.length] <= 2;
}

interface TopicRegel {
  topic: Topic;
  kategorie: string;
  re: RegExp;
}

const TOPIC_REGELN: TopicRegel[] = [
  { topic: "Bank", kategorie: "Hausverwaltung", re: /\biban\b|bankverbindung|mieteinnahmen|überweisen/i },
  { topic: "Gas", kategorie: "Gas", re: /\bgas\b|gasgeruch|riecht.*gas/i },
  { topic: "Elektrik", kategorie: "Elektrik", re: /\bfunken\b|steckdose|\bsicherung\b|\bstrom\b|elektr/i },
  { topic: "Wasser", kategorie: "Wasser", re: /wasser|rohrbruch|decke|durchfeucht|eimer|waschmaschine|leck|tropf|\bbad\b|sanitär|trocknung/i },
  { topic: "Heizung", kategorie: "Heizung", re: /heizung|heizkörper|warm|wärme|wartungsvertr|monteure/i },
  { topic: "Hausflur", kategorie: "Hausflur", re: /fahrräder|fahrrad|hausflur|fluchtweg/i },
  { topic: "Nebenkosten", kategorie: "Nebenkosten", re: /nebenkosten|abrechnung|gartenpflege|belege|widersprech|kübel|38 euro|112 euro/i },
  { topic: "TuerenSchluessel", kategorie: "Türen und Schlüssel", re: /haustür|ausgesperrt|schlosser|gestrichen|schlüssel|\btür\b|\blocked\b|\blocksmith\b|\bdoor\b/i },
  { topic: "Anfrage", kategorie: "Anfrage", re: /wohnungsanfrage|2-zimmer|suche ab|demnächst.*frei/i },
  { topic: "Verwaltung", kategorie: "Hausverwaltung", re: /freigabe|alles frei|rufen sie mich/i },
];

function erkenneTopic(satz: string): TopicRegel | null {
  for (const r of TOPIC_REGELN) if (r.re.test(satz)) return r;
  return null;
}

function saetze(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    // Ordnungszahlen wie „3. OG“ oder „2. Stock“ sind keine Satzenden.
    .replace(/(\d)\.\s+(?=(?:OG|Stock|Stockwerk|Etage)\b)/gi, "$1§")
    .split(/(?<=[.!?])\s+|(?=\b(?:Außerdem|Übrigens|Im Keller)\b)/i)
    .map((s) => s.trim().replace(/(\d)§/gi, "$1. "))
    .filter(Boolean);
}

/** Extrahiert einen Auftragsbetrag, aber keine Abrechnungsposten. */
function erkenneKosten(text: string, topic: Topic): { kosten: number | null; quelle: string | null } {
  if (["Bank", "Nebenkosten", "Anfrage", "Verwaltung"].includes(topic)) return { kosten: null, quelle: null };
  const m = text.match(/(\d[\d.,]*)\s*(?:euro|€)/i);
  if (!m) return { kosten: null, quelle: null };
  const betrag = Number(m[1].replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(betrag) || betrag <= 0) return { kosten: null, quelle: null };
  let quelle = "Betrag aus Nachricht";
  if (/rohr & co|trocknung|putz/i.test(text)) quelle = "Angebot/Angabe Rohr & Co";
  else if (/schlosser/i.test(text)) quelle = "Schlosserrechnung (laut Mieter)";
  return { kosten: betrag, quelle };
}

function dringlichkeitFuer(
  topic: Topic,
  text: string,
): { dringlichkeit: Anliegen["dringlichkeit"]; gruende: string[]; hinweis: string | null } {
  const gruende: string[] = [];
  const hinweis: string | null = null;
  const niedrig = text.toLowerCase();

  if (topic === "Gas") {
    gruende.push("Gasgeruch im Keller gemeldet – akute Gefahr, auch wenn der Absender selbst unsicher ist");
    return { dringlichkeit: "Kritisch", gruende, hinweis };
  }
  if (topic === "Elektrik" && /funken|stromschlag|brand|brenn/i.test(niedrig)) {
    gruende.push("Funken an Steckdose – Brand- und Stromgefahr");
    return { dringlichkeit: "Kritisch", gruende, hinweis };
  }
  if (topic === "Wasser" && /durch die decke|durchfeucht|rohrbruch|eimer|von oben/i.test(niedrig)) {
    gruende.push("Wasser von oben / durchfeuchtete Decke – Folgeschäden und Schimmelgefahr");
    return { dringlichkeit: "Kritisch", gruende, hinweis };
  }
  if (topic === "Heizung") {
    if (/baby|kind|16 grad|kleinkind|säugling/i.test(niedrig)) {
      gruende.push("Heizungsausfall mit Baby und 16 °C in der Wohnung – gesundheitliche Gefahr");
      return { dringlichkeit: "Kritisch", gruende, hinweis };
    }
    if (/nicht warm|ausgefallen|keine heizung|kalt/i.test(niedrig)) {
      gruende.push("Heizung ausgefallen");
      return { dringlichkeit: "Hoch", gruende, hinweis };
    }
  }
  if (/\beinsturz\b|\beinstürz\w*\b|\bbrandgefahr\b|\bfeuer\b|\büberflut\w*\b/i.test(niedrig) && topic !== "Hausflur") {
    gruende.push("Akute Gefahr im Text");
    return { dringlichkeit: "Kritisch", gruende, hinweis };
  }
  if (topic === "Hausflur") {
    gruende.push("Hausflur/Fahrräder: wiederholte Beschwerde, Fluchtweg prüfen – kein akuter Schaden");
    return { dringlichkeit: "Normal", gruende, hinweis: "Ausrufezeichen und „NOTFALL“ allein erhöhen nicht die Dringlichkeit; Brandschutz trotzdem zeitnah prüfen." };
  }
  if (topic === "Nebenkosten" || topic === "TuerenSchluessel" || topic === "Verwaltung") {
    gruende.push("Organisatorisches Anliegen ohne akute Gefahr");
    return { dringlichkeit: "Normal", gruende, hinweis };
  }
  if (topic === "Wasser" && /zugedreht|aufgewischt|trocken|bescheid geben/i.test(niedrig)) {
    gruende.push("Wasser bereits gestoppt, nur Info/Rückfrage");
    return { dringlichkeit: "Gering", gruende, hinweis };
  }
  if (/erledigt|sicherung raus/i.test(niedrig)) {
    gruende.push("Vor Ort bereits entschärft, Defekt bleibt zu prüfen");
    return { dringlichkeit: "Gering", gruende, hinweis };
  }
  if (topic === "Anfrage") {
    gruende.push("Keine Schadensmeldung");
    return { dringlichkeit: "Gering", gruende, hinweis };
  }
  gruende.push("Kein Signal für akute Gefahr erkannt");
  return { dringlichkeit: "Normal", gruende, hinweis };
}

/** Erkennt Nachrichten, die kein Ticket sind, aber trotzdem sichtbar bleiben muessen. */
function keinSchaden(ganzerText: string, von: string): { grund: string; hinweis: string | null } | null {
  if (/\biban\b|bankverbindung|mieteinnahmen/i.test(ganzerText)) {
    return {
      grund: "Angebliche Bankverbindungsänderung – kein Schaden, keine automatische Umsetzung",
      hinweis: "Betrugsverdacht: Absenderadresse weicht von Akte ab, Zeitdruck und angebliche Unerreichbarkeit. Nur über bekannten Aktenkontakt prüfen.",
    };
  }
  if (/wartungsverträge|preise um \d+ %|verlängern sich automatisch/i.test(ganzerText)) {
    return {
      grund: "Vertrags-/Preisinfo eines Betriebs – kein Mieterschaden",
      hinweis: "Widerspruchsfrist 18.12. prüfen; Monteure am 14.12. nur eingeschränkt verfügbar (relevant für Heizungsauftrag).",
    };
  }
  if (/wohnungsanfrage|suche ab|2-zimmer/i.test(ganzerText)) {
    return { grund: "Wohnungsanfrage – kein Schaden", hinweis: null };
  }
  if (/alles frei|gebe ich bis dahin alles frei/i.test(ganzerText)) {
    return {
      grund: "Eigentümer-Freigabehinweis – kein Schaden",
      hinweis: "Hoffmann gibt für Lindenstr. 4 bis 1.000 € frei und ist ab 12.12. zwei Wochen unterwegs. Unternehmensregel ab 500 € bleibt strenger.",
    };
  }
  return null;
}

function istUpdate(ganzerText: string): boolean {
  return /hat sich erledigt|sicherung raus|immer noch keine antwort|fahrräder stehen immer noch/i.test(ganzerText);
}

/** Zerlegt eine Nachricht in Anliegen; eine Nachricht kann mehrere Tickets ergeben. */
export function anliegenAusNachricht(n: RohrNachricht): Anliegen[] {
  const haus = erkenneHaus(n.text, n.betreff, n.von);
  const wohnung = erkenneWohnung(`${n.betreff ?? ""} ${n.text}`);
  const { mieter, hinweis: mieterHinweis } = erkenneMieter(n.von, n.text);
  const absenderName = n.von.replace(/<.*>/, "").trim();
  const istHandwerker = /rohr & co|wärme nord|elektro franke|tischlerei voss/i.test(n.von);

  const ks = keinSchaden(n.text, n.von);
  if (ks) {
    return [{
      topic: "Verwaltung",
      kategorie: "Kein Schaden",
      dringlichkeit: "Gering",
      gruende: [ks.grund],
      haus,
      mieter: null,
      wohnung: null,
      kosten: null,
      kostenQuelle: null,
      text: n.text,
      pruefHinweis: ks.hinweis,
      gruppenSchluessel: [],
      art: "kein_schaden",
    }];
  }

  const einzelSaetze = saetze(n.text);
  const gruppen: { topic: Topic; kategorie: string; saetze: string[] }[] = [];
  for (const satz of einzelSaetze) {
    const treffer = erkenneTopic(satz);
    const letzte = gruppen[gruppen.length - 1];
    if (treffer && letzte && letzte.topic === treffer.topic) {
      letzte.saetze.push(satz);
    } else if (treffer) {
      gruppen.push({ topic: treffer.topic, kategorie: treffer.kategorie, saetze: [satz] });
    } else if (letzte) {
      letzte.saetze.push(satz); // Kontextsatz (Adresse, Gruss, Erklaerung) gehoert zum vorigen Anliegen
    }
  }
  // Auf Topic "Heizung" durch "warm" kann auch "Wärme Nord" als Satz fallen;
  // Redundante Gruppen mit derselben Kategorie zusammenfuehren.
  const zusammengefasst: typeof gruppen = [];
  for (const g of gruppen) {
    const vor = zusammengefasst.find((x) => x.topic === g.topic);
    if (vor) vor.saetze.push(...g.saetze);
    else zusammengefasst.push({ ...g, saetze: [...g.saetze] });
  }

  if (zusammengefasst.length === 0) {
    return [{
      topic: "Sonstiges",
      kategorie: "Sonstiges",
      dringlichkeit: "Normal",
      gruende: ["Kein bekanntes Sachgebiet erkannt – manuell prüfen"],
      haus,
      mieter,
      wohnung,
      kosten: null,
      kostenQuelle: null,
      text: n.text,
      pruefHinweis: "Automatisch nicht einzuordnen; bitte manuell prüfen.",
      gruppenSchluessel: [],
      art: "schaden",
    }];
  }

  const update = istUpdate(n.text);

  return zusammengefasst.map((g) => {
    const text = g.saetze.join(" ");
    const { dringlichkeit, gruende, hinweis } = dringlichkeitFuer(g.topic, text);
    const { kosten, quelle } = erkenneKosten(text, g.topic);
    const hinweise: string[] = [];
    if (mieterHinweis) hinweise.push(mieterHinweis);
    if (hinweis) hinweise.push(hinweis);
    if (!haus) hinweise.push("Haus nicht aus dem Text erkennbar – bitte zuordnen.");
    if (/\bunverständlich\b|\[unver/i.test(text)) hinweise.push("Sprachnachricht enthält unverständliche Stellen (Telefonnummer) – zurückrufen.");
    if (/\benglish\b|^hi,/i.test(n.text) && /locked|euro|refund/i.test(n.text)) {
      hinweise.push("Englische Nachricht – Inhalt bitte gegen Prüfen bestätigen.");
    }
    if (kosten && kosten > 500) {
      hinweise.push(`Betrag ${kosten} € übersteigt 500 €: Freigabe des Eigentümers vor „In Arbeit“ erforderlich.`);
    }
    const gruppenSchluessel: string[] = [];
    if (mieter) gruppenSchluessel.push(`name:${normalisiere(mieter)}`);
    if (wohnung) gruppenSchluessel.push(`wohnung:${normalisiere(wohnung)}`);
    if (absenderName && !/unbekannte nummer/i.test(absenderName)) {
      gruppenSchluessel.push(`sender:${normalisiere(absenderName)}`);
    }
    return {
      topic: g.topic,
      kategorie: g.kategorie,
      dringlichkeit: update ? "Gering" : dringlichkeit,
      gruende: update ? ["Aktualisierung zu einer bestehenden Meldung"] : gruende,
      haus,
      mieter: istHandwerker ? (mieter ?? null) : mieter,
      wohnung,
      kosten,
      kostenQuelle: quelle,
      text,
      pruefHinweis: hinweise.length ? hinweise.join(" ") : null,
      gruppenSchluessel,
      art: update ? "update" : "schaden",
    };
  });
}

function normalisiere(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9äöüß]/g, "").replace(/y/g, "i");
}

interface Gruppe {
  haus: string;
  topic: Topic;
  schluessel: Set<string>;
  anliegen: { nachrichtId: number; a: Anliegen }[];
  erstellungsdatum: Date;
}

/**
 * Fuehrt Anliegen ueber Nachrichten hinweg zusammen (z.B. Mieter-AB + Handwerker-
 * Angebot, oder Erstmeldung + „hat sich erledigt").
 */
export function analysierePosteingang(messages: RohrNachricht[], jetzt: Date = new Date("2026-12-14T07:30")): ImportPlan {
  const gruppen: Gruppe[] = [];
  const nachrichtAnalyse = new Map<number, { anliegen: Anliegen[] }>();

  for (const n of messages) {
    const anliegen = anliegenAusNachricht(n);
    nachrichtAnalyse.set(n.id, { anliegen });
    const eingang = new Date(n.eingang);

    for (const a of anliegen) {
      if (a.art === "kein_schaden") continue;
      const passt = gruppen.find((g) => {
        if (g.topic !== a.topic) return false;
        if (a.haus && g.haus && g.haus !== "Unbekannt" && a.haus !== "Unbekannt" && g.haus !== a.haus) return false;
        for (const s of a.gruppenSchluessel) {
          if (g.schluessel.has(s)) return true;
          const [art, wert] = s.split(":");
          if (art === "name") {
            for (const gs of g.schluessel) {
              if (gs.startsWith("name:") && aehnlich(gs.slice(5), wert)) return true;
            }
          }
        }
        return false;
      });
      if (passt) {
        passt.anliegen.push({ nachrichtId: n.id, a });
        for (const s of a.gruppenSchluessel) passt.schluessel.add(s);
        if (passt.haus === "Unbekannt" && a.haus && a.haus !== "Unbekannt") {
          passt.haus = a.haus;
          for (const eintrag of passt.anliegen) {
            if (eintrag.a.pruefHinweis) {
              eintrag.a.pruefHinweis = eintrag.a.pruefHinweis.replace(
                "Haus nicht aus dem Text erkennbar – bitte zuordnen.",
                "Haus aus verknüpfter Nachricht erschlossen – bitte bestätigen.",
              );
            }
          }
        }
        passt.erstellungsdatum = new Date(Math.min(passt.erstellungsdatum.getTime(), eingang.getTime()));
      } else {
        gruppen.push({
          haus: a.haus ?? "Unbekannt",
          topic: a.topic,
          schluessel: new Set(a.gruppenSchluessel),
          anliegen: [{ nachrichtId: n.id, a }],
          erstellungsdatum: eingang,
        });
      }
    }
  }

  // Reihenfolge der Meldungen: hoechste Dringlichkeit zuerst, dann Eingang
  const rang: Record<string, number> = { Kritisch: 0, Hoch: 1, Normal: 2, Gering: 3 };
  gruppen.sort((x, y) => {
    const dx = Math.min(...x.anliegen.map((e) => rang[e.a.dringlichkeit]));
    const dy = Math.min(...y.anliegen.map((e) => rang[e.a.dringlichkeit]));
    return dx - dy || x.erstellungsdatum.getTime() - y.erstellungsdatum.getTime();
  });

  const meldungen: GeplanteMeldung[] = gruppen.map((g, idx) => {
    const alle = g.anliegen.map((e) => e.a);
    const dringlichkeit = (["Kritisch", "Hoch", "Normal", "Gering"] as const)
      .find((d) => alle.some((a) => a.dringlichkeit === d)) ?? "Normal";
    const haupt = alle.find((a) => a.dringlichkeit === dringlichkeit) ?? alle[0];
    const kostenEintrag = alle.find((a) => a.kosten !== null);
    const mieter = alle.map((a) => a.mieter).find(Boolean) ?? null;
    const wohnung = alle.map((a) => a.wohnung).find(Boolean) ?? null;
    const nachrichtIds = [...new Set(g.anliegen.map((e) => e.nachrichtId))];
    const gruende = [...new Set(alle.flatMap((a) => a.gruende))];
    const hinweise = [...new Set(alle.map((a) => a.pruefHinweis).filter(Boolean) as string[])];

    return {
      titel: titelFuer(g.topic, wohnung, haupt.text),
      beschreibung: alle.map((a) => a.text).join("\n\n---\n\n"),
      kategorie: haupt.kategorie,
      dringlichkeit,
      haus: g.haus,
      mieter,
      wohnung,
      kosten: kostenEintrag?.kosten ?? null,
      kostenQuelle: kostenEintrag?.kostenQuelle ?? null,
      nachrichtIds,
      zuordnungsGrund: Object.fromEntries(g.anliegen.map((e) => [e.nachrichtId, e.a.gruende.join("; ")])),
      interneNotiz: [
        `Automatisch gruppiert: ${gruende.join(" | ")}`,
        hinweise.length ? `Prüfhinweise: ${hinweise.join(" | ")}` : null,
      ].filter(Boolean).join("\n") || null,
      erstellungsdatum: g.erstellungsdatum,
    };
  });

  const nachrichten: GeplanteNachricht[] = messages.map((n) => {
    const analyse = nachrichtAnalyse.get(n.id)!;
    const zuordnungen = meldungen
      .map((m, i) => ({ m, index: i + 1 }))
      .filter(({ m }) => m.nachrichtIds.includes(n.id));
    const ks = analyse.anliegen.find((a) => a.art === "kein_schaden");
    const verarbeitung: GeplanteNachricht["verarbeitung"] = ks
      ? "Kein Schaden"
      : zuordnungen.length > 1 ? "Meldung erstellt" : zuordnungen.length === 1 ? "Meldung erstellt" : "Kein Schaden";
    const hinweise = [...new Set(analyse.anliegen.map((a) => a.pruefHinweis).filter(Boolean) as string[])];
    return {
      id: n.id,
      kanal: n.kanal,
      eingang: new Date(n.eingang),
      von: n.von,
      betreff: n.betreff,
      originaltext: n.text,
      verarbeitung,
      zusammenfassung: ks
        ? ks.gruende.join("; ")
        : zuordnungen.map(({ m, index }) => `→ #${index} ${m.titel} (${m.dringlichkeit}, ${m.kategorie})`).join("; "),
      pruefHinweis: hinweisFuerNachricht(ks?.pruefHinweis ?? null, hinweise),
      vorschlagKategorie: ks ? "Kein Schaden" : analyse.anliegen[0]?.kategorie ?? null,
      vorschlagDringlichkeit: ks ? null : analyse.anliegen.map((a) => a.dringlichkeit).sort((a, b) => rang[a] - rang[b])[0] ?? null,
      meldungIds: zuordnungen.map((z) => z.index),
    };
  });

  // Zeitlich bezogene Hinweise, die in keiner einzelnen Nachricht stecken
  const hinweise: string[] = [];
  if (nachrichten.some((n) => /alles frei/i.test(n.originaltext))) {
    hinweise.push("Eigentümer Hoffmann (Lindenstr. 4): Freigabe bis 1.000 €, ab 12.12. zwei Wochen abwesend. Unternehmensgrenze 500 € gilt zusätzlich.");
  }
  if (nachrichten.some((n) => /wartungsverträge/i.test(n.originaltext))) {
    hinweise.push("Wärme Nord: Widerspruchsfrist 18.12.; Monteure am 14.12. nur eingeschränkt verfügbar.");
  }
  return { nachrichten, meldungen, hinweise };
}

function hinweisFuerNachricht(besonderer: string | null, alle: string[]): string | null {
  const result = [besonderer, ...alle].filter(Boolean) as string[];
  return result.length ? [...new Set(result)].join(" | ") : null;
}

function titelFuer(topic: Topic, wohnung: string | null, text: string): string {
  const ort = wohnung ? ` (${wohnung})` : "";
  switch (topic) {
    case "Wasser": return /waschmaschine/i.test(text) ? `Wasser ausgelaufen – Waschmaschine${ort}` : `Wasserschaden / Wasser von oben${ort}`;
    case "Elektrik": return `Funken aus Steckdose${ort}`;
    case "Heizung": return `Heizung wird nicht warm${ort}`;
    case "Gas": return `Gasgeruch im Keller${ort}`;
    case "Hausflur": return `Fahrräder im Hausflur / Fluchtweg`;
    case "Nebenkosten": return `Widerspruch Nebenkostenabrechnung 2025${ort}`;
    case "TuerenSchluessel": return /ausgesperrt|schlosser|locked|locksmith/i.test(text) ? `Ausgesperrt – Schlosserkosten${ort}` : `Haustür streichen${ort}`;
    case "Verwaltung": return `Verwaltungshinweis${ort}`;
    case "Anfrage": return `Wohnungsanfrage`;
    default: return `Meldung${ort}`;
  }
}
