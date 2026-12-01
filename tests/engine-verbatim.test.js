// js/engine.js doit contenir le code d'origine MOT POUR MOT.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rel, readHtml, loadOriginal, loadExtracted } from "./helpers.js";
import { createEngine, VERBATIM_FUNCTIONS } from "../js/engine.js";

const htmlLines = readHtml().split("\n");
const engLines = readFileSync(rel("js/engine.js"), "utf8").split("\n");

/** Découpe engine.js en blocs { from, to, lines } selon les marqueurs @verbatim. */
function chunks() {
  const out = [];
  let cur = null, ended = false;
  for (const line of engLines) {
    const m = line.match(/^\/\/ @verbatim annales\.html L(\d+)-L(\d+)$/);
    if (m) { cur = { from: +m[1], to: +m[2], lines: [] }; out.push(cur); continue; }
    if (line === "// @end-verbatim") { ended = true; cur = null; continue; }
    if (cur) cur.lines.push(line);
  }
  assert.ok(ended, "marqueur // @end-verbatim manquant");
  return out;
}

test("chaque bloc @verbatim est identique, caractère pour caractère, aux lignes citées de annales.html", () => {
  const cs = chunks();
  assert.ok(cs.length >= 9);
  for (const c of cs) {
    assert.deepEqual(c.lines, htmlLines.slice(c.from - 1, c.to), `bloc L${c.from}-L${c.to}`);
  }
});

test("le moteur ne copie que des lignes du <script> d'origine, sans chevauchement", () => {
  const start = htmlLines.indexOf("<script>") + 1, end = htmlLines.findIndex((l) => l.startsWith("</script>")) + 1;
  let last = 0;
  for (const c of chunks()) {
    assert.ok(c.from > start && c.to < end && c.from <= c.to, `L${c.from}-L${c.to}`);
    assert.ok(c.from > last, "blocs dans l'ordre d'origine, sans chevauchement");
    last = c.to;
  }
  // Les seules lignes exclues entre le premier et le dernier bloc sont celles listées ici.
  const copied = new Set(chunks().flatMap((c) => Array.from({ length: c.to - c.from + 1 }, (_, i) => c.from + i)));
  const skipped = [];
  for (let n = 146; n <= 337; n++) if (!copied.has(n) && htmlLines[n - 1].trim()) skipped.push(n);
  const allowed = [
    147,            // st (état des filtres de l'interface)
    150,            // commentaire « corrections (persistées en localStorage…) »
    151, 155,       // CORR (lecture localStorage) et saveCorr : stockage, passés en paramètre
    184, 185,       // navNb : produit du HTML
    ...Array.from({ length: 217 - 213 + 1 }, (_, i) => 213 + i),   // filtres : éléments DOM
    ...Array.from({ length: 294 - 221 + 1 }, (_, i) => 221 + i),   // baseSet, fill*, fig, card : interface
  ];
  assert.deepEqual(skipped.filter((n) => !allowed.includes(n)), []);
});

test("le texte de chaque fonction du moteur == celui de la fonction d'origine (Function.prototype.toString)", () => {
  const o = loadOriginal();
  const { DATA, ITITLES } = loadExtracted();
  const e = createEngine(DATA, ITITLES, {});
  for (const name of VERBATIM_FUNCTIONS) {
    assert.equal(typeof e[name], "function", name);
    assert.equal(e[name].toString(), o.run(name).toString(), name);
  }
  assert.equal(JSON.stringify(e.TYPES), o.run("JSON.stringify(TYPES)"));
});
