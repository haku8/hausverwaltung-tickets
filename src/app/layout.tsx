import type { Metadata } from "next";
import Link from "next/link";
import { DEMO_MIETER } from "@/lib/access";
import { liesSitzung } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hausverwaltung · Meldungen",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { rolle, mieter } = await liesSitzung();
  return (
    <html lang="de">
      <body>
        <header className="kopf">
          <div className="kopf-innen">
            <Link href={rolle === "verwaltung" ? "/" : "/meldungen"} className="marke">
              Hausverwaltung <span>· Meldungen</span>
            </Link>
            <nav className="nav">
              {rolle === "verwaltung" ? (
                <>
                  <Link href="/">Dashboard</Link>
                  <Link href="/posteingang">Posteingang</Link>
                  <Link href="/meldungen">Meldungen</Link>
                  <Link href="/freigaben">Freigaben</Link>
                </>
              ) : (
                <>
                  <Link href="/meldungen">Meine Meldungen</Link>
                  <Link href="/mieter/neu">Neue Meldung</Link>
                </>
              )}
            </nav>
            <form action="/api/rolle" method="post" className="rollenwechsel">
              <input type="hidden" name="zurueck" value={rolle === "verwaltung" ? "/" : "/meldungen"} />
              <label>
                Rolle
                <select name="rolle" defaultValue={rolle}>
                  <option value="verwaltung">Verwaltung</option>
                  <option value="mieter">Mieter</option>
                </select>
              </label>
              <label>
                Mieter
                <select name="mieter" defaultValue={mieter.name}>
                  {DEMO_MIETER.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
                </select>
              </label>
              <button type="submit" className="btn-klein">Wechseln</button>
            </form>
          </div>
        </header>
        <main className="inhalt">{children}</main>
      </body>
    </html>
  );
}
