// E1, E4, E5, E6, E7, E8, E9 : comportement de app.html dans le navigateur.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { skip, setup, openPage, IPAD_PORTRAIT, IPAD_LANDSCAPE, PHONE, appGoto, storageValue } from "./_setup.js";
import { loadExtracted, readJson, rel, did } from "../helpers.js";
import { createEngine } from "../../js/engine.js";

const { DATA, ITITLES } = loadExtracted();
const ENG = createEngine(DATA, ITITLES, {});      // uniquement pour choisir des dossiers
const KNOWN = readJson("data/known-issues.json");
let env;
before(async () => { if (!skip) env = await setup(); });
after(async () => { if (env) await env.close(); });

const APP = () => env.base + "/app.html?debug";
async function ctxPage(opts = IPAD_LANDSCAPE, url = APP(), init = null) {
  const ctx = await env.browser.newContext(opts);
  if (init) await ctx.addInitScript(init);
  const page = await openPage(ctx, url);
  return { ctx, page };
}
const sel = (id, rest) => `.card[data-id="${id}"] ${rest}`;

// ---------- E1 ----------
test("E1 démarrage : même compteur que l'original, aucune erreur, intégrité vérifiée", { skip }, async (t) => {
  const { ctx, page } = await ctxPage();
  const ms = await page.evaluate(() => performance.now());
  assert.equal(await page.getAttribute("body", "data-state"), "ready");
  assert.equal(await page.getAttribute("body", "data-integrity"), "verified");
  const orig = await openPage(ctx, env.base + "/annales.html");
  assert.equal(await page.textContent("#count"), await orig.textContent("#count"));
  assert.equal(await page.textContent("#count"), "994 dossiers · 1836 questions");
  assert.deepEqual(page.errors, []);
  t.diagnostic(`prêt en ${Math.round(ms)} ms (Chromium, serveur local)`);
  await ctx.close();
});

// ---------- E4 ----------
test("E4 dossier progressif : suite, ↺, réponses antérieures modifiables, rechargement", { skip }, async () => {
  const { ctx, page } = await ctxPage();
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.length >= 3 && x.questions.slice(0, 2).every((q) => q.props.length));
  const id = did(d), g = ENG.byId[id]._gk;
  await appGoto(page, { corpus: "ccb", group: g });
  assert.equal(await page.locator(sel(id, ".q")).count(), 1, "Q1 seule");
  await page.click(sel(id, '.q[data-q="1"] li[data-l="A"]'));
  await page.click(sel(id, '.nextwrap [data-act="next"]'));
  assert.equal(await page.locator(sel(id, ".q")).count(), 2);
  await page.click(sel(id, '.q[data-q="1"] li[data-l="B"]'));          // Q1 reste modifiable (comme l'original)
  assert.equal(await page.getAttribute(sel(id, '.q[data-q="1"] li[data-l="B"]'), "aria-checked"), "true");
  await page.click(sel(id, '.top [data-act="reset"]'));
  assert.equal(await page.locator(sel(id, ".q")).count(), 1, "↺ : retour à Q1");
  assert.equal(await page.locator(sel(id, "li.picked")).count(), 0);
  await page.click(sel(id, '.q[data-q="1"] li[data-l="C"]'));
  await page.click(sel(id, '.nextwrap [data-act="next"]'));
  const url = page.url();
  assert.match(url, /#c=ccb&s=annale&g=/);
  await page.reload(); await page.waitForSelector("body[data-state=ready]");
  assert.ok(await page.locator(sel(id, "")).count() === 1, "même dossier rouvert depuis l'adresse");
  assert.equal(await page.locator(sel(id, ".q")).count(), 1, "progression non enregistrée : Q1 (comme l'original)");
  assert.equal(await page.getAttribute(sel(id, '.q[data-q="1"] li[data-l="C"]'), "aria-checked"), "true", "réponse enregistrée");
  await ctx.close();
});

// ---------- E5 ----------
test("E5 images : les 291 références se chargent et se décodent depuis app.html", { skip, timeout: 120000 }, async () => {
  const { ctx, page } = await ctxPage();
  const srcs = DATA.flatMap((d) => [...d.dimages, ...d.questions.flatMap((q) => q.images)]);
  assert.equal(srcs.length, 291);
  const bad = await page.evaluate(async (list) => {
    const out = [];
    for (const s of list) {
      const img = new Image(); img.src = s;
      try { await img.decode(); if (!img.naturalWidth) out.push(s); } catch { out.push(s); }
    }
    return out;
  }, srcs);
  assert.deepEqual(bad, []);
  await ctx.close();
});

test("E5 images affichées dans les cartes : bons chemins, toutes visibles (corrections ouvertes)", { skip, timeout: 300000 }, async (t) => {
  const { ctx, page } = await ctxPage();
  await page.evaluate(() => { const e = window.__qcm.engine; for (const d of e.DATA) e.revealed.add(e.did(d)); });
  const groups = Object.values(ENG.GROUPS).filter((g) => g.items.some((d) => d.dimages.length || d.questions.some((q) => q.images.length)));
  const seen = new Set();
  for (const g of groups) {
    await appGoto(page, { corpus: g.items[0].corpus, group: g.gkey });
    const res = await page.evaluate(async () => {
      const out = [];
      for (const img of document.querySelectorAll("#detail img.fig")) {
        img.loading = "eager";
        if (!img.complete) await new Promise((r) => { img.onload = img.onerror = r; });
        out.push({ src: img.getAttribute("src"), w: img.naturalWidth });
      }
      return out;
    });
    for (const r of res) { assert.ok(r.w > 0, r.src); seen.add(r.src); }
  }
  assert.equal(seen.size, 291);
  t.diagnostic(`${groups.length} groupes avec images, ${seen.size} images vues`);
  await ctx.close();
});

test("E5 visionneuse interne : ouverture, Échap, focus rendu, aucune navigation ; image manquante signalée", { skip }, async () => {
  const { ctx, page } = await ctxPage();
  const d = DATA.find((x) => x.corpus === "off" && x.type === "QI" && x.questions[0].images.length);
  const id = did(d);
  await appGoto(page, { corpus: "off", group: ENG.byId[id]._gk });
  const url = page.url();
  await page.click(sel(id, ".figbtn"));
  assert.equal(await page.locator("dialog.viewer[open]").count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.v), "close");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("dialog.viewer[open]").count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains("figbtn")), true);
  assert.equal(page.url(), url);
  assert.equal(page.context().pages().length, 1, "aucun nouvel onglet");
  await page.route("**/" + d.questions[0].images[0], (r) => r.fulfill({ status: 404, body: "" }));
  await page.evaluate(() => window.__qcm.bus.emit("all"));
  await page.waitForSelector(sel(id, ".figmissing"));
  assert.match(await page.textContent(sel(id, ".figmissing")), new RegExp(d.questions[0].images[0].replace(/[.]/g, "\\.")));
  await ctx.close();
});

// ---------- E6 ----------
test("E6 données injoignables : écran d'erreur, puis « Réessayer » fonctionne", { skip }, async () => {
  const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
  await ctx.route("**/data/questions.json", (r) => r.abort());
  const page = await openPage(ctx, APP());
  assert.equal(await page.getAttribute(".fatal", "data-error"), "network");
  assert.equal(await page.locator(".card").count(), 0);
  await ctx.unroute("**/data/questions.json");
  await page.click(".fatal button");
  await page.waitForSelector("body[data-state=ready]");
  assert.ok(await page.locator(".card").count() > 0);
  await ctx.close();
});

test("E6 données altérées (même taille) : intégrité « mismatch », AUCUNE question affichée", { skip }, async () => {
  const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
  const buf = Buffer.from(readFileSync(rel("data/questions.json")));
  buf[100] = buf[100] === 0x41 ? 0x42 : 0x41;
  await ctx.route("**/data/questions.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: buf }));
  const page = await openPage(ctx, APP());
  assert.equal(await page.getAttribute(".fatal", "data-error"), "integrity-mismatch");
  assert.equal(await page.locator(".card, .navitem").count(), 0);
  assert.equal(await page.getAttribute("body", "data-state"), "error");
  await ctx.close();
});

test("E6 intégrité invérifiable en dev : bandeau visible et permanent", { skip }, async () => {
  const { ctx, page } = await ctxPage(IPAD_LANDSCAPE, APP(), () => Object.defineProperty(window, "isSecureContext", { value: false }));
  assert.equal(await page.getAttribute("body", "data-integrity"), "unverifiable");
  const n = page.locator('[data-notice="integrity"]');
  assert.equal(await n.count(), 1);
  assert.ok(await n.isVisible());
  assert.equal(await n.locator(".nclose").count(), 0, "non refermable");
  await ctx.close();
});

test("E6 production simulée : https vérifié = OK ; http sur un vrai nom de domaine = refus", { skip }, async () => {
  const ctx = await env.browser.newContext(IPAD_LANDSCAPE);
  await ctx.route(/^https?:\/\/qcm\.example\.test\//, async (r) => {
    const u = new URL(r.request().url());
    const resp = await ctx.request.get(env.base + u.pathname);
    await r.fulfill({ response: resp });
  });
  const ok = await openPage(ctx, "https://qcm.example.test/app.html");
  assert.equal(await ok.getAttribute("body", "data-state"), "ready");
  assert.equal(await ok.getAttribute("body", "data-integrity"), "verified");
  const ko = await openPage(ctx, "http://qcm.example.test/app.html");
  assert.equal(await ko.getAttribute(".fatal", "data-error"), "insecure");
  assert.equal(await ko.locator(".card").count(), 0);
  await ctx.close();
});

test("E6 localStorage inaccessible : avertissement, application utilisable", { skip }, async () => {
  const { ctx, page } = await ctxPage(IPAD_LANDSCAPE, APP(),
    () => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("refusé", "SecurityError"); } }));
  assert.equal(await page.getAttribute("body", "data-state"), "ready");
  assert.equal(await page.locator('[data-notice="storage-storage-unavailable"]').count(), 1);
  await page.locator(".props.quiz li").first().click();
  assert.equal(await page.locator(".props.quiz li.picked").count(), 1, "la réponse s'affiche");
  assert.equal(await page.locator('[data-notice="save"]').count(), 1, "non-enregistrement signalé");
  await ctx.close();
});

test("E6 quota plein : réponse affichée, non-enregistrement signalé, rien d'écrasé", { skip }, async () => {
  const { ctx, page } = await ctxPage(IPAD_LANDSCAPE, APP(), () => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("annales_corrections", '{"X|1|QI|1":{"notes":{"1":"ancienne"}}}'); sessionStorage.setItem("seeded", "1"); }
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "annales_corrections") throw new DOMException("plein", "QuotaExceededError");
      return set.call(this, k, v);
    };
  });
  await page.locator(".props.quiz li").first().click();
  assert.equal(await page.locator(".props.quiz li.picked").count(), 1);
  assert.match(await page.textContent('[data-notice="save"]'), /NON enregistrées \(espace de stockage plein\)/);
  assert.equal(await storageValue(page), '{"X|1|QI|1":{"notes":{"1":"ancienne"}}}');
  await ctx.close();
});

test("E6 sauvegarde illisible : copie de secours exacte, avertissement, démarrage sans réponses", { skip }, async () => {
  const { ctx, page } = await ctxPage(IPAD_LANDSCAPE, APP(), () => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("annales_corrections", "{cassé"); sessionStorage.setItem("seeded", "1"); }
  });
  assert.equal(await page.locator('[data-notice="storage-corrupt-saved"]').count(), 1);
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("annales_corrections.secours.")));
  assert.equal(keys.length, 1);
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), keys[0]), "{cassé");
  await ctx.close();
});

test("E6 import invalide : message d'erreur, réponses existantes intactes", { skip }, async () => {
  const { ctx, page } = await ctxPage();
  await page.locator(".props.quiz li").first().click();
  const before = await storageValue(page);
  const dir = mkdtempSync(path.join(tmpdir(), "qcm-"));
  for (const [name, body] of [["a.json", "{pas du json"], ["b.json", '{"x":{"answers":"A"}}'], ["c.json", "[]"]]) {
    const f = path.join(dir, name); writeFileSync(f, body);
    await page.setInputFiles("#impf", f);
    await page.waitForSelector('[data-notice="import"].n-error');
    assert.match(await page.textContent('[data-notice="import"]'), /Import refusé.*n'ont pas été modifiées/s);
    assert.equal(await storageValue(page), before, name);
    assert.equal(await page.locator(".props.quiz li.picked").count(), 1);
  }
  await ctx.close();
});

// ---------- E7 ----------
async function ipadChecks(page, label) {
  const r = await page.evaluate(() => {
    const vis = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    const small = [];
    for (const el of document.querySelectorAll("button, select, input:not([type=file]), textarea, [role=checkbox], summary")) {
      if (!vis(el) || el.closest(".sr-only")) continue;
      const hgt = el.getBoundingClientRect().height;
      const min = el.tagName === "SUMMARY" ? 44 : 44;
      if (hgt < min - 0.5) small.push(`${el.tagName}.${el.className} ${Math.round(hgt)}px`);
    }
    const fonts = [...document.querySelectorAll("select, input, textarea")].filter(vis).map((el) => [el.tagName + "#" + el.id + "." + el.className, parseFloat(getComputedStyle(el).fontSize)]).filter(([, f]) => f < 16);
    return { hscroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, small, fonts };
  });
  assert.ok(r.hscroll <= 0, `${label} : défilement horizontal de ${r.hscroll}px`);
  assert.deepEqual(r.small, [], `${label} : cibles < 44 px`);
  assert.deepEqual(r.fonts, [], `${label} : champs < 16 px`);
}

for (const [name, opts] of [["iPad portrait 820×1180", IPAD_PORTRAIT], ["iPad paysage 1180×820", IPAD_LANDSCAPE], ["téléphone 390×844", PHONE]]) {
  test(`E7 ${name} : pas de défilement horizontal, champs ≥ 16 px, cibles ≥ 44 px`, { skip, timeout: 120000 }, async () => {
    const { ctx, page } = await ctxPage(opts);
    await ipadChecks(page, "accueil");
    const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.some((q) => !q.props.length) && x.questions.some((q) => q.images.length));
    await page.evaluate((id) => window.__qcm.engine.revealed.add(id), did(d));
    await appGoto(page, { corpus: "ccb", group: ENG.byId[did(d)]._gk });
    await ipadChecks(page, "correction ouverte (QROC, notes, images)");
    const lca = DATA.find((x) => x.type === "LCA");
    await appGoto(page, { corpus: "ccb", group: ENG.byId[did(lca)]._gk });
    await ipadChecks(page, "LCA");
    await ctx.close();
  });
}

test("E7 iPad portrait : tiroir des dossiers accessible ; un toucher coche une proposition", { skip }, async () => {
  const { ctx, page } = await ctxPage(IPAD_PORTRAIT);
  assert.equal(await page.isVisible("#nav"), false);
  await page.tap("#navtoggle");
  assert.equal(await page.isVisible("#nav .navitem"), true);
  assert.equal(await page.getAttribute("#navtoggle", "aria-expanded"), "true");
  const target = page.locator("#nav .navitem[data-gk]").nth(3);
  const gk = await target.getAttribute("data-gk");
  await target.tap();
  assert.equal(await page.isVisible("#nav"), false, "le tiroir se referme");
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get("g"), gk, "dossier choisi (adresse)");
  const li = page.locator(".props.quiz li").first();
  await li.tap();
  assert.equal(await li.getAttribute("aria-checked"), "true");
  await ctx.close();
});

// ---------- E8 ----------
test("E8 écarts voulus : plafond QRP, mention TCS, avertissements des problèmes connus (dépliables)", { skip }, async () => {
  const { ctx, page } = await ctxPage();
  const qrp = DATA.find((x) => x.corpus === "ccb" && x.type === "QI" && x.questions[0].format === "QRP" && x.questions[0].sol.length === 2);
  const id = did(qrp);
  await appGoto(page, { corpus: "ccb", group: ENG.byId[id]._gk });
  assert.equal(await page.textContent(sel(id, ".hint.cap")), "2 réponses attendues");
  for (const l of ["A", "B", "C"]) await page.click(sel(id, `li[data-l="${l}"]`));
  assert.equal(await page.locator(sel(id, "li.picked")).count(), 2);
  assert.match(await page.textContent(sel(id, ".capmsg")), /décochez une case/);
  await page.click(sel(id, 'li[data-l="B"]')); await page.click(sel(id, 'li[data-l="C"]'));
  assert.deepEqual(await page.locator(sel(id, "li.picked")).evaluateAll((els) => els.map((e) => e.dataset.l)), ["A", "C"], "remplacement");
  const tcs = DATA.find((x) => x.corpus === "ccb" && x.questions.some((q) => q.format === "QTCS"));
  await page.evaluate((i) => window.__qcm.engine.revealed.add(i), did(tcs));
  await appGoto(page, { corpus: "ccb", group: ENG.byId[did(tcs)]._gk });
  assert.match(await page.textContent(sel(did(tcs), ".hint.approx")), /Barème approximatif/);
  // Problèmes connus : toutes les entrées affichables apparaissent sur la bonne carte / question, repliées.
  const shown = KNOWN.issues.filter((x) => x.show);
  const byGroup = new Map();
  for (const x of shown) { const d = ENG.byId[x.target.split("#")[0]]; (byGroup.get(d._gk) || byGroup.set(d._gk, []).get(d._gk)).push(x); }
  await page.evaluate(() => { const e = window.__qcm.engine; for (const d of e.DATA) e.revealed.add(e.did(d)); });
  let count = 0;
  for (const [gk, list] of byGroup) {
    await appGoto(page, { corpus: ENG.GROUPS[gk].items[0].corpus, group: gk });
    for (const x of list) {
      const [dId, qn] = x.target.split("#");
      const box = qn ? sel(dId, `.q[data-q="${qn}"] > details.issues`) : sel(dId, ".body > details.issues");
      assert.equal(await page.locator(box).count(), 1, x.target);
      assert.equal(await page.locator(box).getAttribute("open"), null, "replié par défaut");
      assert.equal(await page.locator(`${box} li[data-issue="${x.id}"]`).count() >= 1, true, x.id + " " + x.target);
      count++;
    }
  }
  assert.equal(count, shown.length);
  const d4 = sel("CCB Paris Nat. 2026|P1|QI|30", '.q[data-q="1"] > details.issues');
  await appGoto(page, { corpus: "ccb", group: ENG.byId["CCB Paris Nat. 2026|P1|QI|30"]._gk });
  await page.click(d4 + " > summary");
  assert.match(await page.textContent(d4), /Contenu \(D4\).*sans correction/s);
  assert.equal(await page.locator(sel("CCB Paris Nat. 2026|P1|QI|30", "li.prop .ptxt")).evaluateAll((els) => els.map((e) => e.textContent).join("")), "", "texte d'origine (vide) conservé");
  assert.equal(await page.locator(sel("ECN 2023|U1|QI|1", "details.issues")).count(), 0, "pas d'avertissement sans problème connu");
  await ctx.close();
});

test("E8 export : fichier identique à celui de annales.html pour les mêmes réponses", { skip }, async () => {
  const ctx = await env.browser.newContext({ ...IPAD_LANDSCAPE, acceptDownloads: true });
  const page = await openPage(ctx, APP());
  for (const li of await page.locator(".props.quiz li").all().then((a) => a.slice(0, 6))) await li.click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#exp")]);
  assert.equal(dl.suggestedFilename(), "corrections_annales.json");
  const appFile = readFileSync(await dl.path(), "utf8");
  const orig = await openPage(ctx, env.base + "/annales.html");
  const [dl2] = await Promise.all([orig.waitForEvent("download"), orig.click("#exp")]);
  assert.equal(appFile, readFileSync(await dl2.path(), "utf8"));
  assert.equal(appFile, JSON.stringify(JSON.parse(await storageValue(page)), null, 2));
  await ctx.close();
});

// ---------- E9 ----------
const UNNAMED = /^\s*- (button|checkbox|textbox|combobox|searchbox|link)(\s*\[[^\]]*\])?\s*(:|$)/;

test("E9 clavier seul : Tab jusqu'à une proposition, Espace coche, Entrée ouvre la correction, focus visible", { skip }, async () => {
  const { ctx, page } = await ctxPage();
  let found = false;
  for (let i = 0; i < 80 && !found; i++) {
    await page.keyboard.press("Tab");
    found = await page.evaluate(() => document.activeElement.matches("li.prop[role=checkbox]"));
  }
  assert.ok(found, "proposition atteinte au clavier");
  const outline = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, parseFloat(s.outlineWidth)]; });
  assert.notEqual(outline[0], "none"); assert.ok(outline[1] >= 2, "contour de focus visible");
  await page.keyboard.press("Space");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-checked")), "true", "Espace coche et le focus reste sur la proposition");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-checked")), "false", "Entrée décoche");
  const card = await page.evaluate(() => document.activeElement.closest(".card").dataset.id);
  await page.focus(sel(card, '.top [data-act="toggle"]'));
  await page.keyboard.press("Enter");
  assert.equal(await page.getAttribute(sel(card, '.top [data-act="toggle"]'), "aria-expanded"), "true");
  await ctx.close();
});

test("E9 noms accessibles : aucun bouton, case, champ ou menu sans nom (accueil, correction, tiroir, visionneuse)", { skip }, async () => {
  const { ctx, page } = await ctxPage(IPAD_PORTRAIT);
  const check = async (label) => {
    const snap = await page.locator("body").ariaSnapshot();
    const bad = snap.split("\n").filter((l) => UNNAMED.test(l));
    assert.deepEqual(bad, [], label);
  };
  await check("accueil");
  const d = DATA.find((x) => x.corpus === "ccb" && x.type === "DP" && x.questions.some((q) => !q.props.length) && x.questions.some((q) => q.images.length));
  await page.evaluate((id) => window.__qcm.engine.revealed.add(id), did(d));
  await appGoto(page, { corpus: "ccb", group: ENG.byId[did(d)]._gk });
  await check("correction ouverte");
  await page.click("#navtoggle");
  await check("tiroir ouvert");
  await page.keyboard.press("Escape");
  await page.click(".figbtn");
  await check("visionneuse");
  await ctx.close();
});
