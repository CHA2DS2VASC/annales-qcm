// U3 : changements d'état (formes exactes des objets créés) et plafond QRP/QRPL.
// Valeurs attendues écrites à la main d'après le code d'origine (l.393-471).
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadExtracted, did } from "../helpers.js";
import { createEngine } from "../../js/engine.js";
import * as A from "../../js/actions.js";
import { cardModel } from "../../js/models.js";

function fresh(corr = {}) {
  const { DATA, ITITLES } = loadExtracted();
  return createEngine(DATA, ITITLES, corr);
}
const J = (o) => JSON.stringify(o);
const firstQ = (e, pred) => {
  for (const d of e.DATA) for (const q of d.questions) if (pred(q, d)) return { d, q, id: did(d) };
  throw new Error("introuvable");
};

test("U3 cocher : crée {correct,notes,answers} comme l'original ; recocher décoche", () => {
  const e = fresh(); const { id } = firstQ(e, (q, d) => d.corpus === "off" && q.format === "QRM");
  assert.deepEqual(A.pick(e, id, "1", "A"), { save: true });
  assert.equal(J(e.CORR[id]), J({ correct: {}, notes: {}, answers: { 1: ["A"] } }));
  A.pick(e, id, "1", "C"); A.pick(e, id, "1", "A");
  assert.equal(J(e.CORR[id]), J({ correct: {}, notes: {}, answers: { 1: ["C"] } }));
});

test("U3 clé de correction (annales) : crée/complète correct[q]", () => {
  const e = fresh(); const { id } = firstQ(e, (q, d) => d.corpus === "off" && q.format === "QRU");
  A.toggleKey(e, id, "1", "B");
  assert.equal(J(e.CORR[id]), J({ correct: { 1: ["B"] }, notes: {}, answers: {} }));
  A.toggleKey(e, id, "1", "B");
  assert.equal(J(e.CORR[id].correct), J({ 1: [] }));
  e.CORR[id] = { notes: {} }; A.toggleKey(e, id, "1", "D");
  assert.equal(J(e.CORR[id]), J({ notes: {}, correct: { 1: ["D"] } }));
});

test("U3 auto-évaluation : forme à 5 sous-objets ; même valeur = annuler", () => {
  const e = fresh(); const { id } = firstQ(e, (q, d) => d.corpus === "ccb" && q.format === "QROC");
  A.setSelf(e, id, "1", 1);
  assert.equal(J(e.CORR[id]), J({ correct: {}, notes: {}, answers: {}, atext: {}, self: { 1: 1 } }));
  A.setSelf(e, id, "1", 0); assert.equal(e.CORR[id].self[1], 0);
  A.setSelf(e, id, "1", 0); assert.equal(J(e.CORR[id].self), "{}");
});

test("U3 ↺ : vide réponses et rédactions, dévalide, remet la progression à Q1 ; sauvegarde même sans entrée", () => {
  const e = fresh(); const { id } = firstQ(e, (q, d) => d.type === "DP" && d.corpus === "ccb");
  assert.deepEqual(A.reset(e, id), { save: true });
  assert.equal(e.CORR[id], undefined);
  e.CORR[id] = { correct: { 1: ["A"] }, notes: { 1: "n" }, answers: { 1: ["A"] }, atext: { 2: "x" }, validated: true };
  e.prog.set(id, 3);
  A.reset(e, id);
  assert.equal(J(e.CORR[id]), J({ correct: { 1: ["A"] }, notes: { 1: "n" }, answers: {}, atext: {}, validated: false }));
  assert.equal(e.prog.has(id), false);
});

test("U3 suite / valider / voir la correction", () => {
  const e = fresh(); const { d, id } = firstQ(e, (q, dd) => dd.type === "DP" && dd.corpus === "ccb");
  assert.deepEqual(A.next(e, id), { save: false }); assert.equal(e.prog.get(id), 2);
  A.next(e, id); assert.equal(e.prog.get(id), 3);
  assert.deepEqual(A.toggleReveal(e, id), { save: false }, "pas entièrement répondu : pas de validation");
  assert.equal(e.CORR[id], undefined);
  A.toggleReveal(e, id); assert.equal(e.revealed.has(id), false);
  for (const q of d.questions) { if (q.props.length) A.pick(e, id, String(q.num), q.props[0][0]); else A.setSelf(e, id, String(q.num), 1); }
  assert.deepEqual(A.toggleReveal(e, id), { save: true }, "répondu : ouvrir la correction valide");
  assert.equal(e.CORR[id].validated, true);
  const e2 = fresh(); const x = firstQ(e2, (q, dd) => dd.type === "QI" && dd.corpus === "off");
  A.validate(e2, x.id);
  assert.equal(J(e2.CORR[x.id]), J({ correct: {}, notes: {}, answers: {}, validated: true }));
});

test("U3 note et réponse rédigée : forme à 4 sous-objets ; « -> » devient « → » avec le curseur", () => {
  const e = fresh(); const { id } = firstQ(e, (q, d) => d.corpus === "off" && q.format === "QROC");
  A.setAtext(e, id, "3", "abc");
  assert.equal(J(e.CORR[id]), J({ correct: {}, notes: {}, answers: {}, atext: { 3: "abc" } }));
  A.setNote(e, id, "1", "");
  assert.equal(J(e.CORR[id].notes), J({ 1: "" }));
  assert.deepEqual(A.arrowFix("a->b->c", 7), { value: "a→b→c", pos: 5 });
  assert.deepEqual(A.arrowFix("a->b", 1), { value: "a→b", pos: 1 });
  assert.deepEqual(A.arrowFix("sans", 2), { value: "sans", pos: 2 });
});

test("U3 plafond QRP (CCB) : TOUTES les cases cochées comptent ; décocher puis remplacer reste possible", () => {
  const e = fresh(); const { d, q, id } = firstQ(e, (qq, dd) => dd.corpus === "ccb" && qq.format === "QRP" && qq.sol.length === 2 && qq.props.length >= 4);
  const wrong = q.props.map((p) => p[0]).filter((l) => !q.sol.includes(l));
  const n = String(q.num);
  assert.equal(A.tickCap(d, q), 2);
  A.pick(e, id, n, wrong[0]); A.pick(e, id, n, wrong[1]);            // 2 fausses : plafond atteint
  assert.deepEqual(A.pick(e, id, n, q.sol[0]), { save: false, refused: "cap", cap: 2 });
  assert.deepEqual(e.CORR[id].answers[n], [wrong[0], wrong[1]]);
  A.pick(e, id, n, wrong[1]);                                          // décocher
  assert.deepEqual(A.pick(e, id, n, q.sol[0]), { save: true });        // remplacer
  assert.deepEqual(e.CORR[id].answers[n], [wrong[0], q.sol[0]]);
});

test("U3 plafond : refus sans créer d'entrée ; QRPL aussi ; pas de plafond hors CCB ni pour QRU/QRM", () => {
  const e = fresh();
  const pl = firstQ(e, (q, d) => d.corpus === "ccb" && q.format === "QRPL" && q.sol.length === 1);
  A.pick(e, pl.id, String(pl.q.num), "A");
  const other = pl.q.props.map((p) => p[0]).find((l) => l !== "A");
  assert.equal(A.pick(e, pl.id, String(pl.q.num), other).refused, "cap");
  const off = firstQ(e, (q, d) => d.corpus === "off" && q.format === "QRP");
  assert.equal(A.tickCap(off.d, off.q), null);
  for (const l of ["A", "B", "C", "D"]) assert.equal(A.pick(e, off.id, "1", l).save, true);
  const qru = firstQ(e, (q, d) => d.corpus === "ccb" && q.format === "QRU");
  assert.equal(A.tickCap(qru.d, qru.q), null);
  for (const l of ["A", "B", "C"]) assert.equal(A.pick(e, qru.id, String(qru.q.num), l).save, true);
  assert.equal(e.CORR[qru.id].answers[qru.q.num].length, 3, "QRU : comportement d'origine conservé");
  const fresh2 = fresh(); const x = firstQ(fresh2, (q, d) => d.corpus === "ccb" && q.format === "QRP" && q.sol.length === 1);
  A.pick(fresh2, x.id, String(x.q.num), "A");
  const before = J(fresh2.CORR);
  A.pick(fresh2, x.id, String(x.q.num), "B");
  assert.equal(J(fresh2.CORR), before, "refus : rien ne change");
});

test("U3 état importé au-delà du plafond : affiché et noté tel quel ; on peut seulement décocher", () => {
  const { DATA } = loadExtracted();
  const d = DATA.find((dd) => dd.corpus === "ccb" && dd.type === "QI" && dd.questions[0].format === "QRP" && dd.questions[0].sol.length === 2);
  const q = d.questions[0], id = did(d), all = q.props.map((p) => p[0]);
  const e = fresh({ [id]: { correct: {}, notes: {}, answers: { [q.num]: all.slice() } } });
  const dd = e.byId[id];
  const m = cardModel(e, dd);
  assert.equal(m.questions[0].props.filter((p) => p.state === "picked").length, all.length);
  assert.equal(e.scoreQ(dd, e.CORR[id], dd.questions[0]), 1, "barème d'origine : tout coché = 1");
  A.pick(e, id, String(q.num), all[0]);
  assert.equal(e.CORR[id].answers[q.num].length, all.length - 1);
  assert.equal(A.pick(e, id, String(q.num), all[0]).refused, "cap");
});
