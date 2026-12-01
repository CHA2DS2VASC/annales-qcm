// En-tête : corpus, filtres, recherche, tri, export/import, compteur, types de dossier.
import { h, clear } from "./dom.js";
import { TYPES } from "../filters.js";

export function createToolbar(root, { commands }) {
  const corpusBtns = [["off", "Annales EDN/ECN"], ["ccb", "CCB Paris"]].map(([c, label]) =>
    h("button", { type: "button", "data-c": c, "aria-pressed": "false" }, label));
  const sel = (id, label) => h("label", { class: "fld" }, h("span", { class: "sr-only" }, label), h("select", { id }));
  const mat = sel("mat", "Matière"), serie = sel("serie", "Annale"), ep = sel("ep", "Épreuve");
  const search = h("label", { class: "fld fld-search" }, h("span", { class: "sr-only" }, "Recherche dans les énoncés"),
    h("input", { type: "search", id: "q", placeholder: "Recherche dans les énoncés…", autocomplete: "off" }));
  const sort = h("label", { class: "fld" }, h("span", { class: "sr-only" }, "Tri"),
    h("select", { id: "sort" }, h("option", { value: "annale" }, "Trier : par annale"), h("option", { value: "item" }, "Trier : par item")));
  const exp = h("button", { type: "button", id: "exp", class: "tbtn", title: "Télécharger toutes tes corrections (sauvegarde)" }, "↓ Export");
  const imp = h("button", { type: "button", id: "imp", class: "tbtn", title: "Charger un fichier de corrections" }, "↑ Import");
  const impf = h("input", { type: "file", id: "impf", accept: "application/json,.json", hidden: true, "aria-label": "Fichier de corrections à importer" });
  const count = h("span", { id: "count", role: "status" });
  const chips = h("div", { class: "chips", id: "types", role: "group", "aria-label": "Types de dossier" },
    TYPES.map((t) => h("button", { type: "button", class: "chip", "data-t": t, "aria-pressed": "true" }, t)));
  clear(root);
  root.append(
    h("h1", null, "Base de QCM — Annales EDN/ECN & CCB Paris"),
    h("div", { class: "corpus", id: "corpus", role: "group", "aria-label": "Corpus" }, corpusBtns),
    h("div", { class: "controls" }, mat, serie, ep, search, sort, exp, imp, impf, count),
    chips);
  const $ = (id) => root.querySelector("#" + id);

  root.querySelector("#corpus").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-c]"); if (b) commands.setFilter({ kind: "corpus", value: b.dataset.c });
  });
  $("mat").addEventListener("change", (ev) => commands.setFilter({ kind: "mat", value: ev.target.value }));
  $("serie").addEventListener("change", (ev) => commands.setFilter({ kind: "serie", value: ev.target.value }));
  $("ep").addEventListener("change", (ev) => commands.setFilter({ kind: "ep", value: ev.target.value }));
  $("sort").addEventListener("change", (ev) => commands.setFilter({ kind: "sort", value: ev.target.value }));
  let timer = null;
  $("q").addEventListener("input", (ev) => {
    clearTimeout(timer);
    const v = ev.target.value;
    timer = setTimeout(() => commands.setFilter({ kind: "q", value: v }), 150);   // résultats identiques, moins de calculs
  });
  chips.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-t]"); if (b) commands.setFilter({ kind: "type", value: b.dataset.t });
  });
  exp.addEventListener("click", () => {
    const blob = new Blob([commands.exportText()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "corrections_annales.json";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  imp.addEventListener("click", () => impf.click());
  impf.addEventListener("change", () => {
    const f = impf.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { commands.importText(String(r.result)); impf.value = ""; };
    r.onerror = () => { commands.importText("\u0000lecture impossible"); impf.value = ""; };
    r.readAsText(f);
  });

  const fillSelect = (el, first, opts) => {
    clear(el);
    el.append(h("option", { value: "" }, first));
    for (const o of opts) el.append(Array.isArray(o) ? h("option", { value: o[0] }, o[1]) : h("option", { value: o }, o));
  };

  /** Met à jour menus et boutons à partir de l'état (valeurs calculées par js/filters.js). */
  function render(f, { series, eps, mats, countText }) {
    corpusBtns.forEach((b) => { const on = b.dataset.c === f.corpus; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    fillSelect($("serie"), "Toutes les annales", series); $("serie").value = f.serie;
    fillSelect($("ep"), "Toutes les épreuves", eps); $("ep").value = f.ep;
    fillSelect($("mat"), "Toutes les matières", mats.map(([m, c]) => [m, `${m} (${c})`])); $("mat").value = f.mat;
    $("sort").value = f.sort;
    if ($("q").value !== f.q && document.activeElement !== $("q")) $("q").value = f.q;
    chips.querySelectorAll(".chip").forEach((c) => { const on = f.types.has(c.dataset.t); c.classList.toggle("on", on); c.setAttribute("aria-pressed", String(on)); });
    count.textContent = countText;
  }
  return { render };
}
