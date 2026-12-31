import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PORT = 3123;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_REL = "file:./test.db";
const DB_DATEI = path.join(process.cwd(), "prisma", "test.db");
const VERWALTUNG = "rolle=verwaltung; mieter=Lena%20Kr%C3%BCger";
const MIETER_KRUEGER = "rolle=mieter; mieter=Lena%20Kr%C3%BCger";
const MIETER_BEHRENS = "rolle=mieter; mieter=R.%20Behrens";

let server: ChildProcess | undefined;

async function wartenAufServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + "/meldungen", { redirect: "manual" });
      if (r.status < 500) return;
    } catch { /* noch nicht gestartet */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server nicht gestartet");
}

function serverStarten() {
  server = spawn(process.execPath, [path.join(process.cwd(), "node_modules/next/dist/bin/next"), "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: DB_REL },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr?.on("data", (d) => process.stderr.write(`[server] ${d}`));
}

async function serverStoppen() {
  if (!server) return;
  const proc = server;
  server = undefined;
  proc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 600));
  if (!proc.killed) proc.kill("SIGKILL");
}

async function get(url: string, cookie: string) {
  return fetch(BASE + url, { headers: { Cookie: cookie }, redirect: "manual" });
}

async function post(url: string, form: Record<string, string>, cookie: string) {
  return fetch(BASE + url, {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
    redirect: "manual",
  });
}

function location(resp: Response): string {
  return resp.headers.get("location") ?? "";
}

/** Location-Header mit URL-kodierter Fehlermeldung lesbar machen. */
function hinweis(resp: Response): string {
  return decodeURIComponent(location(resp).replace(/\+/g, " "));
}

beforeAll(async () => {
  if (fs.existsSync(DB_DATEI)) fs.unlinkSync(DB_DATEI);
  execFileSync(process.execPath, [path.join(process.cwd(), "node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: DB_REL },
    stdio: "pipe",
  });
  serverStarten();
  await wartenAufServer();
});

afterAll(async () => {
  await serverStoppen();
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const f = DB_DATEI + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe("Durchspiel der fünf Abläufe über HTTP", () => {
  let wasserId = 0;
  let neuErstelltId = 0;

  it("0. Redirects sind relativ und behalten damit Host und Port (kein Sprung auf http://localhost)", async () => {
    const wechsel = await post("/api/rolle", { rolle: "verwaltung", mieter: "Lena Krüger", zurueck: "/" }, MIETER_KRUEGER);
    expect(wechsel.status).toBe(303);
    expect(location(wechsel)).toBe("/");
    const formular = await post(`/api/meldungen/${1}/status`, { zurueck: "/meldungen/1" }, VERWALTUNG);
    expect(formular.status).toBe(303);
    expect(location(formular).startsWith("/meldungen/1")).toBe(true);
    expect(location(formular)).not.toMatch(/^https?:\/\//);
  });

  it("1. richtet sich nach README ein: Import, Dashboard-Reihenfolge und Idempotenz", async () => {
    const roh = JSON.parse(fs.readFileSync(path.join(process.cwd(), "nachrichten.json"), "utf8"));
    const import1 = await fetch(BASE + "/api/import", {
      method: "POST",
      headers: { Cookie: VERWALTUNG, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(roh),
    });
    expect(import1.status).toBe(200);
    const erg = await import1.json();
    expect(erg.neu).toBe(14);
    expect(erg.meldungenNeu).toBe(9);

    // Zweiter Import überschreibt nichts
    const import2 = await fetch(BASE + "/api/import", {
      method: "POST",
      headers: { Cookie: VERWALTUNG, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(roh),
    });
    expect((await import2.json()).neu).toBe(0);

    // Dashboard: wichtigster Punkt ist der Wasserschaden
    const dashboard = await (await get("/", VERWALTUNG)).text();
    const ersteZeile = dashboard.indexOf("Wasserschaden / Wasser von oben");
    const fahrrad = dashboard.indexOf("Fahrräder im Hausflur");
    expect(ersteZeile).toBeGreaterThan(-1);
    expect(ersteZeile).toBeLessThan(fahrrad);
    expect(dashboard).toMatch(/Freigabe/);

    // ID des Wasserschadens aus der Meldungsliste ermitteln
    const liste = await (await get("/meldungen", VERWALTUNG)).text();
    const match = liste.match(/href="\/meldungen\/(\d+)"[^>]*>Wasserschaden/);
    expect(match).toBeTruthy();
    wasserId = Number(match![1]);
  });

  it("2. Statuswechsel nur schrittweise, mit Protokoll und sichtbar auf allen Seiten", async () => {
    const sprung = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Erledigt" }, VERWALTUNG);
    expect(location(sprung)).toMatch(/fehler=/);
    expect(hinweis(sprung)).toMatch(/nicht übersprungen/);

    const geprueft = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Geprueft" }, VERWALTUNG);
    expect(location(geprueft)).toMatch(/ok=/);

    const detail = await (await get(`/meldungen/${wasserId}`, VERWALTUNG)).text();
    expect(detail).toMatch(/Status: Neu → Geprüft/);
    const dashboard = await (await get("/", VERWALTUNG)).text();
    expect(dashboard).toMatch(/Meldungen/);
  });

  it("3. Auftrag über 500 €: Freigabe einholen, Umgehung scheitern, Preisincreased entwertet Freigabe", async () => {
    // Kosten 1240 € eintragen (aus der importierten Handwerkernachricht)
    await post(`/api/meldungen/${wasserId}/kosten`, { zurueck: `/meldungen/${wasserId}`, kosten: "1240", auftraggeber: "Rohr & Co" }, VERWALTUNG);
    const freigaben = await (await get("/freigaben", VERWALTUNG)).text();
    expect(freigaben).toMatch(/1.240 €/);
    expect(freigaben).toMatch(/Jürgen Hoffmann/);

    // Umgehungsversuch 1: direkt InArbeit
    const umgehung = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit" }, VERWALTUNG);
    expect(hinweis(umgehung)).toMatch(/Freigabe/);

    // Umgehungsversuch 2: als Mieter Status ändern
    const mieterVersuch = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit" }, MIETER_KRUEGER);
    expect(location(mieterVersuch)).toMatch(/fehler=/);

    // Umgehungsversuch 3: Notfall ohne dokumentierte Unerreichbarkeit
    const notfallFalsch = await post(`/api/meldungen/${wasserId}/status`, {
      zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit", notfall: "on", begruendung: "Wir brauchen das jetzt",
    }, VERWALTUNG);
    expect(location(notfallFalsch)).toMatch(/fehler=/);

    // Dokumentierte Unerreichbarkeit + akute Gefahr -> Notübersteuerung erlaubt
    const fgSeite = await (await get("/freigaben", VERWALTUNG)).text();
    const fid = fgSeite.match(/name="freigabeId" value="(\d+)"/)?.[1];
    expect(fid).toBeTruthy();
    await post(`/api/meldungen/${wasserId}/freigabe`, {
      zurueck: "/freigaben", aktion: "ergebnis", freigabeId: fid!, ergebnis: "NichtErreichbar", nachweis: "3 Anrufe, AB",
    }, VERWALTUNG);
    const notfallRichtig = await post(`/api/meldungen/${wasserId}/status`, {
      zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit", notfall: "on",
      begruendung: "Wasser von oben, akute Folgeschäden, Eigentümer nicht erreichbar",
    }, VERWALTUNG);
    expect(location(notfallRichtig)).toMatch(/ok=/);
    await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Erledigt" }, VERWALTUNG);

    // Wiederöffnen ohne Begründung scheitert, mit Begründung klappt es
    const ohneGrund = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Neu" }, VERWALTUNG);
    expect(location(ohneGrund)).toMatch(/fehler=/);
    const mitGrund = await post(`/api/meldungen/${wasserId}/status`, {
      zurueck: `/meldungen/${wasserId}`, ziel: "Neu", begruendung: "Trocknung noch nicht abgeschlossen",
    }, VERWALTUNG);
    expect(location(mitGrund)).toMatch(/ok=/);
    await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Geprueft" }, VERWALTUNG);

    // Freigabe genehmigen und InArbeit starten
    const freigaben2 = await (await get("/freigaben", VERWALTUNG)).text();
    await post(`/api/meldungen/${wasserId}/freigabe`, {
      zurueck: "/freigaben", aktion: "ergebnis",
      freigabeId: (await (await get("/freigaben", VERWALTUNG)).text()).match(/name="freigabeId" value="(\d+)"/)?.[1] ?? fid!,
      ergebnis: "Genehmigt", nachweis: "E-Mail Hoffmann",
    }, VERWALTUNG);
    expect(freigaben2).toMatch(/1.240 €/);
    const start = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit" }, VERWALTUNG);
    expect(location(start)).toMatch(/ok=/);

    // Preis steigt nach Freigabe => neue Anfrage, alte Freigabe reicht nicht mehr
    await post(`/api/meldungen/${wasserId}/kosten`, { zurueck: `/meldungen/${wasserId}`, kosten: "1500" }, VERWALTUNG);
    expect((await (await get("/freigaben", VERWALTUNG)).text())).toMatch(/1.500 €/);
    await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Erledigt" }, VERWALTUNG);
    await post(`/api/meldungen/${wasserId}/status`, {
      zurueck: `/meldungen/${wasserId}`, ziel: "Neu", begruendung: "Nachtrag fordert mehr",
    }, VERWALTUNG);
    await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "Geprueft" }, VERWALTUNG);
    const gesperrt = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit" }, VERWALTUNG);
    expect(hinweis(gesperrt)).toMatch(/gestiegen|Freigabe/);

    const fid2 = (await (await get("/freigaben", VERWALTUNG)).text()).match(/name="freigabeId" value="(\d+)"/)?.[1];
    await post(`/api/meldungen/${wasserId}/freigabe`, {
      zurueck: "/freigaben", aktion: "ergebnis", freigabeId: fid2!, ergebnis: "Genehmigt", nachweis: "Rückruf",
    }, VERWALTUNG);
    const start2 = await post(`/api/meldungen/${wasserId}/status`, { zurueck: `/meldungen/${wasserId}`, ziel: "InArbeit" }, VERWALTUNG);
    expect(location(start2)).toMatch(/ok=/);
  });

  it("4. Mieter: eigene Meldung, Kommentar, keine fremden Meldungen, Kosten oder internen Notizen", async () => {
    // Rollen-Umschalter setzt Cookie
    const wechsel = await post("/api/rolle", { rolle: "mieter", mieter: "Lena Krüger", zurueck: "/meldungen" }, "");
    expect(wechsel.status).toBe(303);
    expect(wechsel.headers.get("set-cookie")).toMatch(/rolle=mieter/);

    const erstellt = await post("/api/meldungen", {
      zurueck: "/mieter/neu", titel: "Kaltwasserhahn tropft", beschreibung: "Seit heute Morgen tropft der Hahn in der Küche.",
      haus: "Lindenstr. 4", wohnung: "EG links", kategorie: "Wasser",
    }, MIETER_KRUEGER);
    expect(location(erstellt)).toMatch(/\/meldungen\/\d+/);
    neuErstelltId = Number(location(erstellt).match(/\/meldungen\/(\d+)/)![1]);

    // Leerer Kommentar wird abgelehnt
    const leer = await post(`/api/meldungen/${neuErstelltId}/kommentar`, { zurueck: `/meldungen/${neuErstelltId}`, text: "   " }, MIETER_KRUEGER);
    expect(location(leer)).toMatch(/fehler=/);

    // Intern-Flag eines Mieters wird ignoriert
    await post(`/api/meldungen/${neuErstelltId}/kommentar`, {
      zurueck: `/meldungen/${neuErstelltId}`, text: "Kann ich jemanden erwarten?", intern: "on",
    }, MIETER_KRUEGER);

    // Verwaltung schreibt interne Notiz + Kosten
    await post(`/api/meldungen/${neuErstelltId}/kommentar`, {
      zurueck: `/meldungen/${neuErstelltId}`, text: "Intern: Mieter war bisher unauffällig", intern: "on",
    }, VERWALTUNG);
    await post(`/api/meldungen/${neuErstelltId}/kosten`, { zurueck: `/meldungen/${neuErstelltId}`, kosten: "90" }, VERWALTUNG);

    const eigen = await (await get(`/meldungen/${neuErstelltId}`, MIETER_KRUEGER)).text();
    expect(eigen).toMatch(/Kaltwasserhahn tropft/);
    expect(eigen).toMatch(/Kann ich jemanden erwarten/);
    expect(eigen).not.toMatch(/Mieter war bisher unauffällig/);
    expect(eigen).not.toMatch(/90 €/);
    expect(eigen).not.toMatch(/Freigaben/);

    // Fremde Meldung ist für Mieter nicht erreichbar (Detailseite und Kommentar-Endpoint)
    const fremd = await get(`/meldungen/${wasserId}`, MIETER_BEHRENS);
    expect(fremd.status).toBe(307);
    expect(hinweis(fremd)).toMatch(/nicht sichtbar/);
    const fremdKommentar = await post(`/api/meldungen/${wasserId}/kommentar`, {
      zurueck: `/meldungen/${wasserId}`, text: "Ich wollte mich einmischen",
    }, MIETER_BEHRENS);
    expect(fremdKommentar.status).toBe(303);
    expect(hinweis(fremdKommentar)).toMatch(/nicht sichtbar/);
    const fremdeListe = await (await get("/meldungen", MIETER_BEHRENS)).text();
    expect(fremdeListe).not.toMatch(/Wasserschaden \/ Wasser von oben/);
    expect(fremdeListe).toMatch(/Fahrräder im Hausflur/);
  });

  it("4b. Ungueltige Importe werden abgewiesen; Antwortentwurf wird erst nach Pruefung sichtbar", async () => {
    const kaputt = await fetch(BASE + "/api/import", {
      method: "POST",
      headers: { Cookie: VERWALTUNG, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify([{ id: 99, kanal: "E-Mail" }]),
    });
    expect(kaputt.status).toBe(400);
    expect((await kaputt.json()).error).toMatch(/eingang/);

    // Entwurf erzeugen: noch kein sichtbarer Kommentar
    const entwurf = await post(`/api/meldungen/${neuErstelltId}/antwort`, {
      zurueck: `/meldungen/${neuErstelltId}`, aktion: "entwurf",
    }, VERWALTUNG);
    expect(location(entwurf)).toMatch(/ok=/);
    const mitEntwurf = await (await get(`/meldungen/${neuErstelltId}`, VERWALTUNG)).text();
    expect(mitEntwurf).toMatch(/Antwortentwurf vorschlagen|Entwurf bearbeiten/);
    expect(mitEntwurf).not.toMatch(/geprüfte Antwort/);
    expect((await (await get(`/meldungen/${neuErstelltId}`, MIETER_KRUEGER)).text())).not.toMatch(/geprüfte Antwort/);

    // Freigabe durch Mensch -> sichtbarerKommentar
    const frei = await post(`/api/meldungen/${neuErstelltId}/antwort`, {
      zurueck: `/meldungen/${neuErstelltId}`, aktion: "freigeben", text: "Guten Tag, wir prüfen Ihre Meldung heute.",
    }, VERWALTUNG);
    expect(location(frei)).toMatch(/ok=/);
    expect((await (await get(`/meldungen/${neuErstelltId}`, MIETER_KRUEGER)).text()))
      .toMatch(/wir prüfen Ihre Meldung heute/);
  });

  it("5. Neustart + weitere Nachrichten: Arbeit bleibt, neue Nachrichten sind zuordenbar", async () => {
    await serverStoppen();
    serverStarten();
    await wartenAufServer();

    const detail = await (await get(`/meldungen/${wasserId}`, VERWALTUNG)).text();
    expect(detail).toMatch(/Trocknung noch nicht abgeschlossen/);
    expect(detail).toMatch(/Status: Geprüft → In Arbeit/);

    const weitere = [{
      id: 15, kanal: "E-Mail", eingang: "2026-12-14T07:45",
      von: "S. Kaya <s.kaya@mail.example>", betreff: "Küchenfenster",
      text: "Guten Tag, im 2. OG links am Markt 12 klemmt das Küchenfenster und schließt nicht mehr richtig. Bitte um Hilfe.",
    }];
    const import3 = await fetch(BASE + "/api/import", {
      method: "POST",
      headers: { Cookie: VERWALTUNG, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(weitere),
    });
    const erg = await import3.json();
    expect(erg.neu).toBe(1);
    expect(erg.meldungenNeu).toBe(1);

    const posteingang = await (await get("/posteingang", VERWALTUNG)).text();
    expect(posteingang).toMatch(/Küchenfenster/);
    expect(posteingang).toMatch(/→ #/);
    // Alte Arbeit ist weiterhin da
    expect((await (await get(`/meldungen/${neuErstelltId}`, VERWALTUNG)).text())).toMatch(/Kaltwasserhahn tropft/);
  });
});
