// Filtres : même logique que annales.html (baseSet, fillSerie, fillEp, fillMat : l.219-229).

export const TYPES = ["DP", "KFP", "QI", "TCS", "LCA"];   // même liste que le moteur (l.146)

export function initialFilters() {
  return { corpus: "off", mat: "", serie: "", ep: "", q: "", types: new Set(TYPES), sort: "annale" };
}

/** Texte de recherche de chaque dossier, calculé une seule fois avec docText (fonction d'origine). */
export function createSearchIndex(engine) {
  const cache = new Map();
  return (d) => {
    let t = cache.get(d._i);
    if (t === undefined) { t = engine.docText(d); cache.set(d._i, t); }
    return t;
  };
}

export function baseSet(DATA, f, textOf) {
  const q = f.q.toLowerCase();
  return DATA.filter((d) => d.corpus === f.corpus && (!f.serie || d.serie === f.serie) && (!f.ep || d.ep === f.ep) &&
    f.types.has(d.type) && (!q || textOf(d).includes(q)));
}

export function serieOptions(DATA, f) {
  return [...new Set(DATA.filter((d) => d.corpus === f.corpus).map((d) => d.serie))].sort();
}

export function epOptions(DATA, f) {
  return [...new Set(DATA.filter((d) => d.corpus === f.corpus && (!f.serie || d.serie === f.serie)).map((d) => d.ep))];
}

/** [[matière, nb de questions]] trié comme l'original ; la matière choisie reste listée (0) si absente. */
export function matOptions(base, f) {
  const c = {};
  base.forEach((d) => d.mats.forEach((m) => (c[m] = (c[m] || 0) + d.questions.length)));
  if (f.mat && !(f.mat in c)) c[f.mat] = 0;
  return Object.keys(c).sort((a, b) => a.localeCompare(b, "fr")).map((m) => [m, c[m]]);
}

export function results(base, f) {
  return base.filter((d) => !f.mat || d.mats.includes(f.mat));
}

/** Changements de filtre avec les remises à zéro de l'original. */
export function applyFilterChange(f, change) {
  const n = { ...f, types: new Set(f.types) };
  switch (change.kind) {
    case "corpus":
      if (change.value === f.corpus) return { filters: f, resetSelection: false };
      Object.assign(n, { corpus: change.value, serie: "", ep: "", mat: "" });
      return { filters: n, resetSelection: true };
    case "serie": Object.assign(n, { serie: change.value, ep: "" }); break;
    case "ep": n.ep = change.value; break;
    case "mat": n.mat = change.value; break;
    case "q": n.q = change.value; break;
    case "type":
      if (n.types.has(change.value)) n.types.delete(change.value); else n.types.add(change.value);
      break;
    case "sort": n.sort = change.value; return { filters: n, resetSelection: true };
    default: throw new Error("filtre inconnu " + change.kind);
  }
  return { filters: n, resetSelection: false };   // render() choisira le 1er groupe si besoin
}
