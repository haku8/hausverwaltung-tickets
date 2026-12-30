import Link from "next/link";
import { prisma } from "@/lib/db";
import { liesSitzung } from "@/lib/session";
import { darfMeldungSehen } from "@/lib/access";
import { DRINGLICHKEITEN, STATUS_FOLGE } from "@/lib/domain";
import { BadgeDringlichkeit, BadgeStatus, Flash, datum } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function MeldungenListe({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; dringlichkeit?: string; haus?: string; q?: string; ok?: string; fehler?: string }>;
}) {
  const sitzung = await liesSitzung();
  const filter = await searchParams;
  const alle = await prisma.meldung.findMany({
    include: { zuordnungen: true, kommentare: true },
    orderBy: { id: "asc" },
  });
  const sichtbar = alle.filter((m) => darfMeldungSehen(sitzung.rolle, m, sitzung.mieter));
  const haeuser = [...new Set(sichtbar.map((m) => m.haus))].sort();

  const gefiltert = sichtbar.filter((m) => {
    if (filter.status && m.status !== filter.status) return false;
    if (filter.dringlichkeit && m.dringlichkeit !== filter.dringlichkeit) return false;
    if (filter.haus && m.haus !== filter.haus) return false;
    if (filter.q && !`${m.titel} ${m.beschreibung} ${m.mieter ?? ""} ${m.haus}`.toLowerCase().includes(filter.q.toLowerCase())) return false;
    return true;
  });

  return (
    <>
      <div className="zeile" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>{sitzung.rolle === "verwaltung" ? "Alle Meldungen" : "Meine Meldungen"}</h1>
          <p className="untertitel">
            {gefiltert.length} von {sichtbar.length} Meldungen
            {sitzung.rolle === "mieter" && ` · angemeldet als ${sitzung.mieter.name}`}
          </p>
        </div>
        <Link href="/mieter/neu" className="btn">Neue Meldung</Link>
      </div>
      <Flash ok={filter.ok} fehler={filter.fehler} />

      <section className="karte">
        <form method="get" action="/meldungen" className="formular-inline">
          <div className="feld"><label htmlFor="q">Suche</label><input id="q" name="q" type="text" defaultValue={filter.q ?? ""} placeholder="Titel, Ort, Mieter" /></div>
          <div className="feld"><label htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={filter.status ?? ""}>
              <option value="">Alle</option>
              {STATUS_FOLGE.map((s) => <option key={s} value={s}>{s === "Geprueft" ? "Geprüft" : s === "InArbeit" ? "In Arbeit" : s}</option>)}
            </select>
          </div>
          <div className="feld"><label htmlFor="dringlichkeit">Dringlichkeit</label>
            <select id="dringlichkeit" name="dringlichkeit" defaultValue={filter.dringlichkeit ?? ""}>
              <option value="">Alle</option>
              {DRINGLICHKEITEN.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div className="feld"><label htmlFor="haus">Haus</label>
            <select id="haus" name="haus" defaultValue={filter.haus ?? ""}>
              <option value="">Alle</option>
              {haeuser.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          <button type="submit">Filtern</button>
          <Link href="/meldungen" className="btn btn-sek">Zurücksetzen</Link>
        </form>
      </section>

      <section className="karte">
        <table>
          <thead><tr><th>#</th><th>Titel</th><th>Dringlichkeit</th><th>Status</th><th>Haus / Mieter</th><th>Erstellt</th><th>Verlauf</th></tr></thead>
          <tbody>
            {gefiltert.map((m) => (
              <tr key={m.id}>
                <td>{m.id}</td>
                <td><Link href={`/meldungen/${m.id}`} className="zeile-titel">{m.titel}</Link><span className="grund">{m.kategorie}</span></td>
                <td><BadgeDringlichkeit value={m.dringlichkeit} /></td>
                <td><BadgeStatus value={m.status} /></td>
                <td>{m.haus}{m.wohnung ? ` · ${m.wohnung}` : ""}<span className="grund">{m.mieter ?? "–"}</span></td>
                <td className="klein">{datum(m.erstellungsdatum)}</td>
                <td className="klein muted">{m.kommentare.length} Einträge · {m.zuordnungen.length} Nachr.</td>
              </tr>
            ))}
            {gefiltert.length === 0 && <tr><td colSpan={7} className="muted">Keine Meldungen für diese Filter.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
