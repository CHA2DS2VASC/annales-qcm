// Outils communs aux tests. Aucune dépendance externe (node:test, node:vm, node:assert).
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const rel = (p) => path.join(ROOT, p);

// Empreinte SHA-256 de annales.html au moment de l'audit (Phase 0, commit 9df72de).
// Si ce test échoue, annales.html a été modifié : c'est interdit pendant la migration.
export const ORIGINAL_SHA256 = "668db20511e22d1b996da721592712084ee3c1538274da22bfe8499fcb8bcdc5";

export const readHtml = () => readFileSync(rel("annales.html"), "utf8");
export const readJson = (p) => JSON.parse(readFileSync(rel(p), "utf8"));

/** Données extraites (data/), parsées comme le fera l'application. */
export function loadExtracted() {
  return { DATA: readJson("data/questions.json"), ITITLES: readJson("data/item-titles.json") };
}

/** Évalue un littéral avec la sémantique JavaScript (et non JSON.parse) dans un contexte vierge. */
export function evalLiteralAsJs(literal) {
  return vm.runInNewContext("(" + literal + ")");
}

// Élément factice qui MÉMORISE les propriétés écrites (innerHTML, textContent, value…), pour lire
// ce que le code d'origine produit (menus, barre latérale, compteur) sans navigateur.
function makeRecordingElement(generic) {
  const store = {};
  return new Proxy(function () {}, {
    get(_t, p) {
      if (p === "__writes") return store;
      if (Object.prototype.hasOwnProperty.call(store, p)) return store[p];
      return generic[p];
    },
    set(_t, p, v) { store[p] = v; return true; },
    apply() { return generic; },
  });
}

// Faux DOM : accepte toute lecture/écriture/appel sans effet. Suffit pour exécuter le script
// d'origine en entier (rendu compris) sans navigateur. getElementById renvoie un élément
// enregistreur par identifiant.
function makeDocumentStub() {
  const generic = makeDomStub();
  const els = {};
  return new Proxy(function () {}, {
    get(_t, p) {
      if (p === "getElementById") return (id) => (els[id] ||= makeRecordingElement(generic));
      if (p === "__elements") return els;
      return generic[p];
    },
    set() { return true; },
  });
}

function makeDomStub() {
  const handler = {
    get(_t, p) {
      if (p === Symbol.toPrimitive) return () => "";
      if (p === Symbol.iterator) return function* () {};
      if (p === "then") return undefined;
      return proxy;
    },
    set() { return true; },
    apply() { return proxy; },
    construct() { return proxy; },
  };
  const proxy = new Proxy(function () {}, handler);
  return proxy;
}

/**
 * Exécute le <script> ORIGINAL de annales.html, tel quel, dans une sandbox Node.
 * Renvoie run(expr) pour lire ses variables (const/let/function) et appeler ses fonctions.
 */
export function loadOriginal(initialCorr = null) {
  const html = readHtml();
  const a = html.indexOf("<script>"), b = html.lastIndexOf("</script>");
  if (a < 0 || b < 0 || html.indexOf("<script>", a + 1) >= 0) throw new Error("un seul <script> attendu");
  const code = html.slice(a + "<script>".length, b);
  const store = new Map();
  if (initialCorr) store.set("annales_corrections", JSON.stringify(initialCorr));
  const dom = makeDomStub();
  const doc = makeDocumentStub();
  const ctx = vm.createContext({
    document: doc, window: dom, alert() {}, URL: dom, Blob: dom, FileReader: dom,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  });
  vm.runInContext(code, ctx, { filename: "annales.html" });
  const run = (src) => vm.runInContext(src, ctx);
  // Remplace l'état CORR de l'original (const : on vide puis on recopie, dans son propre realm).
  const setCorr = (state) => run(`(s)=>{for(const k of Object.keys(CORR))delete CORR[k];Object.assign(CORR,JSON.parse(s));}`)(JSON.stringify(state));
  const setResIds = (idxs) => run(`(a)=>{curResIds=new Set(JSON.parse(a));}`)(JSON.stringify([...idxs]));
  // Ce que le code d'origine a écrit dans un élément (#nav, #mat, #count…).
  const written = (id, prop) => { const el = doc.__elements[id]; return el ? el.__writes[prop] : undefined; };
  return { run, setCorr, setResIds, store, written };
}

// ---------- Mini-analyseur HTML, propre aux tests ----------
// Indépendant du code de l'application : sert à lire la sortie HTML de l'ORIGINAL.
const VOID = new Set(["img", "input", "br", "hr", "meta", "link"]);
const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
export function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:\s+[^\s=>]+(?:="[^"]*"|='[^']*'|=[^\s>]+)?)*)\s*\/?>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[4] !== undefined) { top.children.push({ text: decode(m[4]) }); continue; }
    if (m[1]) {
      const t = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === t) { stack.length = i; break; }
      continue;
    }
    if (!m[2]) continue;
    const node = { tag: m[2].toLowerCase(), attrs: {}, children: [] };
    const ar = /([^\s=]+)(?:="([^"]*)"|='([^']*)'|=([^\s>]+))?/g;
    let a;
    while ((a = ar.exec(m[3] || ""))) node.attrs[a[1]] = decode(a[2] ?? a[3] ?? a[4] ?? "");
    top.children.push(node);
    if (!VOID.has(node.tag)) stack.push(node);
  }
  return root;
}
export const textOf = (n) => (n.text !== undefined ? n.text : n.children.map(textOf).join(""));
export const classes = (n) => (n.attrs && n.attrs.class ? n.attrs.class.split(/\s+/).filter(Boolean) : []);
export function findAll(n, pred, out = []) {
  if (n.tag && pred(n)) out.push(n);
  (n.children || []).forEach((c) => findAll(c, pred, out));
  return out;
}
export const byClass = (c) => (n) => classes(n).includes(c);

/** PRNG déterministe (mulberry32) : tests reproductibles. */
export function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export const pickSubset = (r, arr, p = 0.5) => arr.filter(() => r() < p);

export const did = (d) => d.serie + "|" + d.ep + "|" + d.type + "|" + d.num;

/** État utilisateur aléatoire (graine fixe), au format d'origine. */
export function randomCorr(DATA, seed, pAnswer = 0.7) {
  const r = rng(seed), s = {};
  for (const d of DATA) {
    if (r() > 0.6) continue;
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
      if (c.notes && r() < 0.15) c.notes[q.num] = ["", "  ", "note <b>&amp;</b> \"x\""][Math.floor(r() * 3)];
      if (c.atext && r() < 0.3) c.atext[q.num] = ["", "réponse", "a < b & c"][Math.floor(r() * 3)];
    }
    s[did(d)] = c;
  }
  return s;
}
