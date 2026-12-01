// E2, E3, E10 : comparaison avec annales.html, chaque application dans son propre navigateur
// (contexte séparé = stockage séparé), puis compatibilité dans les deux sens (stockage partagé).
// Référence = la page annales.html elle-même. Lecture des deux pages par les mêmes extracteurs
// de test (tests/e2e/_setup.js) ; aucune valeur attendue n'est calculée avec le code de app.html.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { skip, setup, openPage, IPAD_LANDSCAPE, origGoto, appGoto, extractCards, extractNav, storageValue } from "./_setup.js";
import { loadExtracted, randomCorr, rng, readJson, did } from "../helpers.js";
import { createEngine } from "../../js/engine.js";

const { DATA, ITITLES } = loadExtracted();
const ENG = createEngine(DATA, ITITLES, {});            // sert uniquement à CHOISIR les groupes à tester
const KNOWN = readJson("data/known-issues.json");
const NUL_DOSSIERS = new Set(KNOWN.issues.filter((x) => x.id === "D2").map((x) => x.target.split("#")[0]));

let env, origCtx, appCtx, orig, app;
before(async () => {
  if (skip) return;
  env = await setup();
  origCtx = await env.browser.newContext(IPAD_LANDSCAPE);
  appCtx = await env.browser.newContext(IPAD_LANDSCAPE);
  orig = await openPage(origCtx, env.base + "/annales.html");
  app = await openPage(appCtx, env.base + "/app.html?debug");
  orig.on("dialog", (d) => d.accept());
});
after(async () => { if (env) await env.close(); });

const setStateOrig = (p, s) => p.evaluate((s) => {
  const x = JSON.parse(s);
  for (const k of Object.keys(CORR)) delete CORR[k]; Object.assign(CORR, x.corr);     // eslint-disable-line no-undef
  revealed.clear(); x.revealed.forEach((id) => revealed.add(id));                     // eslint-disable-line no-undef
  prog.clear(); x.prog.forEach(([k, v]) => prog.set(k, v));                           // eslint-disable-line no-undef
}, JSON.stringify(s));
const setStateApp = (p, s) => p.evaluate((s) => {
  const x = JSON.parse(s), e = window.__qcm.engine;
  for (const k of Object.keys(e.CORR)) delete e.CORR[k]; Object.assign(e.CORR, x.corr);
  e.revealed.clear(); x.revealed.forEach((id) => e.revealed.add(id));
  e.prog.clear(); x.prog.forEach(([k, v]) => e.prog.set(k, v));
}, JSON.stringify(s));

/** Compare deux extractions ; seule différence admise : caractères NUL (D2) supprimés par l'analyseur HTML de l'original. */
function sameCards(a, o, label, expectedDiffs) {
  const A = JSON.stringify(a), O = JSON.stringify(o);
  if (A === O) return;
  const stripped = JSON.stringify(JSON.parse(A, (k, v) => (typeof v === "string" ? v.replace(/\u0000/g, "") : v)));
  assert.equal(stripped, O, label);
  for (const c of a) if (JSON.stringify(c).includes("\\u0000")) {
    assert.ok(NUL_DOSSIERS.has(c.id), `${label} : NUL hors D2 (${c.id})`);
    expectedDiffs.add(c.id);
  }
}

// ---------- E2 ----------
function sampleGroups() {
  const gs = Object.values(ENG.GROUPS);
  const pick = new Map();
  const add = (g) => pick.set(g.gkey, g);
  for (const ep of ["ECN 2023|U1", "EDN 2025|R1", "CCB Paris Déc. 2025|P1", "CCB Paris Nat. 2026|P1"]) gs.filter((g) => g.gkey.startsWith(ep + "|")).forEach(add);
  const byFmt = {};
  for (const g of gs) for (const d of g.items) for (const q of d.questions) {
    byFmt[q.format] = byFmt[q.format] || [];
    if (byFmt[q.format].length < 10 && !byFmt[q.format].includes(g)) { byFmt[q.format].push(g); add(g); }
  }
  const targets = new Set(KNOWN.issues.filter((x) => x.show).map((x) => x.target.split("#")[0]));
  for (const g of gs) if (g.items.some((d) => targets.has(did(d)) || d.type === "LCA")) add(g);
  return [...pick.values()];
}

test("E2 rendu identique à annales.html : groupes échantillonnés × 3 états (vierge, réponses, correction ouverte)", { skip, timeout: 600000 }, async (t) => {
  const groups = sampleGroups();
  const r = rng(9);
  const answered = randomCorr(DATA, 31, 0.8);
  const states = [
    { name: "vierge", corr: {}, revealed: [], prog: [] },
    { name: "réponses+progression", corr: answered, revealed: [], prog: DATA.filter((d) => d.questions.length > 1).map((d) => [did(d), 1 + Math.floor(r() * d.questions.length)]) },
    { name: "correction ouverte", corr: answered, revealed: DATA.map(did), prog: [] },
  ];
  const diffs = new Set();
  let n = 0;
  for (const s of states) {
    await setStateOrig(orig, s); await setStateApp(app, s);
    for (const g of groups) {
      const corpus = g.items[0].corpus;
      await origGoto(orig, { corpus, group: g.gkey });
      await appGoto(app, { corpus, group: g.gkey });
      const [o, a] = [await orig.evaluate(extractCards), await app.evaluate(extractCards)];
      assert.ok(o.length > 0, g.gkey);
      sameCards(a, o, `${s.name} ${g.gkey}`, diffs);
      n++;
    }
    assert.deepEqual(await app.evaluate(extractNav), await orig.evaluate(extractNav), s.name + " barre latérale");
  }
  t.diagnostic(`${groups.length} groupes, ${n} comparaisons, différences NUL attendues : ${[...diffs].join(", ") || "aucune dans l'échantillon"}`);
  assert.deepEqual(app.errors, []);
  assert.deepEqual(orig.errors, []);
});

test("E2 tri par item : barre latérale et cartes identiques (10 items ouverts)", { skip, timeout: 300000 }, async () => {
  const its = ENG.itemGroups(DATA.filter((d) => d.corpus === "ccb"));
  const r = rng(4);
  await setStateOrig(orig, { corr: randomCorr(DATA, 41, 1), revealed: [], prog: [] });
  await setStateApp(app, { corr: randomCorr(DATA, 41, 1), revealed: [], prog: [] });
  for (let i = 0; i < 10; i++) {
    const it = its[Math.floor(r() * its.length)].gkey;
    await origGoto(orig, { corpus: "ccb", sort: "item", openItem: it });
    await appGoto(app, { corpus: "ccb", sort: "item", openItem: it });
    assert.deepEqual(await app.evaluate(extractNav), await orig.evaluate(extractNav), it);
    sameCards(await app.evaluate(extractCards), await orig.evaluate(extractCards), it, new Set());
  }
});

// ---------- E3 : sessions d'interaction identiques ----------
async function both(fn) { await fn(orig); await fn(app); }
async function compareAll(label) {
  const [so, sa] = [await storageValue(orig), await storageValue(app)];
  assert.equal(sa, so, label + " : localStorage");
  sameCards(await app.evaluate(extractCards), await orig.evaluate(extractCards), label, new Set());
  assert.deepEqual(await app.evaluate(extractNav), await orig.evaluate(extractNav), label + " : barre latérale");
}
const sel = (id, rest) => `.card[data-id="${id}"] ${rest}`;
async function fresh() {
  await both((p) => p.evaluate(() => localStorage.removeItem("annales_corrections")));
  await orig.reload(); await app.reload();
  await app.waitForSelector("body[data-state=ready]");
  await setStateOrig(orig, { corr: {}, revealed: [], prog: [] });
}

test("E3 dossier CCB à QCM seuls : réponses, suite, Valider, correction", { skip, timeout: 120000 }, async () => {
  await fresh();
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.length >= 4 && x.questions.every((q) => q.props.length));
  const id = did(d), g = ENG.byId[id]._gk;
  await both((p) => (p === orig ? origGoto : appGoto)(p, { corpus: "ccb", group: g }));
  await compareAll("ouverture");
  for (const q of d.questions) {
    await both((p) => p.click(sel(id, `.q[data-q="${q.num}"] li[data-l="${q.props[1][0]}"]`)));
    await compareAll(`Q${q.num} répondue`);
    if (q.num < d.questions.length) { await both((p) => p.click(sel(id, '.nextwrap [data-act="next"]'))); await compareAll(`suite après Q${q.num}`); }
  }
  await both((p) => p.click(sel(id, '.nextwrap [data-act="validate"]')));
  await compareAll("validé (note visible dans la barre latérale)");
  await both((p) => p.click(sel(id, '.nextwrap [data-act="toggle"]')));
  await compareAll("correction ouverte");
  await both((p) => p.click(sel(id, '.top [data-act="toggle"]')));
  await compareAll("correction refermée");
});

test("E3 dossier CCB avec QROC : réponse rédigée, correction, auto-évaluation (validation par la correction)", { skip, timeout: 120000 }, async () => {
  await fresh();
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.some((q) => q.format === "QROC") && x.questions.length >= 4);
  const id = did(d), g = ENG.byId[id]._gk;
  await both((p) => (p === orig ? origGoto : appGoto)(p, { corpus: "ccb", group: g }));
  await compareAll("ouverture");
  for (const q of d.questions) {
    if (q.props.length) {
      await both((p) => p.click(sel(id, `.q[data-q="${q.num}"] li[data-l="${q.props[0][0]}"]`)));
      await both((p) => p.click(sel(id, `.q[data-q="${q.num}"] li[data-l="${q.props[1][0]}"]`)));
    } else {
      await both((p) => p.click(sel(id, `.q[data-q="${q.num}"] textarea.atext`)));
      await both((p) => p.keyboard.type("pneumo->thorax"));
    }
    await compareAll(`Q${q.num} répondue`);
    if (q.num < d.questions.length) { await both((p) => p.click(sel(id, '.nextwrap [data-act="next"]'))); await compareAll(`suite après Q${q.num}`); }
  }
  // Une QROC n'est « répondue » qu'après auto-évaluation : pas de bouton Valider ici (comme l'original).
  assert.equal(await app.locator(sel(id, '[data-act="validate"]')).count(), 0);
  await both((p) => p.click(sel(id, '.nextwrap [data-act="toggle"]')));
  await compareAll("correction ouverte");
  for (const qroc of d.questions.filter((q) => !q.props.length)) for (const v of ["1", "0", "0", "1"]) {
    await both((p) => p.click(sel(id, `.q[data-q="${qroc.num}"] .sbtn[data-s="${v}"]`)));
    await compareAll(`auto-évaluation Q${qroc.num} = ${v}`);
  }
  await both((p) => p.click(sel(id, '.top [data-act="toggle"]')));
  await compareAll("correction refermée");
  await both((p) => p.click(sel(id, '.top [data-act="toggle"]')));
  await compareAll("rouverte (dossier entièrement répondu : validé à l'ouverture)");
});

test("E3 bloc de QI (annales) : réponses, saisie de clé, note avec « -> », ↺", { skip, timeout: 120000 }, async () => {
  await fresh();
  const g = ENG.GROUPS["ECN 2023|U1|g1"];
  const [d1, d2] = g.items, id1 = did(d1), id2 = did(d2);
  await both((p) => (p === orig ? origGoto : appGoto)(p, { corpus: "off", group: g.gkey }));
  await both((p) => p.click(sel(id1, 'li[data-l="D"]'))); await compareAll("QI1 D");
  await both((p) => p.click(sel(id2, 'li[data-l="B"]'))); await both((p) => p.click(sel(id2, 'li[data-l="C"]'))); await compareAll("QI2 B+C");
  await both((p) => p.click(sel(id1, '.top [data-act="toggle"]'))); await compareAll("mode correction");
  await both((p) => p.click(sel(id1, 'li[data-l="D"]'))); await compareAll("clé D");
  await both((p) => p.click(sel(id1, 'li[data-l="A"]'))); await compareAll("clé A");
  await both((p) => p.click(sel(id1, "textarea.note"))); await both((p) => p.keyboard.type("PTI -> corticoïdes"));
  await compareAll("note");
  await both((p) => p.click(sel(id1, '.top [data-act="toggle"]'))); await compareAll("correction refermée");
  await both((p) => p.click(sel(id2, '.top [data-act="reset"]'))); await compareAll("↺ QI2");
});

test("E3 ↺ au milieu d'un dossier progressif, puis filtres, recherche et tri", { skip, timeout: 120000 }, async () => {
  await fresh();
  const d = DATA.find((x) => x.corpus === "off" && x.type === "DP" && x.questions[0].props.length && x.questions[1].props.length);
  const id = did(d), g = ENG.byId[id]._gk;
  await both((p) => (p === orig ? origGoto : appGoto)(p, { corpus: "off", group: g }));
  await both((p) => p.click(sel(id, '.q[data-q="1"] li[data-l="A"]')));
  await both((p) => p.click(sel(id, '.nextwrap [data-act="next"]')));
  await both((p) => p.click(sel(id, '.q[data-q="2"] li[data-l="B"]')));
  await compareAll("Q1+Q2");
  await both((p) => p.click(sel(id, '.top [data-act="reset"]'))); await compareAll("↺");
  await both((p) => p.selectOption("#mat", "Cardiologie")); await compareAll("matière");
  await both((p) => p.selectOption("#serie", "EDN 2024")); await compareAll("annale");
  await both((p) => p.fill("#q", "douleur thoracique")); await app.waitForTimeout(400); await compareAll("recherche");
  assert.equal(await app.textContent("#count"), await orig.textContent("#count"));
  await both((p) => p.click('#types [data-t="QI"]')); await compareAll("type QI retiré");
  await both((p) => p.fill("#q", "")); await app.waitForTimeout(400); await compareAll("recherche effacée");
  await both((p) => p.selectOption("#sort", "item")); await compareAll("tri par item");
  assert.ok(await app.locator("#nav .itemhead").count() > 0);
  await both((p) => p.locator("#nav .itemhead").last().click());
  await compareAll("item ouvert");
  await both((p) => p.click('#corpus [data-c="ccb"]')); await compareAll("corpus CCB");
});

test("E3 import d'un fichier : même fusion et même affichage ; QRP : seul écart voulu (plafond)", { skip, timeout: 120000 }, async () => {
  await fresh();
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "QI" && x.questions[0].format === "QRP" && x.questions[0].sol.length === 2 && x.questions[0].props.length >= 4);
  const id = did(d), g = ENG.byId[id]._gk;
  const dir = mkdtempSync(path.join(tmpdir(), "qcm-"));
  const file = path.join(dir, "import.json");
  writeFileSync(file, JSON.stringify({ [id]: { correct: {}, notes: { 1: "importé" }, answers: { 1: ["A"] } }, "EDN 2024|P1|DP|10": { correct: {}, notes: {}, answers: { 1: ["B"] }, validated: true } }));
  await both((p) => (p === orig ? origGoto : appGoto)(p, { corpus: "ccb", group: g }));
  await both((p) => p.setInputFiles("#impf", file));
  await app.waitForSelector('[data-notice="import"]');
  await orig.waitForTimeout(200);
  await compareAll("après import");
  // Plafond : 2 réponses attendues. On coche 2 autres cases que A (A déjà cochée par l'import).
  const L = d.questions[0].props.map((p) => p[0]).filter((l) => l !== "A");
  for (const l of L.slice(0, 2)) await both((p) => p.click(sel(id, `li[data-l="${l}"]`)));
  const so = JSON.parse(await storageValue(orig)), sa = JSON.parse(await storageValue(app));
  assert.deepEqual(so[id].answers[1], ["A", L[0], L[1]], "original : 3 cases");
  assert.deepEqual(sa[id].answers[1], ["A", L[0]], "app : refus de la 3e case (plafond 2)");
  assert.match(await app.textContent(sel(id, ".capmsg")), /2 réponses maximum/);
  delete so[id]; delete sa[id];
  assert.deepEqual(sa, so, "en dehors de la question plafonnée, états identiques");
});

// ---------- E10 : compatibilité dans les deux sens (même origine, même clé) ----------
const FIELDS = new Set(["correct", "notes", "answers", "atext", "self", "validated"]);

test("E10 réponses écrites par app.html lues à l'identique par annales.html (et non réécrites au chargement)", { skip, timeout: 120000 }, async () => {
  const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
  const a = await openPage(ctx, env.base + "/app.html?debug");
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.length >= 3 && x.questions.every((q) => q.props.length));
  const id = did(d), g = ENG.byId[id]._gk;
  await appGoto(a, { corpus: "ccb", group: g });
  for (const q of d.questions) {
    await a.click(sel(id, `.q[data-q="${q.num}"] li[data-l="${q.sol[0]}"]`));
    if (q.num < d.questions.length) await a.click(sel(id, '.nextwrap [data-act="next"]'));
  }
  await a.click(sel(id, '.nextwrap [data-act="validate"]'));
  const off = ENG.GROUPS["ECN 2023|U1|g1"], oid = did(off.items[0]);
  await appGoto(a, { corpus: "off", group: off.gkey });
  await a.click(sel(oid, 'li[data-l="C"]'));
  await a.click(sel(oid, '.top [data-act="toggle"]'));
  await a.click(sel(oid, 'li[data-l="D"]'));
  await a.click(sel(oid, "textarea.note")); await a.keyboard.type("clé saisie");
  const saved = await storageValue(a);
  for (const c of Object.values(JSON.parse(saved))) for (const k of Object.keys(c)) assert.ok(FIELDS.has(k), "champ inconnu de l'original : " + k);
  // Progression et correction ouverte ne sont pas enregistrées (ni ici ni dans l'original) :
  // on compare donc l'état tel qu'il se présente à la réouverture.
  await a.evaluate(() => { window.__qcm.engine.revealed.clear(); window.__qcm.engine.prog.clear(); });
  const appViews = [];
  for (const [corpus, gk] of [["ccb", g], ["off", off.gkey]]) {
    await appGoto(a, { corpus, group: gk }); appViews.push(await a.evaluate(extractCards));
  }
  const o = await openPage(ctx, env.base + "/annales.html");
  assert.equal(await storageValue(o), saved, "annales.html ne réécrit pas au chargement");
  const views = [];
  for (const [corpus, gk] of [["ccb", g], ["off", off.gkey]]) { await origGoto(o, { corpus, group: gk }); views.push(await o.evaluate(extractCards)); }
  sameCards(appViews[0], views[0], "DP CCB relu par l'original", new Set());
  sameCards(appViews[1], views[1], "QI annales relu par l'original", new Set());
  const nav = await o.evaluate(extractNav);
  assert.ok(nav.length > 0);
  assert.deepEqual(o.errors, []);
  await ctx.close();
});

test("E10 réponses écrites par annales.html lues à l'identique par app.html (et non réécrites au chargement)", { skip, timeout: 120000 }, async () => {
  const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
  const o = await openPage(ctx, env.base + "/annales.html");
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.some((q) => !q.props.length));
  const id = did(d), g = ENG.byId[id]._gk;
  await origGoto(o, { corpus: "ccb", group: g });
  for (const q of d.questions) {
    if (q.props.length) await o.click(sel(id, `.q[data-q="${q.num}"] li[data-l="A"]`));
    else { await o.click(sel(id, `.q[data-q="${q.num}"] textarea.atext`)); await o.keyboard.type("texte libre"); }
    if (q.num < d.questions.length) await o.click(sel(id, '.nextwrap [data-act="next"]'));
  }
  await o.click(sel(id, '.top [data-act="toggle"]'));
  const qroc = d.questions.find((q) => !q.props.length);
  await o.click(sel(id, `.q[data-q="${qroc.num}"] .sbtn[data-s="1"]`));
  await o.click(sel(id, '.top [data-act="toggle"]'));
  const saved = await storageValue(o);
  await o.evaluate(() => { prog.clear(); revealed.clear(); });   // état de réouverture (non enregistré)  eslint-disable-line no-undef
  await origGoto(o, { corpus: "ccb", group: g });
  const ov = await o.evaluate(extractCards), onav = await o.evaluate(extractNav);
  const a = await openPage(ctx, env.base + "/app.html?debug");
  assert.equal(await storageValue(a), saved, "app.html ne réécrit pas au chargement");
  await appGoto(a, { corpus: "ccb", group: g });
  sameCards(await a.evaluate(extractCards), ov, "relu par app.html", new Set());
  assert.deepEqual(await a.evaluate(extractNav), onav);
  assert.deepEqual(a.errors, []);
  await ctx.close();
});
