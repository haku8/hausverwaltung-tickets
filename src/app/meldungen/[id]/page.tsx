import Link from "next/link";
import { prisma } from "@/lib/db";
import { meldungOder404 } from "@/lib/seiten";
import { sichtbareKommentare } from "@/lib/access";
import { freigabeBlockiert, formatEuro, notfallErlaubt } from "@/lib/domain";
import { BadgeDringlichkeit, BadgeStatus, Flash, STATUS_ANZEIGE, datum, naechsterStatus } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function MeldungDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; fehler?: string }>;
}) {
  const { id } = await params;
  const { sitzung, meldung: m } = await meldungOder404(Number(id));
  const { ok, fehler } = await searchParams;
  const verwaltung = sitzung.rolle === "verwaltung";

  const [kommentare, wechsel, freigaben, zuordnungen, eigentuemer] = await Promise.all([
    prisma.kommentar.findMany({ where: { meldungId: m.id }, orderBy: { zeitstempel: "asc" } }),
    prisma.statusWechsel.findMany({ where: { meldungId: m.id }, orderBy: { zeitstempel: "asc" } }),
    prisma.freigabe.findMany({ where: { meldungId: m.id }, orderBy: { angefragtAm: "asc" } }),
    prisma.nachrichtZuordnung.findMany({ where: { meldungId: m.id }, include: { nachricht: true }, orderBy: { nachrichtId: "asc" } }),
    prisma.eigentuemer.findUnique({ where: { haus: m.haus } }),
  ]);

  const sichtbare = sichtbareKommentare(sitzung.rolle, kommentare);
  const verlauf = [
    ...wechsel.map((w) => ({
      zeit: w.zeitstempel,
      autor: w.autor,
      typ: "Status",
      intern: false,
      text: `Status: ${w.von ? (STATUS_ANZEIGE[w.von] ?? w.von) : "Neu (Erstellung)"} → ${STATUS_ANZEIGE[w.nach] ?? w.nach}${verwaltung && w.grund ? ` — ${w.grund}` : ""}`,
    })),
    ...sichtbare.map((k) => ({ zeit: k.zeitstempel, autor: k.autor, typ: k.intern ? "Interne Notiz" : "Kommentar", intern: k.intern, text: k.text })),
  ].sort((a, b) => a.zeit.getTime() - b.zeit.getTime());

  const naechster = naechsterStatus(m.status);
  const block = freigabeBlockiert({ ...m, freigaben });
  const notfallMoeglich = notfallErlaubt({ ...m, freigaben }).ok;
  const ausstehend = freigaben.filter((f) => f.ergebnis === "Ausstehend");

  return (
    <>
      <p className="klein"><Link href="/meldungen">← Zurück zu den Meldungen</Link></p>
      <div className="zeile" style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>#{m.id} {m.titel}</h1>
        <BadgeDringlichkeit value={m.dringlichkeit} /> <BadgeStatus value={m.status} />
      </div>
      <p className="untertitel">
        {m.haus}{m.wohnung ? ` · ${m.wohnung}` : ""}{m.mieter ? ` · ${m.mieter}` : ""} · {m.kategorie} · erstellt {datum(m.erstellungsdatum)}
        {m.geschlossenAm ? ` · erledigt ${datum(m.geschlossenAm)}` : ""}
      </p>
      <Flash ok={ok} fehler={fehler} />

      <div className="spalter">
        <div>
          <section className="karte">
            <h2>Beschreibung</h2>
            <div style={{ whiteSpace: "pre-wrap" }}>{m.beschreibung}</div>
            {m.oeffnungsgrund && <div className="hinweis">Wieder geöffnet: {m.oeffnungsgrund}</div>}
          </section>

          <section className="karte">
            <h2>Verlauf (älteste Einträge oben)</h2>
            <ul className="timeline">
              {verlauf.map((v, i) => (
                <li key={i}>
                  <div className="meta">
                    <strong>{v.autor}</strong> · {v.typ}
                    {v.intern && <span className="badge b-intern" style={{ marginLeft: 6 }}>intern</span>}
                    {' '}· {datum(v.zeit)}
                  </div>
                  <div className="inhalt-eintrag">{v.text}</div>
                </li>
              ))}
            </ul>
          </section>

          <section className="karte">
            <h2>Kommentar schreiben</h2>
            <form action={`/api/meldungen/${m.id}/kommentar`} method="post">
              <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
              <div className="feld">
                <label htmlFor="kommentar">Ihr Beitrag</label>
                <textarea id="kommentar" name="text" required placeholder="Frage, Rückmeldung oder Notiz …" />
              </div>
              {verwaltung && (
                <div className="feld">
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 400 }}>
                    <input type="checkbox" name="intern" style={{ width: "auto" }} />
                    Interne Notiz (nur für die Verwaltung, für Mieter nicht sichtbar)
                  </label>
                </div>
              )}
              <button type="submit">Speichern</button>
            </form>
          </section>

          {verwaltung && zuordnungen.length > 0 && (
            <section className="karte">
              <h2>Originalnachrichten ({zuordnungen.length})</h2>
              <p className="klein muted">Unveränderter Posteingang; <Link href="/posteingang">alle Nachrichten</Link></p>
              {zuordnungen.map((z) => (
                <details key={z.id} style={{ marginBottom: 8 }}>
                  <summary>#{z.nachricht.id} · {z.nachricht.kanal} · {datum(z.nachricht.eingang)} · {z.nachricht.von}</summary>
                  <pre>{z.nachricht.originaltext}</pre>
                  {z.grund && <div className="klein muted">Zuordnung: {z.grund}</div>}
                  {z.nachricht.pruefHinweis && <div className="hinweis klein">Prüfhinweis: {z.nachricht.pruefHinweis}</div>}
                </details>
              ))}
            </section>
          )}
        </div>

        <aside>
          <section className="karte">
            <h2>Status</h2>
            {m.status === "Erledigt" ? (
              <form action={`/api/meldungen/${m.id}/status`} method="post">
                <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                <input type="hidden" name="ziel" value="Neu" />
                {verwaltung && (
                  <>
                    <div className="feld"><label htmlFor="grund-oeffnen">Begründung für das Wiederöffnen</label>
                      <textarea id="grund-oeffnen" name="begruendung" required placeholder="Warum wird die Meldung wieder geöffnet?" /></div>
                    <button type="submit">Mit Begründung wieder öffnen</button>
                  </>
                )}
              </form>
            ) : naechster ? (
              <form action={`/api/meldungen/${m.id}/status`} method="post">
                <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                <input type="hidden" name="ziel" value={naechster} />
                {verwaltung && (
                  <>
                    <p className="klein">Nächster Schritt (Schritte lassen sich nicht überspringen): <strong>{naechster === "Geprueft" ? "Geprüft" : naechster === "InArbeit" ? "In Arbeit" : "Erledigt"}</strong></p>
                    {naechster === "InArbeit" && block.blockiert && (
                      <div className="hinweis">
                        <strong>Gesperrt bis zur Freigabe:</strong> {block.grund}
                        {notfallMoeglich && <div className="klein">Notfall dokumentiert: Notübersteuerung mit Begründung möglich.</div>}
                      </div>
                    )}
                    {(naechster === "InArbeit" || m.status === "Neu") && (
                      <div className="feld">
                        <label htmlFor="status-grund">Begründung / Notiz (optional, bei Notfall Pflicht)</label>
                        <textarea id="status-grund" name="begruendung" placeholder="z. B. Auftrag vergeben / Gefahr und Eigentümer nicht erreichbar" />
                      </div>
                    )}
                    {naechster === "InArbeit" && block.blockiert && (
                      <div className="feld">
                        <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 400 }}>
                          <input type="checkbox" name="notfall" style={{ width: "auto" }} />
                          Notfall-Übersteuerung beantragen (nur bei „Kritisch“ + dokumentierter Unerreichbarkeit)
                        </label>
                      </div>
                    )}
                    <button type="submit">→ {naechster === "Geprueft" ? "Geprüft" : naechster === "InArbeit" ? "In Arbeit" : "Erledigt"}</button>
                  </>
                )}
              </form>
            ) : null}
            <p className="grund">Nur die Verwaltung ändert den Status; jeder Wechsel wird mit Zeitstempel protokolliert.</p>
          </section>

          {verwaltung && (
            <>
              <section className="karte">
                <h2>Kosten & Auftrag</h2>
                <p className="klein">
                  Aktuell: <strong>{m.kosten !== null ? formatEuro(m.kosten) : "noch kein Betrag"}</strong>
                  {m.auftraggeber ? ` · ${m.auftraggeber}` : ""}
                  {m.kostenQuelle ? <span className="grund">Quelle: {m.kostenQuelle}</span> : null}
                </p>
                {block.blockiert && <div className="fehler klein">{block.grund}</div>}
                {m.freigabeBetrag !== null && <p className="klein muted">Zuletzt genehmigt: {formatEuro(m.freigabeBetrag)}</p>}
                {m.notfallUebersteuerung && <div className="hinweis klein">Notfall-Übersteuerung: {m.notfallBegruendung}</div>}
                <form action={`/api/meldungen/${m.id}/kosten`} method="post">
                  <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                  <div className="feld-reihe">
                    <div className="feld"><label htmlFor="kosten">Betrag (€)</label><input id="kosten" name="kosten" type="number" step="0.01" min="0" defaultValue={m.kosten ?? ""} /></div>
                    <div className="feld"><label htmlFor="auftraggeber">Auftraggeber</label><input id="auftraggeber" name="auftraggeber" type="text" defaultValue={m.auftraggeber ?? ""} /></div>
                  </div>
                  <div className="feld"><label htmlFor="quelle">Kostenquelle</label><input id="quelle" name="kostenQuelle" type="text" defaultValue={m.kostenQuelle ?? ""} /></div>
                  <button type="submit">Kosten speichern</button>
                </form>
              </section>

              <section className="karte">
                <h2>Freigaben</h2>
                <p className="klein muted">
                  Eigentümer laut Akte: {eigentuemer ? <strong>{eigentuemer.name}</strong> : "unbekannt"}
                  {eigentuemer ? ` (${eigentuemer.kontakt})` : ""}
                </p>
                {freigaben.length === 0 && <p className="klein muted">Keine Freigaben erfasst.</p>}
                {freigaben.map((f) => (
                  <div key={f.id} style={{ borderTop: "1px solid var(--rand)", paddingTop: 8, marginTop: 8 }}>
                    <div className="zeile">
                      <strong>{formatEuro(f.betrag)}</strong>
                      <span className={`badge ${f.ergebnis === "Genehmigt" ? "b-erledigt" : f.ergebnis === "Ausstehend" ? "b-neu" : "b-kritisch"}`}>{f.ergebnis}</span>
                      <span className="klein muted">{datum(f.angefragtAm)}</span>
                    </div>
                    {f.nachweis && <div className="klein muted">{f.nachweis}</div>}
                    {f.entschiedenAm && <div className="klein muted">Entscheidung: {datum(f.entschiedenAm)}</div>}
                    {f.ergebnis === "Ausstehend" && (
                      <form action={`/api/meldungen/${m.id}/freigabe`} method="post" className="formular-inline" style={{ marginTop: 8 }}>
                        <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                        <input type="hidden" name="aktion" value="ergebnis" />
                        <input type="hidden" name="freigabeId" value={f.id} />
                        <div className="feld"><label htmlFor={`erg-${f.id}`}>Ergebnis</label>
                          <select id={`erg-${f.id}`} name="ergebnis">
                            <option value="Genehmigt">Genehmigt</option>
                            <option value="Abgelehnt">Abgelehnt</option>
                            <option value="NichtErreichbar">Nicht erreichbar</option>
                          </select>
                        </div>
                        <div className="feld"><label htmlFor={`nach-${f.id}`}>Nachweis / Bemerkung</label><input id={`nach-${f.id}`} name="nachweis" type="text" placeholder="z. B. Rückruf" /></div>
                        <button type="submit" className="btn-klein">Eintragen</button>
                      </form>
                    )}
                  </div>
                ))}
                <form action={`/api/meldungen/${m.id}/freigabe`} method="post" className="formular-inline" style={{ marginTop: 12 }}>
                  <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                  <div className="feld"><label htmlFor="betrag-fg">Freigabe anfragen (€)</label><input id="betrag-fg" name="betrag" type="number" step="0.01" min="1" defaultValue={m.kosten ?? ""} /></div>
                  <div className="feld"><label htmlFor="nachweis-fg">Notiz</label><input id="nachweis-fg" name="nachweis" type="text" placeholder="Anfrage an Eigentümer" /></div>
                  <button type="submit" className="btn-klein">Anfragen</button>
                </form>
                <p className="grund">{ausstehend.length} ausstehende Anfrage(n). Ab 500 € ist die Genehmigung vor „In Arbeit“ zwingend.</p>
              </section>

              <section className="karte">
                <h2>Antwortentwurf (Bonus · Mensch prüft)</h2>
                {m.antwortEntwurf ? (
                  <form action={`/api/meldungen/${m.id}/antwort`} method="post">
                    <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                    <input type="hidden" name="aktion" value="freigeben" />
                    <div className="feld"><label htmlFor="entwurf">Entwurf bearbeiten und freigeben</label>
                      <textarea id="entwurf" name="text" defaultValue={m.antwortEntwurf} /></div>
                    <button type="submit">Geprüft & als sichtbare Antwort speichern</button>
                  </form>
                ) : (
                  <form action={`/api/meldungen/${m.id}/antwort`} method="post">
                    <input type="hidden" name="zurueck" value={`/meldungen/${m.id}`} />
                    <button type="submit" className="btn-sek">Antwortentwurf vorschlagen</button>
                  </form>
                )}
                <p className="grund">Es wird nichts automatisch versandt; der Entwurf wird erst nach menschlicher Freigabe als Kommentar gespeichert.</p>
              </section>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
