// L'extraction doit être EXACTE : mêmes octets, même valeur JavaScript, même contenu champ par champ.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractLiterals } from "../tools/extract.mjs";
import { readHtml, rel, evalLiteralAsJs, loadExtracted, loadOriginal, did } from "./helpers.js";

const lits = Object.fromEntries(extractLiterals(readHtml()).map((l) => [l.name, l]));
const ext = loadExtracted();

test("octets identiques : data/questions.json == littéral DATA de annales.html", () => {
  assert.ok(readFileSync(rel("data/questions.json")).equals(Buffer.from(lits.DATA.literal, "utf8")));
});

test("octets identiques : data/item-titles.json == littéral ITITLES de annales.html", () => {
  assert.ok(readFileSync(rel("data/item-titles.json")).equals(Buffer.from(lits.ITITLES.literal, "utf8")));
});

test("valeur identique : évaluation JavaScript du littéral d'origine == JSON.parse du fichier extrait", () => {
  for (const [name, file] of [["DATA", "questions.json"], ["ITITLES", "item-titles.json"]]) {
    const asJs = evalLiteralAsJs(lits[name].literal);
    const viaJs = JSON.stringify(asJs);
    const viaJson = JSON.stringify(JSON.parse(readFileSync(rel("data/" + file), "utf8")));
    assert.equal(viaJs, viaJson, name);
  }
  assert.equal(lits.DATA.literal.includes("__proto__"), false, "clé __proto__ : sémantique JS != JSON");
});

test("valeur identique aux données réellement utilisées par l'application d'origine (après chargement)", () => {
  const o = loadOriginal();
  // L'original ajoute _i et _gk en mémoire : on les retire pour comparer le contenu.
  const runtime = JSON.parse(o.run(`JSON.stringify(DATA,(k,v)=>(k==="_i"||k==="_gk")?undefined:v)`));
  assert.equal(runtime.length, ext.DATA.length);
  runtime.forEach((d, i) => assert.equal(JSON.stringify(d), JSON.stringify(ext.DATA[i]), did(d)));
  assert.equal(o.run("JSON.stringify(ITITLES)"), JSON.stringify(ext.ITITLES));
});

test("champ par champ : énoncés, propositions, clés, justifications, commentaires, métadonnées", () => {
  const orig = evalLiteralAsJs(lits.DATA.literal);
  assert.equal(orig.length, ext.DATA.length);
  const DFIELDS = ["corpus", "serie", "ep", "type", "num", "mats", "items", "enonce", "dimages"];
  const QFIELDS = ["num", "format", "enonce", "images", "props", "sol", "soltext", "snote"];
  let nq = 0;
  orig.forEach((od, i) => {
    const ed = ext.DATA[i], id = did(od);
    assert.deepEqual(Object.keys(ed), Object.keys(od), id + " ordre des clés");
    for (const f of DFIELDS) assert.equal(JSON.stringify(ed[f]), JSON.stringify(od[f]), `${id} .${f}`);
    assert.equal(ed.questions.length, od.questions.length, id);
    od.questions.forEach((oq, j) => {
      const eq = ed.questions[j]; nq++;
      assert.deepEqual(Object.keys(eq), Object.keys(oq), `${id}#${oq.num} ordre des clés`);
      for (const f of QFIELDS) assert.equal(JSON.stringify(eq[f]), JSON.stringify(oq[f]), `${id}#${oq.num} .${f}`);
    });
  });
  assert.equal(nq, 3186);
});

test("ITITLES : même ordre et même texte pour les 367 items", () => {
  const orig = evalLiteralAsJs(lits.ITITLES.literal);
  assert.deepEqual(Object.keys(ext.ITITLES), Object.keys(orig));
  for (const k of Object.keys(orig)) assert.equal(ext.ITITLES[k], orig[k], "item " + k);
});
