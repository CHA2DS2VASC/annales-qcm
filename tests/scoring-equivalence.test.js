// Le moteur extrait doit se comporter EXACTEMENT comme le code d'origine exécuté depuis annales.html.
//  1. Comparaison exhaustive/aléatoire (graine fixe) sur les 3 186 vraies questions.
//  2. États utilisateur aléatoires : notes de dossier, validation, couleurs, notes de groupe.
//  3. Regroupements (annale, item, sous-groupes), recherche, échappement.
//  4. Valeurs attendues calculées à la main (cas limites), vérifiées sur LES DEUX implémentations.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOriginal, loadExtracted, rng, pickSubset, did } from "./helpers.js";
import { createEngine } from "../js/engine.js";

const o = loadOriginal();
const { DATA, ITITLES } = loadExtracted();
const CORR = {};
const e = createEngine(DATA, ITITLES, CORR);
const oDATA = o.run("DATA");
const O = Object.fromEntries(["scoreQ", "dossierNote", "dossierAnswered", "isValidated", "isCorrected", "corrDone",
  "groupNote", "groupComplete", "corrClass", "annaleGroups", "itemGroups", "subGroups", "docText", "esc", "did",
  "effKey"].map((n) => [n, o.run(n)]));
const oRevealed = o.run("revealed"), oGROUPS = o.run("GROUPS");
const ALL = DATA.map((_, i) => i);

const ser = (v) => JSON.stringify(v);
const serGroups = (gs) => ser(gs.map((g) => ({ ...g, items: g.items.map(did) })));
function same(a, b, msg) {
  if (typeof a === "number" || typeof b === "number") assert.ok(Object.is(a, b), `${msg} : ${a} !== ${b}`);
  else assert.equal(ser(a), ser(b), msg);
}
function setCorrBoth(state) {
  for (const k of Object.keys(CORR)) delete CORR[k];
  Object.assign(CORR, structuredClone(state));
  o.setCorr(state);
}
function setResBoth(idxs) { e.setResIds(new Set(idxs)); o.setResIds(idxs); }
function setRevealedBoth(ids) {
  e.revealed.clear(); oRevealed.clear();
  for (const id of ids) { e.revealed.add(id); oRevealed.add(id); }
}

// ---------- 1. scoreQ sur toutes les vraies questions ----------
function answerSets(r, letters, key) {
  const sets = [[], letters.slice(), ["Z"], ...letters.map((l) => [l])];
  if (key.length) {
    sets.push(key.slice(), key.slice().reverse());
    key.forEach((k) => sets.push(key.filter((x) => x !== k)));
    letters.filter((l) => !key.includes(l)).forEach((w) => sets.push([...key, w]));
  }
  if (letters.length <= 6) {
    for (let m = 0; m < 1 << letters.length; m++) sets.push(letters.filter((_, i) => m & (1 << i)));
  } else for (let k = 0; k < 48; k++) sets.push(pickSubset(r, letters));
  return sets;
}

test("scoreQ : identique à l'original sur les 3 186 questions et des milliers de réponses", (t) => {
  const r = rng(20261201);
  let n = 0;
  DATA.forEach((d, i) => d.questions.forEach((q, j) => {
    const od = oDATA[i], oq = od.questions[j], num = q.num, letters = q.props.map((p) => p[0]);
    const call = (c, msg) => { same(e.scoreQ(d, c, q), O.scoreQ(od, c, oq), `${did(d)}#${num} ${msg}`); n++; };
    if (!q.props.length) {
      for (const c of [{}, { self: {} }, { self: { [num]: 0 } }, { self: { [num]: 1 } }, { self: { [num]: undefined } },
        { answers: { [num]: ["A"] } }, { self: { [num + 1]: 1 } }]) call(c, ser(c));
      return;
    }
    const keyVariants = q.sol
      ? [undefined, { [num]: pickSubset(r, letters) }]                     // le corrigé officiel doit primer
      : [undefined, {}, { [num]: [] }, { [num]: pickSubset(r, letters, 0.4) }, { [num]: letters.slice() }];
    for (const correct of keyVariants) {
      const key = q.sol || (correct && correct[num]) || [];
      for (const picked of answerSets(r, letters, key)) {
        const c = correct === undefined ? { answers: { [num]: picked } } : { answers: { [num]: picked }, correct };
        call(c, ser(c));
      }
    }
    call({}, "{}");
    call({ answers: {} }, "answers vide");
  }));
  assert.ok(n > 150000, `${n} comparaisons`);
  t.diagnostic(`${n} comparaisons scoreQ original/moteur`);
});

// ---------- 2. États utilisateur aléatoires ----------
function randomState(seed, pAnswer) {
  const r = rng(seed), s = {};
  for (const d of DATA) {
    if (r() > 0.7) continue;
    const c = {};
    if (r() < 0.9) c.answers = {};
    if (r() < 0.8) c.correct = {};
    if (r() < 0.8) c.notes = {};
    if (r() < 0.6) c.atext = {};
    if (r() < 0.7) c.self = {};
    if (r() < 0.5) c.validated = r() < 0.7;
    for (const q of d.questions) {
      const L = q.props.map((p) => p[0]);
      if (q.props.length && c.answers && r() < pAnswer) c.answers[q.num] = pickSubset(r, L);
      if (!q.props.length && c.self && r() < pAnswer) c.self[q.num] = r() < 0.5 ? 0 : 1;
      if (!q.sol && c.correct && r() < 0.4) c.correct[q.num] = pickSubset(r, L, 0.4);
      if (c.notes && r() < 0.1) c.notes[q.num] = ["", "  ", "note"][Math.floor(r() * 3)];
      if (c.atext && r() < 0.2) c.atext[q.num] = ["", "réponse"][Math.floor(r() * 2)];
    }
    s[did(d)] = c;
  }
  return s;
}

function compareAll(label) {
  const r = rng(7);
  DATA.forEach((d, i) => {
    const od = oDATA[i], id = did(d);
    same(e.dossierNote(d), O.dossierNote(od), `${label} dossierNote ${id}`);
    same(e.dossierAnswered(d), O.dossierAnswered(od), `${label} dossierAnswered ${id}`);
    same(e.isValidated(d), O.isValidated(od), `${label} isValidated ${id}`);
    same(e.isCorrected(d), O.isCorrected(od), `${label} isCorrected ${id}`);
    same(e.corrDone(id), O.corrDone(id), `${label} corrDone ${id}`);
  });
  for (const res of [ALL, ALL.filter(() => r() < 0.5), ALL.filter((i) => DATA[i].corpus === "ccb")]) {
    setResBoth(res);
    for (const gk of Object.keys(e.GROUPS)) {
      const ei = e.GROUPS[gk].items, oi = oGROUPS[gk].items;
      same(e.groupNote(ei), O.groupNote(oi), `${label} groupNote ${gk}`);
      same(e.groupComplete(ei), O.groupComplete(oi), `${label} groupComplete ${gk}`);
      same(e.corrClass(ei), O.corrClass(oi), `${label} corrClass ${gk}`);
    }
    const eig = e.itemGroups(DATA), oig = O.itemGroups(oDATA);
    assert.equal(serGroups(eig), serGroups(oig), `${label} itemGroups`);
    eig.forEach((g, k) => {
      same(e.groupNote(g.items), O.groupNote(oig[k].items), `${label} groupNote ${g.gkey}`);
      same(e.corrClass(g.items), O.corrClass(oig[k].items), `${label} corrClass ${g.gkey}`);
      assert.equal(serGroups(e.subGroups(g)), serGroups(O.subGroups(oig[k])), `${label} subGroups ${g.gkey}`);
    });
  }
  setResBoth(ALL);
}

test("notes de dossier, validation, couleurs et notes de groupe : identiques sur 5 états aléatoires", () => {
  const states = [["vide", {}], ["s1", randomState(1, 0.8)], ["s2", randomState(2, 0.5)],
    ["complet", randomState(3, 1)], ["complet2", randomState(4, 1)]];
  for (const [label, state] of states) {
    setCorrBoth(state);
    setRevealedBoth([]);
    compareAll(label);
    const r = rng(99);
    setRevealedBoth(DATA.filter(() => r() < 0.5).map(did));
    compareAll(label + "+révélés");
  }
  setRevealedBoth([]);
  setCorrBoth({});
});

// ---------- 3. Regroupements, recherche, échappement ----------
test("GROUPS, _i et _gk : identiques à l'original", () => {
  assert.equal(serGroups(Object.values(e.GROUPS)), serGroups(Object.values(oGROUPS)));
  assert.deepEqual(Object.keys(e.GROUPS), Object.keys(oGROUPS));
  DATA.forEach((d, i) => { assert.equal(d._i, oDATA[i]._i); assert.equal(d._gk, oDATA[i]._gk, did(d)); });
  assert.equal(Object.keys(e.byId).length, 1708);
});

test("annaleGroups et itemGroups : identiques sur plusieurs filtrages", () => {
  const r = rng(5);
  for (const pick of [() => true, (d) => d.corpus === "off", (d) => d.corpus === "ccb", () => r() < 0.3, () => false]) {
    const idx = ALL.filter((i) => pick(DATA[i]));
    const er = idx.map((i) => DATA[i]), or = idx.map((i) => oDATA[i]);
    assert.equal(serGroups(e.annaleGroups(er)), serGroups(O.annaleGroups(or)));
    assert.equal(serGroups(e.itemGroups(er)), serGroups(O.itemGroups(or)));
  }
});

test("docText (recherche) et esc : identiques", () => {
  DATA.forEach((d, i) => assert.equal(e.docText(d), O.docText(oDATA[i]), did(d)));
  for (const s of ["", null, undefined, "a<b>&c", "\"'", "→ é", "<script>"]) assert.equal(e.esc(s), O.esc(s));
});

// ---------- 4. Cas limites : valeurs attendues calculées à la main ----------
// Uniquement de VRAIES questions de la base, choisies selon leur format et leur corrigé.
function findQ(pred) {
  for (let i = 0; i < DATA.length; i++) {
    const j = DATA[i].questions.findIndex((q) => pred(q, DATA[i]));
    if (j >= 0) return { i, j };
  }
  throw new Error("question introuvable");
}
const IMPLS = [
  { name: "original", D: oDATA, F: O },
  { name: "moteur", D: DATA, F: e },
];
function expectScore(where, c, expected, msg) {
  for (const { name, D, F } of IMPLS) {
    const d = D[where.i], q = d.questions[where.j];
    const got = F.scoreQ(d, c, q);
    assert.ok(Object.is(got, expected), `[${name}] ${did(d)}#${q.num} ${msg} : attendu ${expected}, obtenu ${got}`);
  }
}
function parts(where) {
  const q = DATA[where.i].questions[where.j], L = q.props.map((p) => p[0]);
  const key = q.sol || [];
  return { n: q.num, k: key, w: L.filter((l) => !key.includes(l)), L };
}
const A = (n, picked, extra = {}) => ({ answers: { [n]: picked }, ...extra });

test("QRU : 1 seule bonne case = 1 ; sinon 0 ; rien coché = non noté", () => {
  const at = findQ((q, d) => d.corpus === "ccb" && q.format === "QRU" && q.props.length === 5);
  const { n, k, w, L } = parts(at);
  expectScore(at, {}, null, "aucune réponse");
  expectScore(at, A(n, []), null, "liste vide");
  expectScore(at, A(n, [k[0]]), 1, "bonne réponse");
  expectScore(at, A(n, [w[0]]), 0, "mauvaise réponse");
  expectScore(at, A(n, [k[0], w[0]]), 0, "bonne + mauvaise");
  expectScore(at, A(n, L), 0, "tout coché");
  expectScore(at, A(n, ["Z"]), 0, "lettre inexistante");
  expectScore(at, A(n, [w[0]], { correct: { [n]: [w[0]] } }), 0, "le corrigé officiel prime sur une clé saisie");
});

test("QRM : barème par discordances 0→1, 1→0,5, 2→0,2, ≥3→0", () => {
  const at = findQ((q, d) => d.corpus === "ccb" && q.format === "QRM" && q.sol.length === 2 && q.props.length === 5);
  const { n, k, w, L } = parts(at);
  expectScore(at, A(n, [k[0], k[1]]), 1, "0 discordance");
  expectScore(at, A(n, [k[1], k[0]]), 1, "ordre indifférent");
  expectScore(at, A(n, [k[0]]), 0.5, "1 oubli");
  expectScore(at, A(n, [...k, w[0]]), 0.5, "1 case en trop");
  expectScore(at, A(n, [k[0], w[0]]), 0.2, "1 oubli + 1 en trop");
  expectScore(at, A(n, [w[0]]), 0, "3 discordances");
  expectScore(at, A(n, L), 0, "tout coché (3 en trop)");
  expectScore(at, A(n, [w[0], w[1], w[2]]), 0, "5 discordances");
  const one = findQ((q, d) => d.corpus === "ccb" && q.format === "QRM" && q.sol.length === 1 && q.props.length === 5);
  const p1 = parts(one);
  expectScore(one, A(p1.n, [p1.k[0]]), 1, "QRM à 1 réponse juste");
  expectScore(one, A(p1.n, [p1.w[0]]), 0.2, "QRM à 1 réponse : 2 discordances");
});

test("QRP / QRPL : proportion de bonnes cases, SANS pénalité pour les cases en trop (comportement d'origine)", () => {
  const at = findQ((q, d) => d.corpus === "ccb" && q.format === "QRP" && q.sol.length === 2 && q.props.length === 5);
  const { n, k, w, L } = parts(at);
  expectScore(at, A(n, [k[0]]), 0.5, "1 sur 2");
  expectScore(at, A(n, k), 1, "2 sur 2");
  expectScore(at, A(n, [k[0], w[0]]), 0.5, "1 bonne + 1 fausse");
  expectScore(at, A(n, [w[0]]), 0, "fausse seule");
  expectScore(at, A(n, L), 1, "TOUT coché = 1 (faille documentée, conservée ; plafond prévu dans l'interface)");
  const three = findQ((q, d) => d.corpus === "ccb" && q.format === "QRP" && q.sol.length === 3);
  const p3 = parts(three);
  expectScore(three, A(p3.n, [p3.k[0]]), 1 / 3, "1 sur 3");
  const pl = findQ((q, d) => d.corpus === "ccb" && q.format === "QRPL" && q.sol.length === 5);
  const pp = parts(pl);
  expectScore(pl, A(pp.n, pp.L), 1, "QRPL tout coché");
  expectScore(pl, A(pp.n, [pp.k[0]]), 0.2, "QRPL 1 sur 5");
});

test("TCS / QTCS : notés avec la règle QRM (comportement d'origine conservé)", () => {
  const at = findQ((q, d) => d.corpus === "ccb" && q.format === "QTCS" && q.sol.length === 2);
  const { n, k, w } = parts(at);
  expectScore(at, A(n, k), 1, "les 2 réponses du panel");
  expectScore(at, A(n, [k[0]]), 0.5, "1 des 2 réponses du panel");
  expectScore(at, A(n, [w[0]]), 0, "3 discordances");
  const off = findQ((q, d) => d.corpus === "off" && q.format === "TCS" && q.props.length === 5);
  expectScore(off, A(parts(off).n, ["A"]), 0.5, "annales TCS sans clé : 1 discordance");
});

test("QROC / ZAP / QZONE (sans propositions) : auto-évaluation uniquement", () => {
  for (const fmt of ["QROC", "QZONE", "ZAP"]) {
    const at = findQ((q) => q.format === fmt && !q.props.length);
    const n = DATA[at.i].questions[at.j].num;
    expectScore(at, {}, null, fmt + " rien");
    expectScore(at, { self: { [n]: 1 } }, 1, fmt + " juste");
    expectScore(at, { self: { [n]: 0 } }, 0, fmt + " faux");
    expectScore(at, { answers: { [n]: ["A"] } }, null, fmt + " cases ignorées");
  }
});

test("annales EDN/ECN (pas de corrigé) : la clé saisie par l'utilisateur sert de référence", () => {
  const qrm = findQ((q, d) => d.corpus === "off" && q.format === "QRM" && q.props.length === 5);
  const m = parts(qrm).n;
  expectScore(qrm, A(m, ["A"]), 0.5, "sans clé : 1 case = 1 discordance (score jamais affiché pour ce corpus)");
  expectScore(qrm, A(m, ["A", "B", "C"]), 0, "sans clé : 3 discordances");
  expectScore(qrm, A(m, ["A"], { correct: { [m]: ["A"] } }), 1, "avec clé saisie");
  expectScore(qrm, A(m, ["A"], { correct: { [m]: [] } }), 0.5, "clé saisie vide");
  const qru = findQ((q, d) => d.corpus === "off" && q.format === "QRU");
  const u = parts(qru).n;
  expectScore(qru, A(u, ["A"]), 0, "QRU sans clé");
  expectScore(qru, A(u, ["A"], { correct: { [u]: ["A"] } }), 1, "QRU avec clé");
  const qrp = findQ((q, d) => d.corpus === "off" && q.format === "QRP");
  const p = parts(qrp).n;
  expectScore(qrp, A(p, ["A"]), 0, "QRP sans clé : division par 1");
  expectScore(qrp, A(p, ["A"], { correct: { [p]: ["A", "B"] } }), 0.5, "QRP avec clé saisie");
});

test("dossier CCB : note, « répondu », validation, couleur, note de groupe", () => {
  const i = DATA.findIndex((d) => d.corpus === "ccb" && d.type === "DP" && d.questions.length >= 3 &&
    d.questions.every((q) => q.props.length >= 3 && q.sol.length >= 1 && q.sol.length < q.props.length &&
      ["QRM", "QRU"].includes(q.format)));
  assert.ok(i >= 0);
  const d = DATA[i], id = did(d), gk = d._gk, tot = d.questions.length;
  const exact = Object.fromEntries(d.questions.map((q) => [q.num, q.sol.slice()]));
  const half = Object.fromEntries(d.questions.map((q) => {
    const w = q.props.map((p) => p[0]).find((l) => !q.sol.includes(l));
    return [q.num, q.format === "QRU" ? q.sol.slice() : [...q.sol, w]];   // QRM : 1 case en trop -> 0,5
  }));
  const nQRU = d.questions.filter((q) => q.format === "QRU").length;
  const run = (state, revealed, check) => {
    setCorrBoth(state); setRevealedBoth(revealed); setResBoth(ALL);
    for (const { name, D, F } of IMPLS) {
      const dd = D[i], items = (name === "original" ? oGROUPS : e.GROUPS)[gk].items;
      check(name, F, dd, items);
    }
  };
  run({}, [], (nm, F, dd, items) => {
    assert.equal(ser(F.dossierNote(dd)), ser({ answered: 0, total: tot, score: 0 }), nm);
    assert.equal(F.corrClass(items), "", nm);
    assert.equal(F.groupNote(items), null, nm);
  });
  run({ [id]: { answers: { 1: exact[1] } } }, [], (nm, F, dd, items) => {
    assert.equal(ser(F.dossierNote(dd)), ser({ answered: 1, total: tot, score: 1 }), nm);
    assert.equal(F.dossierAnswered(dd), false, nm);
    assert.equal(F.corrClass(items), "gpart", nm);
  });
  run({ [id]: { answers: exact } }, [], (nm, F, dd, items) => {
    assert.equal(ser(F.dossierNote(dd)), ser({ answered: tot, total: tot, score: tot }), nm);
    assert.equal(F.dossierAnswered(dd), true, nm);
    assert.equal(F.isValidated(dd), false, nm + " : pas encore validé");
    assert.equal(F.groupComplete(items), false, nm);
  });
  run({ [id]: { answers: exact, validated: true } }, [], (nm, F, dd, items) => {
    assert.equal(F.isValidated(dd), true, nm);
    assert.equal(F.corrClass(items), "gdone", nm);
    assert.equal(F.groupComplete(items), true, nm);
    assert.equal(ser(F.groupNote(items)), ser({ answered: tot, score: tot, total: tot }), nm);
  });
  run({ [id]: { answers: exact } }, [id], (nm, F, dd) => {
    assert.equal(F.isValidated(dd), true, nm + " : correction ouverte = validé");
  });
  run({ [id]: { answers: half } }, [], (nm, F, dd) => {
    let s = 0; d.questions.forEach((q) => { s += q.format === "QRU" ? 1 : 0.5; });   // même ordre d'addition
    assert.ok(Object.is(F.dossierNote(dd).score, s), `${nm} somme ${F.dossierNote(dd).score} vs ${s} (${nQRU} QRU)`);
  });
  setCorrBoth({}); setRevealedBoth([]);
});

test("annales EDN/ECN : jamais de note de groupe ; vert/jaune selon la clé ou les notes saisies", () => {
  const g = Object.values(e.GROUPS).find((x) => x.items[0].corpus === "off" && x.type === "DP");
  const d = g.items[0], id = did(d), i = d._i;
  const all = Object.fromEntries(d.questions.filter((q) => q.props.length).map((q) => [q.num, ["A"]]));
  for (const [state, cls] of [[{}, ""], [{ [id]: { correct: { 1: ["A"] } } }, "gdone"],
    [{ [id]: { notes: { 1: "  " } } }, ""], [{ [id]: { notes: { 1: "ok" } } }, "gdone"],
    [{ [id]: { answers: all, validated: true } }, ""]]) {
    setCorrBoth(state); setResBoth(ALL);
    for (const { name, D, F } of IMPLS) {
      const items = (name === "original" ? oGROUPS : e.GROUPS)[g.gkey].items;
      assert.equal(F.corrClass(items), cls, `${name} ${ser(state)}`);
      assert.equal(F.groupNote(items), null, name);
      assert.equal(F.isCorrected(D[i]), cls === "gdone", name);
    }
  }
  setCorrBoth({});
});
