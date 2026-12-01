// U8 : sauvegarde locale, données illisibles, anciens états, quota, import transactionnel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, KEY, BACKUP_PREFIX, validEntry } from "../../js/store.js";
import { createEngine } from "../../js/engine.js";
import { loadExtracted } from "../helpers.js";

/** localStorage simulé, avec pannes injectables. */
class FakeStorage {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); this.fail = {}; this.writes = 0; }
  getItem(k) {
    if (this.fail.get && this.fail.get(k)) throw new Error("lecture impossible");
    if (this.fail.readback && k === KEY && this.lastSet === k) {   // une seule relecture corrompue
      const v = this.fail.readback; this.fail.readback = null; return v;
    }
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    if (this.fail.set && this.fail.set(k, v, this)) {
      const e = new Error("quota"); e.name = "QuotaExceededError"; throw e;
    }
    this.writes++; this.lastSet = k; this.m.set(k, String(v));
  }
  removeItem(k) { if (this.fail.remove) throw new Error("suppression impossible"); this.m.delete(k); this.lastSet = null; }
  dump() { return Object.fromEntries(this.m); }
}

const ID1 = "CCB Paris Déc. 2025|P1|QI|23", ID2 = "ECN 2023|U1|QI|1", ID3 = "EDN 2024|P1|DP|10";
const VALID = { [ID1]: { correct: {}, notes: {}, answers: { 1: ["A"] }, validated: true }, [ID2]: { correct: { 1: ["D"] }, notes: { 1: "ok" }, answers: {} } };
const RAW = JSON.stringify(VALID);
const stamp = () => "T";

test("U8 chargement : clé absente ou vide = aucun état (comme JSON.parse(raw||'{}'))", () => {
  for (const init of [{}, { [KEY]: "" }]) {
    const s = createStore(new FakeStorage(init), { stamp });
    assert.deepEqual(s.load(), { corr: {}, warnings: [] });
  }
});

test("U8 chargement : format d'origine relu tel quel, et réécrit à l'identique", () => {
  const st = new FakeStorage({ [KEY]: RAW });
  const s = createStore(st, { stamp });
  const { corr, warnings } = s.load();
  assert.deepEqual(warnings, []);
  assert.equal(JSON.stringify(corr), RAW);
  assert.deepEqual(s.save(corr), { ok: true });
  assert.equal(st.getItem(KEY), RAW);
});

test("U8 anciens états partiels acceptés (sans answers/atext/self/validated, valeurs null)", () => {
  const old = { [ID2]: { correct: { 1: ["A", "B"] }, notes: { 1: "x" } }, [ID3]: { answers: { 1: null }, notes: null } };
  const s = createStore(new FakeStorage({ [KEY]: JSON.stringify(old) }), { stamp });
  const { corr, warnings } = s.load();
  assert.deepEqual(warnings, []);
  assert.deepEqual(corr, old);
  const { DATA, ITITLES } = loadExtracted();
  const e = createEngine(DATA, ITITLES, corr);
  for (const d of DATA) e.dossierNote(d);                      // aucune exception
  assert.equal(e.isCorrected(e.byId[ID2]), true);
});

test("U8 sauvegarde illisible : copie brute sous une clé de secours AVANT toute écriture", () => {
  for (const raw of ["{pas du json", "[1,2]", "42", "null", "\"texte\""]) {
    const st = new FakeStorage({ [KEY]: raw });
    const s = createStore(st, { stamp });
    const { corr, warnings } = s.load();
    assert.deepEqual(corr, {});
    assert.equal(warnings[0].kind, "corrupt-saved");
    assert.equal(st.getItem(BACKUP_PREFIX + "T"), raw, "copie exacte");
    assert.equal(st.getItem(KEY), raw, "valeur d'origine encore intacte après le chargement");
  }
});

test("U8 sauvegarde illisible ET copie de secours impossible : plus aucune écriture ni import", () => {
  const st = new FakeStorage({ [KEY]: "{cassé" });
  st.fail.set = (k) => k.startsWith(BACKUP_PREFIX);
  const s = createStore(st, { stamp });
  const { warnings } = s.load();
  assert.equal(warnings[0].kind, "corrupt-saved-unprotected");
  assert.equal(s.save({ [ID1]: {} }).error, "protected");
  assert.equal(s.importText(RAW, {}).ok, false);
  assert.equal(st.getItem(KEY), "{cassé");
});

test("U8 entrées de forme invalide : mises de côté, jamais perdues, copie de secours", () => {
  const mixed = { ...VALID, "X|1|QI|1": { answers: "pas un objet" }, "X|1|QI|2": "texte", "X|1|QI|3": { self: { 1: "oui" } } };
  const raw = JSON.stringify(mixed);
  const st = new FakeStorage({ [KEY]: raw });
  const s = createStore(st, { stamp });
  const { corr, warnings } = s.load();
  assert.deepEqual(Object.keys(corr), [ID1, ID2]);
  assert.deepEqual(warnings.map((w) => w.kind), ["invalid-entries", "invalid-entries-list"]);
  assert.equal(st.getItem(BACKUP_PREFIX + "T"), raw);
  corr[ID3] = { correct: {}, notes: {}, answers: { 1: ["B"] } };
  assert.ok(s.save(corr).ok);
  const saved = JSON.parse(st.getItem(KEY));
  for (const k of Object.keys(mixed)) assert.deepEqual(saved[k], mixed[k], "conservé : " + k);
  assert.deepEqual(saved[ID3], corr[ID3]);
});

test("U8 forme des entrées : validEntry", () => {
  assert.ok(validEntry({}));
  assert.ok(validEntry({ answers: { 1: ["A"] }, correct: {}, notes: { 1: "" }, atext: {}, self: { 1: 0, 2: 1 }, validated: false, futur: 3 }));
  for (const bad of [null, [], "x", { answers: [] }, { answers: { 1: "A" } }, { answers: { 1: [1] } }, { notes: { 1: 3 } },
    { self: { 1: 2 } }, { self: { 1: "1" } }, { validated: "oui" }]) assert.equal(validEntry(bad), false, JSON.stringify(bad));
});

test("U8 quota plein à la sauvegarde : signalé, rien d'écrasé, nouvel essai possible", () => {
  const st = new FakeStorage({ [KEY]: RAW });
  const s = createStore(st, { stamp });
  const { corr } = s.load();
  corr[ID3] = { correct: {}, notes: {}, answers: { 1: ["A"] } };
  st.fail.set = () => true;
  assert.deepEqual(s.save(corr).error, "quota");
  assert.equal(st.getItem(KEY), RAW);
  assert.ok(corr[ID3], "toujours en mémoire");
  st.fail.set = null;
  assert.ok(s.save(corr).ok);
  assert.ok(JSON.parse(st.getItem(KEY))[ID3]);
});

test("U8 localStorage inaccessible : application utilisable en mémoire, avertissement", () => {
  const s1 = createStore(null);
  assert.equal(s1.load().warnings[0].kind, "storage-unavailable");
  assert.equal(s1.save({}).error, "unavailable");
  const corr = {};
  const r = s1.importText(RAW, corr);
  assert.equal(r.ok, true);
  assert.equal(r.saved, false);
  assert.equal(JSON.stringify(corr), RAW);
  const st = new FakeStorage({ [KEY]: RAW });
  st.fail.get = () => true;
  const s2 = createStore(st);
  assert.equal(s2.load().warnings[0].kind, "storage-unavailable");
});

test("U8 import valide : règle d'origine (remplacement par dossier), ordre des clés, nombre de dossiers", () => {
  const st = new FakeStorage({ [KEY]: RAW });
  const s = createStore(st, { stamp });
  const { corr } = s.load();
  const imp = { [ID2]: { correct: {}, notes: {}, answers: { 1: ["B"] } }, [ID3]: { correct: {}, notes: {}, answers: { 2: ["C"] } } };
  const r = s.importText(JSON.stringify(imp), corr);
  assert.deepEqual(r, { ok: true, count: 2, saved: true });
  const expected = Object.assign(JSON.parse(RAW), imp);     // Object.assign(CORR, o) de l'original
  assert.equal(st.getItem(KEY), JSON.stringify(expected));
  assert.equal(JSON.stringify(corr), JSON.stringify(expected));
});

// ---- Import : panne injectée à chaque étape ----
function setup(init = { [KEY]: RAW }, deps = {}) {
  const st = new FakeStorage(init);
  const s = createStore(st, { stamp, ...deps });
  const { corr } = s.load();
  return { st, s, corr, rawBefore: st.getItem(KEY), memBefore: JSON.stringify(corr), dumpBefore: JSON.stringify(st.dump()) };
}
function assertUntouched(x, r, step) {
  assert.equal(r.ok, false);
  assert.equal(r.step, step);
  assert.equal(x.st.getItem(KEY), x.rawBefore, "valeur brute identique");
  assert.equal(JSON.stringify(x.st.dump()), x.dumpBefore, "stockage entier identique");
  assert.equal(JSON.stringify(x.corr), x.memBefore, "mémoire identique");
}
const GOOD = JSON.stringify({ [ID3]: { correct: {}, notes: {}, answers: { 1: ["A"] } } });

test("U8 import : fichier non JSON → rien ne change", () => {
  const x = setup(); assertUntouched(x, x.s.importText("{pas du json", x.corr), "parse");
});

test("U8 import : JSON qui n'est pas un objet, ou entrée invalide → rien ne change", () => {
  for (const t of ["[]", "null", "3", JSON.stringify({ [ID3]: { answers: "A" } }), JSON.stringify({ ok: {}, bad: [] })]) {
    const x = setup(); assertUntouched(x, x.s.importText(t, x.corr), "validate");
  }
});

test("U8 import : échec de la fusion → rien ne change", () => {
  let n = 0;
  const x = setup(undefined, { clone: (o) => { if (++n === 2) throw new Error("clone"); return structuredClone(o); } });
  assertUntouched(x, x.s.importText(GOOD, x.corr), "merge");
});

test("U8 import : échec de la sérialisation → rien ne change", () => {
  let armed = false;
  const x = setup(undefined, { stringify: (o) => { if (armed) throw new Error("stringify"); return JSON.stringify(o); } });
  armed = true;
  assertUntouched(x, x.s.importText(GOOD, x.corr), "serialize");
});

test("U8 import : écriture refusée (quota) → valeur brute restaurée, mémoire intacte", () => {
  const x = setup();
  x.st.fail.set = (k, v) => k === KEY && v !== x.rawBefore;
  const r = x.s.importText(GOOD, x.corr);
  assertUntouched(x, r, "write");
  assert.equal(r.restored, true);
});

test("U8 import : relecture différente → valeur brute restaurée, mémoire intacte", () => {
  const x = setup();
  x.st.fail.readback = "{corrompu}";
  const r = x.s.importText(GOOD, x.corr);
  x.st.fail.readback = null;
  assertUntouched(x, r, "verify");
  assert.equal(r.restored, true);
});

test("U8 import : rollback sans valeur d'origine (clé absente) → clé de nouveau absente", () => {
  const x = setup({});
  x.st.fail.readback = "{corrompu}";
  const r = x.s.importText(GOOD, x.corr);
  x.st.fail.readback = null;
  assert.equal(r.ok, false);
  assert.equal(r.restored, true);
  assert.equal(x.st.getItem(KEY), null);
  assert.equal(JSON.stringify(x.corr), "{}");
});

test("U8 import : échec du rollback lui-même → signalé (restored: false)", () => {
  const x = setup({});
  x.st.fail.readback = "{corrompu}";
  x.st.fail.remove = true;                                       // la restauration échoue
  const r = x.s.importText(GOOD, x.corr);
  assert.equal(r.ok, false);
  assert.equal(r.restored, false);
  assert.equal(JSON.stringify(x.corr), "{}", "mémoire intacte quoi qu'il arrive");
});

test("U8 export : même texte que l'export d'origine (JSON indenté de 2), entrées mises de côté incluses", () => {
  const x = setup();
  assert.equal(x.s.exportText(x.corr), JSON.stringify(JSON.parse(RAW), null, 2));
  const st = new FakeStorage({ [KEY]: JSON.stringify({ ...VALID, bad: "x" }) });
  const s = createStore(st, { stamp });
  const { corr } = s.load();
  assert.ok(JSON.parse(s.exportText(corr)).bad === "x");
});
