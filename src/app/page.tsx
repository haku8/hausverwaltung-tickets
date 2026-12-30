import Link from "next/link";
import { prisma } from "@/lib/db";
import { verwaltungOderWeiter } from "@/lib/seiten";
import { freigabeBlockiert, prioritaet } from "@/lib/domain";
import { BadgeDringlichkeit, BadgeStatus, Flash, datum, naechsterStatus } from "@/lib/ui";

export const dynamic = "force-dynamic";

const JETZT = new Date("2026-12-14T07:30:00");

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  await verwaltungOderWeiter();
  const { ok, fehler } = await searchParams;
  const [meldungen, nachrichten] = await Promise.all([
    prisma.meldung.findMany({ include: { freigaben: true, zuordnungen: true }, orderBy: { id: "asc" } }),
    prisma.nachricht.findMany({ orderBy: { id: "asc" } }),
  ]);

  const offen = meldungen
    .filter((m) => m.status !== "Erledigt")
    .map((m) => ({ m, ...prioritaet(m, JETZT) }))
    .sort((a, b) => b.punkte - a.punkte || a.m.id - b.m.id);

  const blockiert = offen.filter((x) => freigabeBlockiert(x.m).blockiert);
  const ungeprueft = offen.filter((x) => x.m.status === "Neu");
  const hinweisNachrichten = nachrichten.filter((n) => n.pruefHinweis);
  const ohneZuordnung = nachrichten.filter((n) => n.verarbeitung === "Kein Schaden");

  return (
    <>
      <h1>Montag, 14. Dezember 2026 · 07:30 Uhr</h1>
      <p className="untertitel">Was heute zuerst zu tun ist – mit Begründung, nicht nach Lautstärke sortiert.</p>
      <Flash ok={ok} fehler={fehler} />

      <div className="kennzahlen">
        <div className="kennzahl"><strong>{offen.length}</strong><span>offene Meldungen</span></div>
        <div className="kennzahl"><strong>{ungeprueft.length}</strong><span>noch ungeprüft</span></div>
        <div className="kennzahl"><strong>{blockiert.length}</strong><span>warten auf Freigabe</span></div>
        <div className="kennzahl"><strong>{nachrichten.length}</strong><span>Nachrichten erfasst</span></div>
      </div>

      <div className="spalter">
        <section className="karte">
          <h2>1. Was ist heute zuerst zu tun, und warum?</h2>
          {offen.length === 0 && <p className="muted">Alles erledigt.</p>}
          <table>
            <thead><tr><th>#</th><th>Meldung</th><th>Dringlichkeit / Status</th><th>Warum oben?</th></tr></thead>
            <tbody>
              {offen.map(({ m, gruende, punkte }, i) => (
                <tr key={m.id}>
                  <td><strong>{i + 1}</strong></td>
                  <td>
                    <Link href={`/meldungen/${m.id}`} className="zeile-titel">{m.titel}</Link>
                    <span className="grund">{m.haus}{m.wohnung ? ` · ${m.wohnung}` : ""}{m.mieter ? ` · ${m.mieter}` : ""} · {m.zuordnungen.length} Nachricht(en)</span>
                    <span className="grund muted">Priorität {punkte}</span>
                  </td>
                  <td><div className="zeile"><BadgeDringlichkeit value={m.dringlichkeit} /><BadgeStatus value={m.status} /></div></td>
                  <td className="klein">{gruende.map((g) => <div key={g}>• {g}</div>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <aside>
          <section className="karte">
            <h2>2. Wo hängt etwas?</h2>
            {blockiert.length === 0 && <p className="muted">Keine blockierten Aufträge.</p>}
            {blockiert.map(({ m }) => (
              <div key={m.id} className="hinweis">
                <BadgeDringlichkeit value={m.dringlichkeit} /> <Link href={`/meldungen/${m.id}`}><strong>{m.titel}</strong></Link>
                <div className="klein">{freigabeBlockiert(m).grund}</div>
                <div className="klein"><Link href="/freigaben">Zu den Freigaben →</Link></div>
              </div>
            ))}
            <p className="klein muted">
              {ungeprueft.length} automatisch eingelesene Meldungen warten auf die Prüfung durch die Verwaltung.
              Das System hat keinen Status über „Neu“ hinaus gesetzt und nichts nach außen gesendet.
            </p>
          </section>

          <section className="karte">
            <h2>3. Nachrichten, die kein Ticket sind</h2>
            <p className="klein muted">Nichts geht verloren; jede bleibt im <Link href="/posteingang">Posteingang</Link> sichtbar und zuordenbar.</p>
            {ohneZuordnung.map((n) => (
              <div key={n.id} className="klein" style={{ marginBottom: 10 }}>
                <strong>#{n.id} {n.betreff ?? n.kanal}</strong> – {n.zusammenfassung}
                {n.pruefHinweis && <div className="hinweis" style={{ margin: "4px 0" }}>{n.pruefHinweis}</div>}
              </div>
            ))}
            {hinweisNachrichten.length > 0 && (
              <p className="klein muted">{hinweisNachrichten.length} Nachrichten tragen einen Prüfhinweis (unvollständige Angaben, Fristen, Betrugsverdacht).</p>
            )}
          </section>
        </aside>
      </div>

      <section className="karte">
        <h2>Schnellzugriff: nächster Schritt</h2>
        <div className="zeile">
          {offen.slice(0, 4).map(({ m }) => {
            const ziel = naechsterStatus(m.status);
            return ziel ? (
              <Link key={m.id} className="btn btn-sek" href={`/meldungen/${m.id}`}>
                {m.titel} → {ziel === "Geprueft" ? "Geprüft" : ziel}
              </Link>
            ) : null;
          })}
        </div>
        <p className="grund">Der Statuswechsel selbst erfolgt erst auf der Detailseite nach Prüfung.</p>
      </section>
    </>
  );
}
