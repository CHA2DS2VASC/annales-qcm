// Comptes, unicité, schéma, clés de correction et anomalies connues des données extraites.
// Les valeurs attendues viennent de l'audit (Phase 0) : toute variation doit être expliquée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadExtracted, rel, did } from "./helpers.js";

const { DATA, ITITLES } = loadExtracted();
const Q = DATA.flatMap((d) => d.questions.map((q) => ({ d, q, id: did(d) + "#" + q.num })));
const count = (arr, key) => arr.reduce((m, x) => { const k = key(x); m[k] = (m[k] || 0) + 1; return m; }, {});
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

test("totaux : 1 708 dossiers, 3 186 questions", () => {
  assert.equal(DATA.length, 1708);
  assert.equal(Q.length, 3186);
});

test("totaux par corpus (identiques au README : 994/1836 et 714/1350)", () => {
  assert.deepEqual(sorted(count(DATA, (d) => d.corpus)), { ccb: 714, off: 994 });
  assert.deepEqual(sorted(count(Q, (x) => x.d.corpus)), { ccb: 1350, off: 1836 });
});

test("répartition par type de dossier", () => {
  assert.deepEqual(sorted(count(DATA, (d) => d.corpus + ":" + d.type)), {
    "ccb:DP": 134, "ccb:KFP": 16, "ccb:LCA": 8, "ccb:QI": 551, "ccb:TCS": 5,
    "off:DP": 196, "off:KFP": 73, "off:QI": 717, "off:TCS": 8,
  });
});

test("répartition par format de question", () => {
  assert.deepEqual(sorted(count(Q, (x) => x.d.corpus + ":" + x.q.format)), {
    "ccb:QRM": 716, "ccb:QROC": 131, "ccb:QRP": 168, "ccb:QRPL": 32, "ccb:QRU": 270, "ccb:QTCS": 15, "ccb:QZONE": 18,
    "off:QRM": 701, "off:QROC": 284, "off:QRP": 360, "off:QRU": 433, "off:TCS": 26, "off:ZAP": 32,
  });
});

test("répartition par annale et épreuve (dossiers)", () => {
  assert.deepEqual(sorted(count(DATA, (d) => d.serie + " · " + d.ep)), sorted({
    "CCB Paris Avr. 2025 · LCA": 2, "CCB Paris Avr. 2025 · P1": 53, "CCB Paris Avr. 2025 · P2": 45, "CCB Paris Avr. 2025 · P3": 42,
    "CCB Paris Avr. 2026 · LCA": 2, "CCB Paris Avr. 2026 · P1": 67, "CCB Paris Avr. 2026 · P2": 75, "CCB Paris Avr. 2026 · P3": 28,
    "CCB Paris Déc. 2025 · LCA": 2, "CCB Paris Déc. 2025 · P1": 71, "CCB Paris Déc. 2025 · P2": 64, "CCB Paris Déc. 2025 · P3": 42,
    "CCB Paris Nat. 2026 · P1": 74, "CCB Paris Nat. 2026 · P2": 74, "CCB Paris Nat. 2026 · P3": 71, "CCB Paris Nat. 2026 · P4": 2,
    "ECN 2023 · U1": 70, "ECN 2023 · U2": 54, "ECN 2023 · U3": 50,
    "ECN 2024 · P1": 63, "ECN 2024 · P2": 56, "ECN 2024 · P3": 58,
    "ECN blanc avril · AM": 37, "ECN blanc avril · PM": 53, "ECN blanc mars · U1": 64, "ECN blanc mars · U2": 43,
    "EDN 2023 · P1": 58, "EDN 2023 · P2": 48, "EDN 2023 · P3": 50,
    "EDN 2024 · P1": 48, "EDN 2024 · P2": 58, "EDN 2024 · P3": 44,
    "EDN 2025 · P2": 44, "EDN 2025 · P3": 41, "EDN 2025 · R1": 55,
  }));
});

test("identifiants uniques : dossier (serie|ep|type|num) et question (dossier#num)", () => {
  assert.equal(new Set(DATA.map(did)).size, 1708);
  assert.equal(new Set(Q.map((x) => x.id)).size, 3186);
});

test("numérotation des questions : commence à 1, sans trou, dans chaque dossier", () => {
  for (const d of DATA) assert.deepEqual(d.questions.map((q) => q.num), d.questions.map((_, i) => i + 1), did(d));
  for (const d of DATA) if (d.type === "QI") assert.equal(d.questions.length, 1, did(d));
});

test("schéma des dossiers", () => {
  const KEYS = ["serie", "ep", "type", "num", "corpus", "mats", "items", "enonce", "dimages", "questions"];
  for (const d of DATA) {
    const id = did(d);
    assert.deepEqual(Object.keys(d), KEYS, id);
    assert.ok(["off", "ccb"].includes(d.corpus), id);
    assert.ok(typeof d.serie === "string" && d.serie && typeof d.ep === "string" && d.ep, id);
    assert.ok(["DP", "KFP", "QI", "TCS", "LCA"].includes(d.type), id);
    assert.ok(Number.isInteger(d.num) && d.num > 0, id);
    assert.ok(Array.isArray(d.mats) && d.mats.every((m) => typeof m === "string" && m), id);
    assert.ok(Array.isArray(d.items) && d.items.every((n) => Number.isInteger(n) && n >= 1 && n <= 367), id);
    assert.equal(typeof d.enonce, "string", id);
    assert.ok(Array.isArray(d.dimages) && d.dimages.every((s) => typeof s === "string"), id);
    assert.ok(Array.isArray(d.questions) && d.questions.length > 0, id);
  }
});

test("schéma des questions et cohérence des clés de correction", () => {
  const FORMATS = ["QRU", "QRM", "QRP", "QRPL", "QROC", "ZAP", "QZONE", "TCS", "QTCS"];
  const ALLOWED = ["num", "format", "enonce", "props", "images", "sol", "soltext", "snote"];
  for (const { d, q, id } of Q) {
    assert.ok(Object.keys(q).every((k) => ALLOWED.includes(k)), id + " clé inconnue");
    assert.ok(FORMATS.includes(q.format), id + " format " + q.format);
    assert.ok(typeof q.enonce === "string" && q.enonce.length > 0, id);
    assert.ok(Array.isArray(q.images) && q.images.every((s) => typeof s === "string"), id);
    assert.ok(Array.isArray(q.props), id);
    for (const p of q.props) assert.ok((p.length === 2 || p.length === 3) && p.every((s) => typeof s === "string"), id);
    const letters = q.props.map((p) => p[0]);
    assert.equal(new Set(letters).size, letters.length, id + " lettres en double");
    assert.ok(letters.every((l) => /^[A-Z]$/.test(l)), id);
    if (d.corpus === "ccb") {
      assert.ok(Array.isArray(q.sol), id + " : corrigé CCB manquant");
      assert.ok(q.sol.every((l) => letters.includes(l)), id + " : lettre du corrigé absente des propositions");
      assert.equal(new Set(q.sol).size, q.sol.length, id);
      if (q.props.length) assert.ok(q.sol.length > 0, id + " : QCM CCB sans bonne réponse");
      else assert.equal(q.sol.length, 0, id);
    } else {
      assert.ok(!("sol" in q) && !("soltext" in q) && !("snote" in q), id + " : les annales n'ont pas de corrigé");
      assert.ok(q.props.every((p) => p.length === 2), id + " : justification inattendue hors CCB");
    }
    if ("soltext" in q) assert.ok(typeof q.soltext === "string" && q.soltext.trim(), id);
    if ("snote" in q) assert.ok(typeof q.snote === "string" && q.snote.trim(), id);
    if (["QRU"].includes(q.format) && q.sol) assert.equal(q.sol.length, 1, id + " : QRU à plusieurs réponses");
  }
});

test("volumes des corrigés, justifications et commentaires", () => {
  assert.equal(Q.filter((x) => "sol" in x.q).length, 1350);
  assert.equal(Q.filter((x) => "soltext" in x.q).length, 131);
  assert.equal(Q.filter((x) => "snote" in x.q).length, 408);
  assert.equal(Q.flatMap((x) => x.q.props).filter((p) => p.length === 3).length, 691);
  assert.equal(Q.filter((x) => x.q.props.length === 0).length, 467);
  // taille des clés CCB par format
  assert.deepEqual(sorted(count(Q.filter((x) => x.q.sol), (x) => x.q.format + ":" + x.q.sol.length)), sorted({
    "QRM:1": 75, "QRM:2": 236, "QRM:3": 273, "QRM:4": 110, "QRM:5": 21, "QRM:6": 1, "QROC:0": 131,
    "QRP:1": 3, "QRP:2": 80, "QRP:3": 74, "QRP:4": 6, "QRP:5": 5,
    "QRPL:1": 1, "QRPL:2": 2, "QRPL:3": 5, "QRPL:4": 7, "QRPL:5": 16, "QRPL:6": 1,
    "QRU:1": 270, "QTCS:2": 10, "QTCS:3": 5, "QZONE:0": 18,
  }));
});

test("matières et items EDN", () => {
  assert.equal(new Set(DATA.flatMap((d) => d.mats)).size, 30);
  assert.equal(Object.keys(ITITLES).length, 367);
  assert.deepEqual(Object.keys(ITITLES), Array.from({ length: 367 }, (_, i) => String(i + 1)));
  const used = new Set(DATA.flatMap((d) => d.items));
  assert.equal(used.size, 311);
  for (const n of used) assert.ok(ITITLES[n], "item sans titre : " + n);
});

// ---- Anomalies connues : conservées TELLES QUELLES (documentées dans docs/milestone-1-report.md).
// Ces tests échouent si quelqu'un les « corrige » sans décision explicite.
test("anomalie conservée : 166 dossiers sans item, 7 sans matière", () => {
  assert.equal(DATA.filter((d) => !d.items.length).length, 166);
  assert.deepEqual(DATA.filter((d) => !d.mats.length).map(did), [
    "CCB Paris Déc. 2025|LCA|LCA|1", "CCB Paris Déc. 2025|LCA|LCA|2",
    "CCB Paris Avr. 2026|LCA|LCA|1", "CCB Paris Avr. 2026|LCA|LCA|2",
    "CCB Paris Nat. 2026|P1|QI|10", "CCB Paris Nat. 2026|P4|LCA|1", "CCB Paris Nat. 2026|P4|LCA|2",
  ]);
});

test("anomalie conservée : README annonce 31 spécialités, les données en contiennent 30", () => {
  assert.ok(readFileSync(rel("README.md"), "utf8").includes("31 spécialités"));
  assert.equal(new Set(DATA.flatMap((d) => d.mats)).size, 30);
});

test("anomalie conservée : lettres de propositions dans le désordre (4 questions)", () => {
  const bad = Q.filter((x) => x.q.props.map((p) => p[0]).join("") !== "ABCDEFGHIJKLMNOP".slice(0, x.q.props.length));
  assert.deepEqual(bad.map((x) => x.id + "=" + x.q.props.map((p) => p[0]).join("")), [
    "CCB Paris Nat. 2026|P1|DP|2#6=CBADEF", "CCB Paris Nat. 2026|P1|QI|57#1=BACDE",
    "CCB Paris Nat. 2026|P2|QI|25#1=EABCD", "CCB Paris Nat. 2026|P3|QI|29#1=BACDE",
  ]);
});

test("anomalie conservée : propositions au texte vide (QI 30, CCB Nat. 2026 P1)", () => {
  const bad = Q.filter((x) => x.q.props.some((p) => !p[1].trim()));
  assert.deepEqual(bad.map((x) => x.id), ["CCB Paris Nat. 2026|P1|QI|30#1"]);
  assert.ok(bad[0].q.props.every((p) => p[1] === ""));
});

test("anomalie conservée : caractères invisibles (35 NUL, 1 espace de largeur nulle, 1 BOM)", () => {
  const raw = readFileSync(rel("data/questions.json"), "utf8");
  assert.equal((raw.match(/\\u0000/g) || []).length, 35);
  assert.equal((raw.match(/​/g) || []).length, 1);
  assert.equal((raw.match(/﻿/g) || []).length, 1);
  const where = (re) => DATA.filter((d) => re.test(JSON.stringify(d))).map(did);
  assert.deepEqual(where(/\\u0000/), ["ECN 2024|P1|QI|41", "EDN 2025|P3|QI|20",
    "CCB Paris Nat. 2026|P1|QI|36", "CCB Paris Nat. 2026|P3|QI|56"]);
  assert.deepEqual(where(/​/), ["EDN 2023|P1|QI|20"]);
  assert.deepEqual(where(/﻿/), ["CCB Paris Avr. 2025|P2|DP|12"]);
});

test("anomalie conservée : 2 « questions » TCS sans proposition (consignes Nota bene)", () => {
  const bad = Q.filter((x) => x.q.format === "TCS" && !x.q.props.length);
  assert.deepEqual(bad.map((x) => x.id), ["EDN 2025|P2|DP|39#1", "EDN 2025|R1|DP|37#1"]);
  assert.ok(bad.every((x) => x.q.enonce.startsWith("Nota bene")));
});

test("anomalie conservée : 13 questions de zone (ZAP/QZONE) sans image", () => {
  const bad = Q.filter((x) => ["ZAP", "QZONE"].includes(x.q.format) && !x.q.images.length && !x.d.dimages.length);
  assert.equal(bad.length, 13);
  assert.ok(bad.every((x) => x.d.corpus === "ccb"));
});

test("anomalie conservée : restes d'export dans les commentaires (snote) et réponses (soltext)", () => {
  const sn = Q.map((x) => x.q.snote || "");
  assert.equal(sn.filter((s) => s.includes("Poids (en Kg)")).length, 12);
  assert.equal(sn.filter((s) => s.includes("docimologie_")).length, 1);
  assert.equal(sn.filter((s) => /^\d\d\/\d\d /.test(s)).length, 3);
  assert.equal(Q.filter((x) => (x.q.soltext || "").trim().endsWith(";")).length, 17);
  // 2 énoncés finissent par un saut de ligne, 1 par un BOM (U+FEFF)
  assert.equal(Q.filter((x) => x.q.enonce !== x.q.enonce.trim()).length, 3);
  assert.equal(Object.values(ITITLES).filter((t) => t.endsWith("…")).length, 24);
});

test("anomalie conservée : QRP avec une seule bonne réponse (3)", () => {
  assert.deepEqual(Q.filter((x) => x.q.format === "QRP" && x.q.sol && x.q.sol.length === 1).map((x) => x.id), [
    "CCB Paris Déc. 2025|P2|QI|21#1", "CCB Paris Avr. 2026|P1|DP|11#2", "CCB Paris Avr. 2026|P2|DP|3#1",
  ]);
});
