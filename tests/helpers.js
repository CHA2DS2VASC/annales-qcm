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

// Faux DOM : accepte toute lecture/écriture/appel sans effet. Suffit pour exécuter le script
// d'origine en entier (rendu compris) sans navigateur.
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
  const ctx = vm.createContext({
    document: dom, window: dom, alert() {}, URL: dom, Blob: dom, FileReader: dom,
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
  return { run, setCorr, setResIds, store };
}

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
