// État de l'interface (filtres, dossier choisi…) + bus d'événements entre commandes et vues.
// Les réponses de l'utilisateur ne sont PAS ici : elles vivent dans CORR (moteur + store).

import { initialFilters } from "./filters.js";

export function createState() {
  let s = { filters: initialFilters(), group: null, openItem: null, drawer: false };
  return {
    get: () => s,
    patch(p) { s = { ...s, ...p }; return s; },
  };
}

/** Événements : "all" (tout réafficher), "group" (autre dossier), "card" (id), "meta" (id), "status", "notice". */
export function createBus() {
  const subs = new Map();
  return {
    on(evt, fn) { if (!subs.has(evt)) subs.set(evt, new Set()); subs.get(evt).add(fn); },
    emit(evt, payload) { for (const fn of subs.get(evt) || []) fn(payload); },
  };
}

/** Lecture / écriture de l'emplacement courant dans l'adresse (#c=…&s=…&g=…&i=…). */
export function readHash(hash) {
  const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const out = {};
  if (p.get("c") === "off" || p.get("c") === "ccb") out.corpus = p.get("c");
  if (p.get("s") === "annale" || p.get("s") === "item") out.sort = p.get("s");
  if (p.get("g")) out.group = p.get("g");
  if (p.get("i")) out.openItem = p.get("i");
  return out;
}
export function writeHash(s) {
  const p = new URLSearchParams();
  p.set("c", s.filters.corpus);
  p.set("s", s.filters.sort);
  if (s.group) p.set("g", s.group);
  if (s.filters.sort === "item" && s.openItem) p.set("i", s.openItem);
  return "#" + p.toString();
}
