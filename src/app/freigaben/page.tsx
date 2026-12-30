import Link from "next/link";
import { prisma } from "@/lib/db";
import { verwaltungOderWeiter } from "@/lib/seiten";
import { formatEuro } from "@/lib/domain";
import { BadgeDringlichkeit, BadgeStatus, Flash, datum } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function Freigaben({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  await verwaltungOderWeiter();
  const { ok, fehler } = await searchParams;
  const [freigaben, eigentuemer] = await Promise.all([
    prisma.freigabe.findMany({ include: { meldung: true }, orderBy: [{ ergebnis: "asc" }, { angefragtAm: "asc" }] }),
    prisma.eigentuemer.findMany({ orderBy: { haus: "asc" } }),
  ]);

  const ausstehend = freigaben.filter((f) => f.ergebnis === "Ausstehend");
  const entschieden = freigaben.filter((f) => f.ergebnis !== "Ausstehend");

  return (
    <>
      <h1>Freigaben</h1>
      <p className="untertitel">Worauf warten wir bei welchem Eigentümer? Aufträge über 500 € gehen erst nach Genehmigung in Arbeit.</p>
      <Flash ok={ok} fehler={fehler} />

      <section className="karte">
        <h2>Eigentümer laut Akte</h2>
        <table>
          <thead><tr><th>Haus</th><th>Eigentümer</th><th>Kontakt</th><th>Ausstehend</th></tr></thead>
          <tbody>
            {eigentuemer.map((e) => (
              <tr key={e.haus}>
                <td>{e.haus}</td><td>{e.name}</td><td>{e.kontakt}</td>
                <td>{ausstehend.filter((f) => f.meldung.haus === e.haus).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="karte">
        <h2>Ausstehend ({ausstehend.length})</h2>
        {ausstehend.length === 0 && <p className="muted">Keine offenen Freigaben.</p>}
        <table>
          <thead><tr><th>Meldung</th><th>Eigentümer / Haus</th><th>Betrag</th><th>Angefragt</th><th>Ergebnis eintragen</th></tr></thead>
          <tbody>
            {ausstehend.map((f) => (
              <tr key={f.id}>
                <td><Link href={`/meldungen/${f.meldungId}`} className="zeile-titel">#{f.meldungId} {f.meldung.titel}</Link>
                  <div className="zeile" style={{ marginTop: 4 }}><BadgeDringlichkeit value={f.meldung.dringlichkeit} /><BadgeStatus value={f.meldung.status} /></div>
                  {f.nachweis && <div className="grund">{f.nachweis}</div>}
                </td>
                <td>{f.eigentuemer}<span className="grund">{f.meldung.haus}</span></td>
                <td><strong>{formatEuro(f.betrag)}</strong></td>
                <td className="klein">{datum(f.angefragtAm)}</td>
                <td>
                  <form action={`/api/meldungen/${f.meldungId}/freigabe`} method="post" className="formular-inline">
                    <input type="hidden" name="zurueck" value="/freigaben" />
                    <input type="hidden" name="aktion" value="ergebnis" />
                    <input type="hidden" name="freigabeId" value={f.id} />
                    <div className="feld"><label htmlFor={`f-erg-${f.id}`}>Ergebnis</label>
                      <select id={`f-erg-${f.id}`} name="ergebnis">
                        <option value="Genehmigt">Genehmigt</option>
                        <option value="Abgelehnt">Abgelehnt</option>
                        <option value="NichtErreichbar">Nicht erreichbar</option>
                      </select>
                    </div>
                    <div className="feld"><label htmlFor={`f-nach-${f.id}`}>Nachweis</label><input id={`f-nach-${f.id}`} name="nachweis" type="text" placeholder="Rückruf / E-Mail" /></div>
                    <button type="submit" className="btn-klein">Eintragen</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="karte">
        <h2>Entscheidungen ({entschieden.length})</h2>
        {entschieden.length === 0 && <p className="muted">Noch keine Entscheidungen.</p>}
        {entschieden.length > 0 && <table>
          <thead><tr><th>Meldung</th><th>Eigentümer</th><th>Betrag</th><th>Ergebnis</th><th>Zeitpunkt</th><th>Nachweis</th></tr></thead>
          <tbody>
            {entschieden.map((f) => (
              <tr key={f.id}>
                <td><Link href={`/meldungen/${f.meldungId}`}>#{f.meldungId} {f.meldung.titel}</Link></td>
                <td>{f.eigentuemer}</td><td>{formatEuro(f.betrag)}</td><td>{f.ergebnis}</td>
                <td className="klein">{f.entschiedenAm ? datum(f.entschiedenAm) : "–"}</td><td className="klein">{f.nachweis ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>}
        <p className="grund">Manuell weitere Freigabe anfragen: auf der jeweiligen <Link href="/meldungen">Meldungs-Detailseite</Link>.</p>
      </section>
    </>
  );
}
