// U4, U5, U6 : comparaison avec le code ORIGINAL de annales.html exécuté dans un bac à sable.
// Référence = sortie de l'original (sa variable st, son render(), son card()), lue par un
// analyseur HTML propre aux tests. Les valeurs attendues ne sont jamais calculées avec le
// nouveau code ; le nouveau code est seulement l'objet du test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadOriginal, loadExtracted, randomCorr, rng, did, parseHtml, findAll, byClass, classes, textOf } from "../helpers.js";
import { createEngine } from "../../js/engine.js";
import { baseSet, results, serieOptions, epOptions, matOptions, createSearchIndex, TYPES } from "../../js/filters.js";
import { buildNav, cardModel } from "../../js/models.js";

const o = loadOriginal();
const { DATA, ITITLES } = loadExtracted();
const CORR = {};
const e = createEngine(DATA, ITITLES, CORR);
const textIdx = createSearchIndex(e);
const oProg = o.run("prog"), oRevealed = o.run("revealed");

function setCorrBoth(state) {
  for (const k of Object.keys(CORR)) delete CORR[k];
  Object.assign(CORR, structuredClone(state));
  o.setCorr(state);
}
function setOrigFilters(f) {
  o.run(`(s)=>{const f=JSON.parse(s);Object.assign(st,f);st.types=new Set(f.types);}`)(JSON.stringify({ ...f, types: [...f.types] }));
}
const options = (html) => [...html.matchAll(/<option(?: value="([^"]*)")?>([^<]*)<\/option>/g)]
  .map((m) => ({ value: m[1] ?? m[2], text: m[2].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">") }));

// ---------------- U4 : filtres ----------------
const TYPESETS = [TYPES, [], ["QI"], ["DP", "KFP"], ["TCS", "LCA", "DP"]];
const TERMS = ["", "Cœur", "COEUR", "épilepsie", "EPILEPSIE", "ecg", "pneumothorax", "  ", "a", "→", "qrm", "zzzz-introuvable"];

test("U4 filtres : mêmes dossiers, mêmes menus et mêmes compteurs par matière que l'original", () => {
  let n = 0;
  for (const corpus of ["off", "ccb"]) {
    const series = ["", ...serieOptions(DATA, { corpus })];
    for (const serie of series) {
      const eps = ["", ...epOptions(DATA, { corpus, serie })];
      for (const ep of eps) for (const types of TYPESETS) for (const mat of ["", "Cardiologie", "Psychiatrie-Addictologie", "Inexistante"]) {
        const f = { corpus, serie, ep, q: "", mat, types: new Set(types), sort: "annale" };
        setOrigFilters(f);
        o.run("fillSerie(); fillEp(); fillMat();");
        const origIds = o.run("JSON.stringify(baseSet().filter(d=>!st.mat||d.mats.includes(st.mat)).map(d=>d._i))");
        const base = baseSet(DATA, f, textIdx);
        assert.equal(JSON.stringify(results(base, f).map((d) => d._i)), origIds, JSON.stringify({ corpus, serie, ep, types, mat }));
        const om = options(o.written("mat", "innerHTML")).slice(1);
        assert.deepEqual(matOptions(base, f).map(([m, c]) => ({ value: m, text: `${m} (${c})` })), om);
        assert.deepEqual(serieOptions(DATA, f), options(o.written("serie", "innerHTML")).slice(1).map((x) => x.text));
        assert.deepEqual(epOptions(DATA, f), options(o.written("ep", "innerHTML")).slice(1).map((x) => x.text));
        n++;
      }
    }
  }
  assert.ok(n > 300, n + " combinaisons");
});

test("U4 recherche plein texte : mêmes résultats que l'original (accents, casse, espaces)", () => {
  for (const corpus of ["off", "ccb"]) for (const q of TERMS) for (const serie of ["", serieOptions(DATA, { corpus })[1]]) {
    const f = { corpus, serie, ep: "", q, mat: "", types: new Set(TYPES), sort: "annale" };
    setOrigFilters(f);
    const origIds = o.run("JSON.stringify(baseSet().map(d=>d._i))");
    assert.equal(JSON.stringify(baseSet(DATA, f, textIdx).map((d) => d._i)), origIds, `${corpus} « ${q} » ${serie}`);
  }
});

// ---------------- U5 : barre latérale ----------------
function origNav() {
  const tree = parseHtml(o.written("nav", "innerHTML"));
  const out = [];
  for (const n of findAll(tree, (x) => classes(x).includes("navhead") || classes(x).includes("navitem"))) {
    const cl = classes(n);
    if (cl.includes("navhead")) { out.push({ kind: "head", label: textOf(n) }); continue; }
    const nb = findAll(n, byClass("nb"))[0];
    const lbl = findAll(n, byClass("itlbl"))[0];
    out.push({
      kind: cl.includes("itemhead") ? "itemhead" : cl.includes("sub") ? "sub" : "group",
      key: n.attrs["data-gk"] || n.attrs["data-it"],
      label: lbl ? textOf(lbl) : textOf(n).slice(0, textOf(n).length - textOf(nb).length),
      type: (cl.find((c) => c.startsWith("t-")) || "").slice(2),
      status: cl.includes("gdone") ? "gdone" : cl.includes("gpart") ? "gpart" : "",
      on: cl.includes("on"), open: cl.includes("open"),
      badge: { text: textOf(nb), score: classes(nb).includes("score") },
    });
  }
  return out;
}
const newNav = (entries) => entries.map((x) => x.kind === "head" ? { kind: "head", label: x.label } : {
  kind: x.kind, key: x.key, label: x.label, type: x.type, status: x.status, on: !!x.on, open: !!x.open, badge: x.badge,
});

test("U5 barre latérale : mêmes entrées, ordre, libellés, pastilles (notes) et couleurs que l'original", () => {
  const states = [{}, randomCorr(DATA, 11, 0.8), randomCorr(DATA, 12, 1), randomCorr(DATA, 13, 1)];
  // pour que des groupes soient complets/validés : on valide tout dans les états 2 et 3
  for (const s of states.slice(2)) for (const c of Object.values(s)) c.validated = true;
  const r = rng(3);
  let n = 0;
  for (const state of states) {
    setCorrBoth(state);
    for (const corpus of ["off", "ccb"]) for (const sort of ["annale", "item"]) for (const pickSel of [0, 1, 2]) {
      const f = { corpus, serie: "", ep: "", q: "", mat: "", types: new Set(TYPES), sort };
      const base = baseSet(DATA, f, textIdx), res = results(base, f);
      let sel = { group: null, openItem: null };
      if (pickSel && sort === "item") {
        const its = e.itemGroups(res);
        sel.openItem = its[Math.floor(r() * its.length)].gkey;
      }
      if (pickSel === 2 && sort === "annale") {
        const gs = e.annaleGroups(res); sel.group = gs[Math.floor(r() * gs.length)].gkey;
      }
      setOrigFilters(f);
      o.run(`(s)=>{const x=JSON.parse(s);st.group=x.group;st.openItem=x.openItem;}`)(JSON.stringify(sel));
      o.run("render()");
      const nav = buildNav(e, f, sel, res);
      assert.deepEqual(newNav(nav.entries), origNav(), `${corpus}/${sort}/${pickSel}`);
      assert.equal(nav.countText, o.written("count", "textContent"));
      assert.equal(nav.group, o.run("st.group"));
      assert.equal(nav.openItem, o.run("st.openItem"));
      n++;
    }
  }
  assert.equal(n, 48);
  setCorrBoth({});
});

// ---------------- U6 : cartes de dossier ----------------
function origCard(d) {
  const html = o.run("(i)=>card(DATA[i])")(d._i);
  const root = parseHtml(html);
  const card = findAll(root, byClass("card"))[0];
  const top = findAll(card, byClass("top"))[0], body = findAll(card, byClass("body"))[0];
  const qs = findAll(body, byClass("q"));
  const first = (n, c) => findAll(n, byClass(c))[0];
  const toggle = findAll(top, (x) => x.attrs["data-act"] === "toggle")[0];
  const nextBtn = findAll(body, byClass("nextwrap"))[0];
  return {
    id: card.attrs["data-id"],
    badge: textOf(first(top, "badge")), loc: textOf(first(top, "loc")),
    mats: findAll(top, byClass("mchip")).map(textOf), items: findAll(top, byClass("ichip")).map(textOf),
    hidden: !!first(top, "hidechip"), corrDone: !!first(top, "cdone"), reset: !!first(top, "rst"),
    toggle: toggle ? textOf(toggle) : null,
    enonce: body.children.filter((x) => x.tag === "p" && classes(x).includes("enonce")).map(textOf),
    dimages: body.children.filter((x) => x.tag === "a").map((a) => findAll(a, (x) => x.tag === "img")[0].attrs.src),
    questions: qs.map((q) => {
      const ul = findAll(q, (x) => x.tag === "ul")[0];
      const se = first(q, "selfeval");
      const ta = findAll(q, (x) => x.tag === "textarea" && classes(x).includes("atext"))[0];
      const note = findAll(q, (x) => x.tag === "textarea" && classes(x).includes("note"))[0];
      const my = findAll(q, (x) => classes(x).includes("myans"));
      return {
        num: q.attrs["data-q"], fmt: textOf(first(q, "fmt")),
        enonce: (first(q, "enonce") && textOf(first(q, "enonce"))) || null,
        images: findAll(q, (x) => x.tag === "img").map((i) => i.attrs.src),
        mode: ul ? classes(ul).filter((c) => c !== "props")[0] : null,
        props: ul ? findAll(ul, (x) => x.tag === "li").map((li) => ({
          l: li.attrs["data-l"],
          state: ["correct missed", "correct", "wrong", "picked"].find((s) => s.split(" ").every((c) => classes(li).includes(c))) || "",
          text: textOf(first(li, "ptxt")).slice(0, textOf(first(li, "ptxt")).length - (first(li, "pcmt") ? textOf(first(li, "pcmt")).length : 0)),
          cmt: first(li, "pcmt") ? textOf(first(li, "pcmt")) : null,
        })) : [],
        atext: ta ? textOf(ta) : null,
        myAns: my.filter((x) => !classes(x).includes("official")).map(textOf)[0] || null,
        official: my.filter((x) => classes(x).includes("official")).map(textOf)[0] || null,
        snote: first(q, "snote") ? textOf(first(q, "snote")) : null,
        self: se ? (findAll(se, byClass("on"))[0] || { attrs: { "data-s": "none" } }).attrs["data-s"] : null,
        note: note ? textOf(note) : null,
      };
    }),
    footer: nextBtn ? { act: findAll(nextBtn, (x) => x.tag === "button")[0].attrs["data-act"], label: textOf(nextBtn) } : null,
  };
}
function newCard(m) {
  return {
    id: m.id, badge: `${m.type} ${m.num}`, loc: `${m.serie} · ${m.ep}`,
    mats: m.tags ? m.tags.mats : [], items: m.tags ? m.tags.items.map((n) => "Item " + n) : [],
    hidden: m.tagsHidden, corrDone: m.corr, reset: m.canReset, toggle: m.toggleLabel,
    enonce: m.enonce ? [m.enonce] : [], dimages: m.dimages,
    questions: m.questions.map((q) => ({
      num: String(q.num), fmt: q.format, enonce: q.enonce || null, images: q.images,
      mode: q.mode, props: q.props.map((p) => ({ l: p.l, state: p.state === "missed" ? "correct missed" : p.state, text: p.text, cmt: p.cmt })),
      atext: q.atext, myAns: q.myAns ? "Ta réponse : " + q.myAns : null,
      official: q.official && q.official.soltext ? "Réponse : " + q.official.soltext : null,
      snote: q.official && q.official.snote ? "Correction : " + q.official.snote : null,
      self: q.official && q.official.selfShown ? (q.official.self === 1 ? "1" : q.official.self === 0 ? "0" : "none") : null,
      note: q.note,
    })),
    footer: m.footer,
  };
}

function compareAllCards(label) {
  for (const d of DATA) {
    const want = origCard(d), got = newCard(cardModel(e, d));
    assert.deepEqual(got, want, `${label} ${did(d)}`);
  }
}
function setProgBoth(map) {
  e.prog.clear(); oProg.clear();
  for (const [k, v] of map) { e.prog.set(k, v); oProg.set(k, v); }
}
function setRevealedBoth(ids) {
  e.revealed.clear(); oRevealed.clear();
  for (const id of ids) { e.revealed.add(id); oRevealed.add(id); }
}

test("U6 cartes : les 1 708 dossiers identiques à card() d'origine, dans 6 états", () => {
  const r = rng(77);
  const progAll = (fn) => new Map(DATA.filter((d) => d.questions.length > 1).map((d) => [did(d), fn(d)]));
  const states = [
    ["vierge", {}, new Map(), []],
    ["progression", {}, progAll((d) => 1 + Math.floor(r() * (d.questions.length + 1))), []],
    ["réponses", randomCorr(DATA, 21, 0.7), progAll((d) => 1 + Math.floor(r() * d.questions.length)), []],
    ["tout répondu", randomCorr(DATA, 22, 1), progAll((d) => d.questions.length), []],
    ["validé", Object.fromEntries(Object.entries(randomCorr(DATA, 23, 1)).map(([k, v]) => [k, { ...v, validated: true }])), new Map(), []],
    ["correction ouverte", randomCorr(DATA, 24, 0.8), new Map(), DATA.filter(() => r() < 0.6).map(did)],
  ];
  for (const [label, corr, prog, rev] of states) {
    setCorrBoth(corr); setProgBoth(prog); setRevealedBoth(rev);
    compareAllCards(label);
  }
  setCorrBoth({}); setProgBoth(new Map()); setRevealedBoth([]);
});
