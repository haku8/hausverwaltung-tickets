import Link from "next/link";
import { prisma } from "@/lib/db";
import { verwaltungOderWeiter } from "@/lib/seiten";
import { BadgeDringlichkeit, Flash, datum } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function Posteingang({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  await verwaltungOderWeiter();
  const { ok, fehler } = await searchParams;
  const [nachrichten, meldungen] = await Promise.all([
    prisma.nachricht.findMany({
      orderBy: { eingang: "asc" },
      include: { zuordnungen: { include: { meldung: { select: { id: true, titel: true, status: true, dringlichkeit: true } } } } },
    }),
    prisma.meldung.findMany({ select: { id: true, titel: true, haus: true, status: true }, orderBy: { id: "asc" } }),
  ]);

  return (
    <>
      <h1>Posteingang</h1>
      <p className="untertitel">Jede Originalnachricht bleibt erhalten und zeigt, was daraus geworden ist. Neue Nachrichten im selben JSON-Format können jederzeit dazukommen.</p>
      <Flash ok={ok} fehler={fehler} />

      <section className="karte">
        <h2>Weitere Nachrichten einlesen</h2>
        <p className="klein muted">
          Bereits vorhandene Nachrichten-IDs werden übersprungen; bestehende Meldungen, Status, Kommentare, Kosten und Freigaben bleiben unangetastet.
          Entweder Dateiname im Projektverzeichnis (Standard: <code>nachrichten.json</code>) oder ein JSON-Array direkt einfügen.
        </p>
        <form action="/api/import" method="post">
          <input type="hidden" name="zurueck" value="/posteingang" />
          <div className="feld-reihe">
            <div className="feld"><label htmlFor="datei">Datei (relativ zum Projekt)</label><input id="datei" name="datei" type="text" defaultValue="nachrichten.json" /></div>
            <div className="feld"><label htmlFor="text">oder JSON-Array (leer = Datei lesen)</label><textarea id="text" name="nachrichten" placeholder='[{"id": 15, "kanal": "E-Mail", ...}]' /></div>
          </div>
          <button type="submit">Einlesen</button>
        </form>
      </section>

      <section className="karte">
        <h2>{nachrichten.length} Nachrichten</h2>
        <table>
          <thead>
            <tr><th>ID / Eingang</th><th>Kanal / Absender</th><th>Was daraus geworden ist</th><th>Originaltext & Zuordnung</th></tr>
          </thead>
          <tbody>
            {nachrichten.map((n) => (
              <tr key={n.id}>
                <td><strong>#{n.id}</strong><span className="grund">{datum(n.eingang)}</span></td>
                <td>
                  <strong>{n.kanal}</strong>
                  <span className="grund">{n.von}</span>
                  {n.betreff && <span className="grund">Betreff: {n.betreff}</span>}
                </td>
                <td>
                  <span className={`badge ${n.verarbeitung === "Kein Schaden" ? "b-gering" : "b-normal"}`}>{n.verarbeitung}</span>
                  <div className="klein" style={{ marginTop: 6 }}>{n.zusammenfassung}</div>
                  {n.pruefHinweis && <div className="hinweis klein" style={{ marginTop: 6 }}>{n.pruefHinweis}</div>}
                  <div className="zeile" style={{ marginTop: 6 }}>
                    {n.zuordnungen.map((z) => (
                      <Link key={z.meldungId} href={`/meldungen/${z.meldungId}`}>
                        → #{z.meldungId} {z.meldung.titel} <BadgeDringlichkeit value={z.meldung.dringlichkeit} />
                      </Link>
                    ))}
                  </div>
                </td>
                <td style={{ minWidth: 300 }}>
                  <details>
                    <summary>Originaltext anzeigen</summary>
                    <pre>{n.originaltext}</pre>
                    {n.zuordnungen.length > 0 && (
                      <div className="klein muted">Grund der Zuordnung: {n.zuordnungen.map((z) => z.grund).filter(Boolean).join(" | ")}</div>
                    )}
                  </details>
                  <form action={`/api/nachrichten/${n.id}/zuordnen`} method="post" className="formular-inline" style={{ marginTop: 8 }}>
                    <input type="hidden" name="zurueck" value="/posteingang" />
                    <div className="feld">
                      <label htmlFor={`ziel-${n.id}`}>Manuell zuordnen</label>
                      <select id={`ziel-${n.id}`} name="meldungId">
                        <option value="">Meldung wählen …</option>
                        {meldungen.map((m) => <option key={m.id} value={m.id}>#{m.id} {m.titel} ({m.haus})</option>)}
                      </select>
                    </div>
                    <button type="submit" className="btn-klein">Zuordnen</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
