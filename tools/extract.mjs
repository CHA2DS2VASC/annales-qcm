#!/usr/bin/env node
// Extrait les données embarquées dans annales.html vers data/, OCTET POUR OCTET.
//
//   node tools/extract.mjs          écrit data/questions.json, data/item-titles.json, data/manifest.json
//   node tools/extract.mjs --check  vérifie que data/ correspond exactement à annales.html (n'écrit rien)
//
// Aucune transformation : le littéral JSON est recopié tel quel (pas de re-sérialisation,
// pas de normalisation des espaces, des accents, des lettres ou des clés). annales.html n'est
// jamais modifié (lecture seule).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCE = "annales.html";
export const TARGETS = [
  { name: "DATA", prefix: "const DATA = ", file: "data/questions.json" },
  { name: "ITITLES", prefix: "const ITITLES = ", file: "data/item-titles.json" },
];
export const MANIFEST = "data/manifest.json";
// Empreintes ÉPINGLÉES dans le code de l'application : c'est elles (et non manifest.json,
// servi à côté des données) que js/data.js utilise pour vérifier l'intégrité.
export const PINS = "js/data-pins.js";
// Fichier rédigé à la main (pas extrait) mais vérifié de la même façon par l'application.
export const EXTRA_PINNED = ["data/known-issues.json"];

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** Renvoie, pour chaque cible, le littéral JSON exact trouvé dans le HTML. */
export function extractLiterals(html) {
  const lines = html.split("\n");
  return TARGETS.map((t) => {
    const idx = lines.map((l, i) => (l.startsWith(t.prefix) ? i : -1)).filter((i) => i >= 0);
    if (idx.length !== 1) throw new Error(`${t.name} : 1 ligne « ${t.prefix}» attendue, ${idx.length} trouvée(s)`);
    const line = lines[idx[0]];
    if (!line.endsWith(";")) throw new Error(`${t.name} : la ligne ${idx[0] + 1} ne se termine pas par « ; »`);
    const literal = line.slice(t.prefix.length, -1);
    JSON.parse(literal); // doit être du JSON valide, sinon on s'arrête
    return { ...t, line: idx[0] + 1, literal };
  });
}

export function buildOutputs(htmlBuf) {
  const lits = extractLiterals(htmlBuf.toString("utf8"));
  const files = {};
  for (const l of lits) files[l.file] = Buffer.from(l.literal, "utf8");
  const manifest = {
    source: SOURCE,
    sourceSha256: sha256(htmlBuf),
    note: "Fichiers générés par tools/extract.mjs. Ne pas modifier à la main.",
    files: Object.fromEntries(lits.map((l) => [l.file, {
      from: `${SOURCE} ligne ${l.line} (${l.prefix.trim()} … ;)`,
      bytes: files[l.file].length,
      sha256: sha256(files[l.file]),
    }])),
  };
  files[MANIFEST] = Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8");
  const pins = {};
  for (const l of lits) pins[l.file] = { bytes: files[l.file].length, sha256: sha256(files[l.file]) };
  for (const rel of EXTRA_PINNED) {
    const buf = readFileSync(path.join(ROOT, rel));
    pins[rel] = { bytes: buf.length, sha256: sha256(buf) };
  }
  files[PINS] = Buffer.from(
    "// Généré par tools/extract.mjs : NE PAS MODIFIER À LA MAIN (npm run extract).\n" +
    "// Empreintes attendues des fichiers de données. Elles font partie du code de l'application :\n" +
    "// la confiance vient du code servi en HTTPS, pas d'un fichier servi à côté des données.\n" +
    "export const DATA_PINS = " + JSON.stringify(pins, null, 2) + ";\n", "utf8");
  return files;
}

function main() {
  const check = process.argv.includes("--check");
  const files = buildOutputs(readFileSync(path.join(ROOT, SOURCE)));
  const diffs = [];
  for (const [rel, buf] of Object.entries(files)) {
    const abs = path.join(ROOT, rel);
    if (check) {
      if (!existsSync(abs) || !readFileSync(abs).equals(buf)) diffs.push(rel);
    } else {
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, buf);
      console.log(`écrit ${rel} (${buf.length} octets)`);
    }
  }
  if (check) {
    if (diffs.length) { console.error("Différences avec annales.html :", diffs.join(", ")); process.exit(1); }
    console.log("OK : data/ est identique à l'extraction de annales.html");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
