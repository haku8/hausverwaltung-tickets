import fs from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { importiereNachrichten } from "../src/lib/import";
import { EIGENTUEMER } from "../src/lib/stammdaten";
import type { RohrNachricht } from "../src/lib/ingest";

async function main() {
  for (const e of EIGENTUEMER) {
    await prisma.eigentuemer.upsert({ where: { haus: e.haus }, update: e, create: e });
  }

  const datei = process.argv[2] ?? path.join(process.cwd(), "nachrichten.json");
  if (!fs.existsSync(datei)) {
    console.log(`Keine Nachrichtendatei gefunden (${datei}) – nur Stammdaten angelegt.`);
    return;
  }
  const roh = JSON.parse(fs.readFileSync(datei, "utf8")) as RohrNachricht[];
  const ergebnis = await importiereNachrichten(roh);
  console.log("Import:", JSON.stringify(ergebnis, null, 2));
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
