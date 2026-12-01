// Performance : temps mesurés dans app.html ET dans annales.html pour les mêmes gestes,
// à vitesse normale puis avec un processeur ralenti 4× (approximation grossière d'un iPad ancien).
// Vérifie aussi qu'un toucher ne reconstruit QU'UNE carte (pas toute la page).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { skip, setup, openPage, IPAD_LANDSCAPE, origGoto, appGoto } from "./_setup.js";
import { loadExtracted, did } from "../helpers.js";
import { createEngine } from "../../js/engine.js";

const { DATA, ITITLES } = loadExtracted();
const ENG = createEngine(DATA, ITITLES, {});
let env;
before(async () => { if (!skip) env = await setup(); });
after(async () => { if (env) await env.close(); });

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const bigDP = DATA.filter((d) => d.type === "DP").sort((a, b) => b.questions.length - a.questions.length)[0];
const bigLCA = DATA.filter((d) => d.type === "LCA").sort((a, b) => b.questions.length - a.questions.length)[0];
const bigQI = Object.values(ENG.GROUPS).filter((g) => g.type === "QI").sort((a, b) => b.items.length - a.items.length)[0];

/** Durée synchrone d'un clic + mise en page forcée, médiane de n essais (clic aller-retour). */
const timeClick = (page, selector, n = 6) => page.evaluate(({ selector, n }) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const el = document.querySelector(selector);
    const t0 = performance.now(); el.click(); void document.body.offsetHeight; out.push(performance.now() - t0);
  }
  return out;
}, { selector, n });

async function scenarios(page, isApp) {
  const go = isApp ? appGoto : origGoto;
  const res = {};
  const prep = (id, n) => page.evaluate(({ id, n, isApp }) => {
    const p = isApp ? window.__qcm.engine.prog : prog;                     // eslint-disable-line no-undef
    p.set(id, n);
  }, { id, n, isApp });
  // DP le plus long, toutes questions affichées
  await prep(did(bigDP), bigDP.questions.length);
  await go(page, { corpus: bigDP.corpus, group: ENG.byId[did(bigDP)]._gk });
  const lastQ = bigDP.questions[bigDP.questions.length - 1];
  res[`toucher (DP ${bigDP.questions.length} questions)`] = median(await timeClick(page, `.card[data-id="${did(bigDP)}"] .q[data-q="${lastQ.num}"] li[data-l="A"]`));
  await prep(did(bigLCA), bigLCA.questions.length);
  await go(page, { corpus: "ccb", group: ENG.byId[did(bigLCA)]._gk });
  res[`toucher (LCA ${bigLCA.questions.length} questions)`] = median(await timeClick(page, `.card[data-id="${did(bigLCA)}"] .q[data-q="1"] li[data-l="A"]`));
  await go(page, { corpus: bigQI.items[0].corpus, group: bigQI.gkey });
  const lastQI = did(bigQI.items[bigQI.items.length - 1]);
  res[`toucher (bloc de ${bigQI.items.length} QI)`] = median(await timeClick(page, `.card[data-id="${lastQI}"] li[data-l="A"]`));
  // filtre matière et frappe dans la recherche (sans le délai de 150 ms de app.html)
  res["changement de matière"] = median(await page.evaluate((isApp) => {
    const out = [];
    for (const m of ["Cardiologie", "", "Pneumologie", ""]) {
      const t0 = performance.now();
      if (isApp) window.__qcm.commands.setFilter({ kind: "mat", value: m });
      else { const s = document.getElementById("mat"); s.value = m; s.dispatchEvent(new Event("change")); }
      void document.body.offsetHeight; out.push(performance.now() - t0);
    }
    return out;
  }, isApp));
  res["frappe dans la recherche"] = median(await page.evaluate((isApp) => {
    const out = [];
    for (const q of ["p", "pn", "pne", ""]) {
      const t0 = performance.now();
      if (isApp) window.__qcm.commands.setFilter({ kind: "q", value: q });
      else { const s = document.getElementById("q"); s.value = q; s.dispatchEvent(new Event("input")); }
      void document.body.offsetHeight; out.push(performance.now() - t0);
    }
    return out;
  }, isApp));
  return res;
}

test("Performance : app.html vs annales.html, vitesse normale et processeur ralenti 4×", { skip, timeout: 300000 }, async (t) => {
  const rows = [];
  for (const rate of [1, 4]) {
    const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
    const out = {};
    for (const [name, url] of [["annales.html", "/annales.html"], ["app.html", "/app.html?debug"]]) {
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate });
      const t0 = Date.now();
      await page.goto(env.base + url);
      if (name === "app.html") await page.waitForSelector("body[data-state=ready]"); else await page.waitForSelector("#detail .card");
      const start = Date.now() - t0;
      out[name] = { "démarrage (jusqu'au 1er dossier affiché)": start, ...(await scenarios(page, name === "app.html")) };
      await page.close();
    }
    for (const k of Object.keys(out["app.html"])) rows.push(`${rate}× | ${k} | ${Math.round(out["annales.html"][k])} ms | ${Math.round(out["app.html"][k])} ms`);
    if (rate === 1) {
      for (const k of Object.keys(out["app.html"]).filter((k) => k.startsWith("toucher"))) assert.ok(out["app.html"][k] < 100, `${k} : ${out["app.html"][k]} ms`);
    }
    await ctx.close();
  }
  t.diagnostic("CPU | geste | annales.html | app.html");
  for (const r of rows) t.diagnostic(r);
});

test("Rendu ciblé : un toucher remplace une seule carte et ne reconstruit pas la barre latérale", { skip }, async () => {
  const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
  const page = await openPage(ctx, env.base + "/app.html?debug");
  await appGoto(page, { corpus: bigQI.items[0].corpus, group: bigQI.gkey });
  const id = did(bigQI.items[3]);
  const rec = await page.evaluate((id) => {
    const counts = { detailAdded: 0, detailRemoved: 0, navStructure: 0 };
    const mo1 = new MutationObserver((ms) => ms.forEach((m) => { counts.detailAdded += m.addedNodes.length; counts.detailRemoved += m.removedNodes.length; }));
    const mo2 = new MutationObserver((ms) => { counts.navStructure += ms.length; });
    mo1.observe(document.getElementById("detail"), { childList: true });
    mo2.observe(document.querySelector("#nav .navlist"), { childList: true });
    const others = [...document.querySelectorAll("#detail .card")].filter((c) => c.dataset.id !== id);
    document.querySelector(`.card[data-id="${id}"] li[data-l="B"]`).click();
    const kept = others.every((c) => c.isConnected);
    return new Promise((r) => setTimeout(() => { mo1.disconnect(); mo2.disconnect(); r({ ...counts, kept, cards: document.querySelectorAll("#detail .card").length }); }, 50));
  }, id);
  assert.deepEqual(rec, { detailAdded: 1, detailRemoved: 1, navStructure: 0, kept: true, cards: bigQI.items.length });
  await ctx.close();
});
