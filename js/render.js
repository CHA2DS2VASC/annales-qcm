// Coordination de l'affichage : calcule filtres + barre latérale (js/filters.js, js/models.js)
// et confie le dessin aux vues. Réaction ciblée à chaque événement : seule la partie touchée
// est redessinée (carte, statuts de la barre latérale, ou tout lors d'un changement de filtre).
import { baseSet, results, serieOptions, epOptions, matOptions } from "./filters.js";
import { buildNav } from "./models.js";
import { writeHash } from "./state.js";

export function createRenderer({ engine: e, state, bus, searchIndex, views }) {
  const { toolbar, nav, dossier, notices, viewer, layout } = views;

  function updateLocation() {
    const hash = writeHash(state.get());
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }

  function renderDetail() {
    const s = state.get();
    const g = nav.groups[s.group];
    dossier.render(g ? g.items.filter((d) => nav.ids.has(d._i)) : null);
    updateLocation();
  }

  function renderAll() {
    const s = state.get(), f = s.filters;
    const base = baseSet(e.DATA, f, searchIndex);
    const res = results(base, f);
    const n = buildNav(e, f, { group: s.group, openItem: s.openItem }, res);
    state.patch({ group: n.group, openItem: n.openItem });
    toolbar.render(f, { series: serieOptions(e.DATA, f), eps: epOptions(e.DATA, f), mats: matOptions(base, f), countText: n.countText });
    nav.render(n);
    renderDetail();
  }

  const toTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  bus.on("all", (o) => { renderAll(); if (o && o.top) toTop(); });   // comme l'original : seul l'accordéon remonte
  bus.on("group", () => {
    nav.markCurrent(state.get().group);
    renderDetail();
    layout.setDrawer(false);
    toTop();
    const first = document.querySelector("#detail .card .badge");
    if (first) { first.setAttribute("tabindex", "-1"); first.focus({ preventScroll: true }); }
  });
  bus.on("card", (id) => dossier.refreshCard(id));
  bus.on("meta", (id) => dossier.refreshMeta(id));
  bus.on("status", () => nav.refreshStatus());
  bus.on("cap", (x) => { dossier.showCap(x); notices.show({ id: "cap", level: "info", text: `${x.cap} réponse(s) maximum pour cette question : décochez une case pour en choisir une autre.` }); });
  bus.on("notice", (n) => notices.show(n));
  bus.on("drawer", () => layout.setDrawer(state.get().drawer));
  bus.on("image", (x) => viewer.open(x.src, x.alt, x.from));

  return { renderAll };
}
