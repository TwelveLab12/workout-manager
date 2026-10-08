// Convertit un export de l'ancienne application en sauvegarde du format actuel (importable via
// `parseBackup`). Usage : node scripts/convert-legacy.mjs <export.json> <sortie.json> [--last N]
// `--last N` ne garde que les N séances les plus récentes (jeu de démo léger).
// Sortie compacte : le fichier est servi tel quel par l'app (public/demo.json).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { convertLegacyExport } from "../src/lib/import-export/legacy-v3.ts";

const [input, output, ...flags] = process.argv.slice(2);
if (!input || !output) {
  console.error("Usage : node scripts/convert-legacy.mjs <export.json> <sortie.json> [--last N]");
  process.exit(1);
}
const last = flags[0] === "--last" ? Number(flags[1]) : undefined;

// UUID v5 maison (SHA-1 d'une clé) : stable d'une exécution à l'autre.
function makeId(key) {
  const h = createHash("sha1").update(`workout-manager-legacy-v3:${key}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const { workouts, skipped } = convertLegacyExport(JSON.parse(readFileSync(input, "utf8")), makeId);
workouts.sort((a, b) => a.date.localeCompare(b.date));
const kept = last ? workouts.slice(-last) : workouts;
// Enveloppe de `exportBackup` (backup.ts, alias `@/` non résolu par Node) ; un test de
// `legacy-v3.test.ts` vérifie que la sortie reste lisible par `parseBackup`.
const backup = {
  app: "workout-manager",
  schemaVersion: 1,
  exportedAt: new Date().toISOString(),
  workouts: kept,
};
writeFileSync(output, JSON.stringify(backup));
console.log(`${kept.length} séances écrites dans ${output} (${skipped.length} ignorées).`);
for (const line of skipped) console.log(`  - ${line}`);
