import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { importiereNachrichten } from "../src/lib/import";
import type { RohrNachricht } from "../src/lib/ingest";

async function main() {
  const datei = process.argv[2] ?? path.join(process.cwd(), "nachrichten.json");
  const roh = JSON.parse(fs.readFileSync(datei, "utf8")) as RohrNachricht[];
  if (!Array.isArray(roh)) throw new Error("Erwartet ein JSON-Array mit Nachrichten.");
  const ergebnis = await importiereNachrichten(roh);
  console.log(`Datei: ${datei}`);
  console.log(`Gelesen: ${ergebnis.gelesen}, neu: ${ergebnis.neu}, übersprungen: ${ergebnis.uebersprungen}`);
  console.log(`Neue Meldungen: ${ergebnis.meldungenNeu}, zugeordnet: ${ergebnis.zugeordnet}, kein Schaden: ${ergebnis.keinSchaden}`);
  for (const h of ergebnis.hinweise) console.log(`Hinweis: ${h}`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
