// U2 : la liste des problèmes connus est exacte, complète et cohérente avec la doc et le Milestone 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rel, readJson, did } from "../helpers.js";

const K = readJson("data/known-issues.json");
const DATA = readJson("data/questions.json");
const ITITLES = readJson("data/item-titles.json");
const doc = readFileSync(rel("docs/unresolved-issues.md"), "utf8");
const dossiers = new Set(DATA.map(did));
const questions = new Set(DATA.flatMap((d) => d.questions.map((q) => did(d) + "#" + q.num)));
const targets = (id) => K.issues.filter((x) => x.id === id).map((x) => x.target);

test("U2 chaque entrée vise un dossier, une question ou un item existant", () => {
  for (const x of K.issues) {
    const ok = x.target.startsWith("item:") ? x.target.slice(5) in ITITLES
      : x.target.includes("#") ? questions.has(x.target) : dossiers.has(x.target);
    assert.ok(ok, `${x.id} → ${x.target}`);
  }
});

test("U2 champs, catégories et drapeau d'affichage valides", () => {
  const cats = Object.keys(K.categories);
  assert.deepEqual(cats.sort(), ["caracteres", "contenu", "export", "format", "image", "metadonnees", "ordre"]);
  for (const x of K.issues) {
    assert.match(x.id, /^D\d+$/);
    assert.ok(cats.includes(x.category), x.id);
    assert.equal(typeof x.show, "boolean");
    assert.ok(typeof x.note === "string" && x.note.length > 10);
  }
});

test("U2 chaque identifiant D… figure dans docs/unresolved-issues.md, avec le bon nombre", () => {
  const counts = {};
  K.issues.forEach((x) => (counts[x.id] = (counts[x.id] || 0) + 1));
  for (const [id, n] of Object.entries(counts)) {
    assert.ok(doc.includes(`| ${id} |`), id + " absent du tableau");
    assert.ok(doc.includes(`${id} ${n}`), `${id} : ${n} entrées, non reporté dans le récapitulatif`);
  }
  assert.ok(doc.includes(`(${K.issues.length} entries`));
});

test("U2 concordance avec les anomalies figées au Milestone 1 (listes écrites à la main)", () => {
  assert.deepEqual(targets("D4"), ["CCB Paris Nat. 2026|P1|QI|30#1"]);
  assert.deepEqual(targets("D5"), ["CCB Paris Nat. 2026|P1|DP|2#6", "CCB Paris Nat. 2026|P1|QI|57#1",
    "CCB Paris Nat. 2026|P2|QI|25#1", "CCB Paris Nat. 2026|P3|QI|29#1"]);
  assert.deepEqual(targets("D6"), ["EDN 2025|P2|DP|39#1", "EDN 2025|R1|DP|37#1"]);
  assert.deepEqual(targets("D12"), ["CCB Paris Déc. 2025|P2|QI|21#1", "CCB Paris Avr. 2026|P1|DP|11#2", "CCB Paris Avr. 2026|P2|DP|3#1"]);
  assert.equal(targets("D7").length, 13);
  assert.deepEqual(targets("D2").map((t) => t.split("#")[0]), ["ECN 2024|P1|QI|41", "EDN 2025|P3|QI|20",
    "CCB Paris Nat. 2026|P1|QI|36", "CCB Paris Nat. 2026|P3|QI|56"]);
  assert.deepEqual(targets("D1").map((t) => t.split("#")[0]).sort(), [
    "CCB Paris Avr. 2026|P1|QI|22", "CCB Paris Avr. 2026|P2|QI|5", "CCB Paris Avr. 2026|P2|KFP|3",
    "CCB Paris Avr. 2026|P2|QI|25", "CCB Paris Avr. 2026|P2|QI|37", "CCB Paris Avr. 2026|P2|QI|58",
    "CCB Paris Avr. 2026|P3|QI|9", "CCB Paris Avr. 2026|P3|DP|4", "CCB Paris Avr. 2026|P3|DP|12"].sort());
  assert.equal(new Set(K.issues.filter((x) => x.id === "D10").map((x) => x.target)).size, 166);
  assert.equal(targets("D13").length, 24);
  assert.equal(targets("D16").length, 8);
});

test("U2 seules les entrées sans effet sur la réponse sont masquées", () => {
  const hiddenIds = new Set(K.issues.filter((x) => !x.show).map((x) => x.id));
  assert.deepEqual([...hiddenIds].sort(), ["D10", "D13", "D17", "D3", "D8", "D9"].sort());
  for (const id of ["D1", "D2", "D4", "D5", "D6", "D7", "D12", "D16"]) {
    assert.ok(K.issues.filter((x) => x.id === id).every((x) => x.show), id);
  }
});
