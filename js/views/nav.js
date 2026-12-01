// Barre latérale : groupes par annale, ou items EDN en accordéon (comme annales.html).
// Les statuts (jaune/vert) et notes sont mis à jour SUR PLACE après une réponse.
import { h, clear } from "./dom.js";
import { navEntryStatus } from "../models.js";

export function createNavView(root, { engine: e, commands }) {
  let last = null;   // dernier résultat de buildNav

  function badgeEl(b) { return h("span", { class: ["nb", b.score && "score"], "aria-label": b.score ? `note ${b.text}` : `${b.text} questions` }, b.text); }

  function render(nav) {
    last = nav;
    clear(root);
    if (!nav.entries.length) { root.append(h("div", { class: "empty" }, "—")); return; }
    const list = h("div", { class: "navlist" });
    for (const x of nav.entries) {
      if (x.kind === "head") { list.append(h("h2", { class: "navhead" }, x.label)); continue; }
      const cls = ["navitem", "t-" + x.type, x.status, x.kind === "itemhead" && "itemhead", x.kind === "sub" && "sub",
        x.open && "open", x.on && "on"];
      const attrs = { type: "button", class: cls, title: x.kind === "group" ? null : x.label };
      if (x.kind === "itemhead") Object.assign(attrs, { "data-it": x.key, "aria-expanded": x.open ? "true" : "false" });
      else Object.assign(attrs, { "data-gk": x.key, "aria-current": x.on ? "true" : null });
      list.append(h("button", attrs, h("span", { class: "itlbl" }, x.label), badgeEl(x.badge)));
    }
    root.append(list);
  }

  /** Statuts et pastilles recalculés sans reconstruire la liste (refreshNavGreen d'origine). */
  function refreshStatus() {
    if (!last) return;
    root.querySelectorAll(".navitem").forEach((el) => {
      const g = el.dataset.gk ? last.groups[el.dataset.gk] : last.itemHeads[el.dataset.it];
      if (!g) return;
      const { status, badge } = navEntryStatus(e, g.items, last.ids);
      el.classList.remove("gdone", "gpart");
      if (status) el.classList.add(status);
      const nb = el.querySelector(".nb");
      nb.textContent = badge.text;
      nb.classList.toggle("score", badge.score);
      nb.setAttribute("aria-label", badge.score ? `note ${badge.text}` : `${badge.text} questions`);
    });
  }

  function markCurrent(gkey) {
    root.querySelectorAll(".navitem[data-gk]").forEach((el) => {
      const on = el.dataset.gk === gkey;
      el.classList.toggle("on", on);
      if (on) el.setAttribute("aria-current", "true"); else el.removeAttribute("aria-current");
    });
  }

  root.addEventListener("click", (ev) => {
    const head = ev.target.closest(".itemhead");
    if (head) { commands.openItem(head.dataset.it); return; }
    const it = ev.target.closest(".navitem[data-gk]");
    if (it) commands.selectGroup(it.dataset.gk);
  });

  return { render, refreshStatus, markCurrent, get groups() { return last ? last.groups : {}; }, get ids() { return last ? last.ids : new Set(); } };
}
