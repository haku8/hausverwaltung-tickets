import Link from "next/link";
import { liesSitzung } from "@/lib/session";
import { Flash } from "@/lib/ui";

export const dynamic = "force-dynamic";

export default async function NeueMeldung({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const { mieter } = await liesSitzung();
  const { ok, fehler } = await searchParams;

  return (
    <>
      <p className="klein"><Link href="/meldungen">← Zurück zu meinen Meldungen</Link></p>
      <h1>Neue Meldung</h1>
      <p className="untertitel">Sie melden als <strong>{mieter.name}</strong>. Die Meldung startet im Status „Neu“ und wird von der Verwaltung geprüft.</p>
      <Flash ok={ok} fehler={fehler} />
      <section className="karte" style={{ maxWidth: 720 }}>
        <form action="/api/meldungen" method="post">
          <input type="hidden" name="zurueck" value="/mieter/neu" />
          <div className="feld"><label htmlFor="titel">Titel</label><input id="titel" name="titel" type="text" required placeholder="z. B. Heizung im Schlafzimmer kalt" /></div>
          <div className="feld"><label htmlFor="beschreibung">Beschreibung</label><textarea id="beschreibung" name="beschreibung" required placeholder="Was ist passiert, seit wann, wo genau?" /></div>
          <div className="feld-reihe">
            <div className="feld"><label htmlFor="haus">Haus</label>
              <select id="haus" name="haus" required>
                <option value="Lindenstr. 4">Lindenstr. 4</option>
                <option value="Am Markt 12">Am Markt 12</option>
                <option value="Gartenweg 7">Gartenweg 7</option>
              </select>
            </div>
            <div className="feld"><label htmlFor="wohnung">Wohnung (optional)</label><input id="wohnung" name="wohnung" type="text" placeholder="z. B. 2. OG rechts" /></div>
            <div className="feld"><label htmlFor="kategorie">Kategorie</label>
              <select id="kategorie" name="kategorie">
                <option>Wasser</option><option>Heizung</option><option>Elektrik</option><option>Gas</option>
                <option>Hausflur</option><option>Türen und Schlüssel</option><option>Nebenkosten</option><option>Sonstiges</option>
              </select>
            </div>
          </div>
          <button type="submit">Meldung absenden</button>
        </form>
      </section>
    </>
  );
}
