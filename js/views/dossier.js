// Panneau central : cartes des dossiers du groupe choisi.
// Après une réponse, SEULE la carte concernée est reconstruite (et le focus clavier restauré).
import { h, clear, autosize } from "./dom.js";
import { cardModel } from "../models.js";
import { questionEl } from "./question.js";
import { issuesBox } from "./issues.js";
import { figure } from "./figure.js";
import { arrowFix } from "../actions.js";

export function createDossierView(root, { engine: e, commands, known, categories, onOpenImage }) {
  let items = [];

  function cardEl(d) {
    const m = cardModel(e, d, known);
    const top = h("div", { class: "top" },
      h("h2", { class: ["badge", "b-" + m.type], id: "t-" + d._i }, `${m.type} ${m.num}`),
      h("span", { class: "loc" }, `${m.serie} · ${m.ep}`),
      m.tags ? [m.tags.mats.map((x) => h("span", { class: "mchip" }, x)),
        m.tags.items.map((n) => h("span", { class: "ichip", title: e.ITITLES[n] || null }, "Item " + n))] : null,
      m.tagsHidden ? h("span", { class: "hidechip", title: "Matière et item révélés à la validation" }, "matière masquée") : null,
      h("span", { class: "corrctl" },
        m.corr ? h("span", { class: "cdone" }, "✓ Corrigé") : null,
        m.canReset ? h("button", { type: "button", class: "cbtn rst", "data-act": "reset",
          title: "Effacer mes réponses et revenir à la Q1", "aria-label": "Effacer mes réponses et revenir à la question 1" }, "↺") : null,
        h("button", { type: "button", class: "cbtn", "data-act": "toggle", "aria-expanded": m.rv ? "true" : "false" }, m.toggleLabel)));
    const body = h("div", { class: "body" });
    const ib = issuesBox(m.issues, categories);
    if (ib) body.append(ib);
    if (m.enonce) body.append(h("p", { class: "enonce" }, m.enonce));
    m.dimages.forEach((src, i) => body.append(figure(src, `Illustration ${i + 1} du dossier ${m.type} ${m.num}`)));
    m.questions.forEach((qm) => body.append(questionEl(m, qm, { categories })));
    if (m.footer) {
      const cls = { next: "cbtn next", validate: "cbtn valbtn", toggle: "cbtn corrbtn" }[m.footer.act];
      body.append(h("div", { class: "nextwrap" }, h("button", { type: "button", class: cls, "data-act": m.footer.act }, m.footer.label)));
    }
    return h("article", { class: ["card", "c-" + m.type], "data-id": m.id, "aria-labelledby": "t-" + d._i }, top, body);
  }

  function sizeAll(scope) { scope.querySelectorAll("textarea").forEach(autosize); }

  /** Affiche un groupe (liste de dossiers). */
  function render(groupItems, emptyText) {
    items = groupItems;
    clear(root);
    if (!items) { root.append(h("p", { class: "empty" }, emptyText || "Aucun dossier ne correspond.")); return; }
    if (!items.length) { root.append(h("p", { class: "empty" }, "—")); return; }
    for (const d of items) root.append(cardEl(d));
    sizeAll(root);
  }

  /** Reconstruit une seule carte, en gardant le focus clavier au même endroit. */
  function refreshCard(id) {
    const old = root.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
    if (!old) return;
    const d = e.byId[id];
    const a = document.activeElement;
    let focusSel = null;
    if (a && old.contains(a)) {
      const q = a.closest(".q");
      const qs = q ? `.q[data-q="${q.dataset.q}"] ` : "";
      if (a.dataset.l) focusSel = `${qs}li[data-l="${a.dataset.l}"]`;
      else if (a.dataset.act) focusSel = `[data-act="${a.dataset.act}"]`;
      else if (a.dataset.s) focusSel = `${qs}.sbtn[data-s="${a.dataset.s}"]`;
    }
    const fresh = cardEl(d);
    old.replaceWith(fresh);
    sizeAll(fresh);
    if (a && old.contains(a)) {
      const target = (focusSel && fresh.querySelector(focusSel)) || fresh.querySelector('[data-act="toggle"]');
      if (target) target.focus({ preventScroll: true });
    }
  }

  /** Met à jour seulement l'en-tête (✓ Corrigé, ↺) pendant la saisie de texte. */
  function refreshMeta(id) {
    const card = root.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
    if (!card) return;
    const m = cardModel(e, e.byId[id], known);
    const ctl = card.querySelector(".corrctl");
    const done = ctl.querySelector(".cdone"), rst = ctl.querySelector(".rst");
    if (m.corr && !done) ctl.prepend(h("span", { class: "cdone" }, "✓ Corrigé"));
    else if (!m.corr && done) done.remove();
    if (!m.rv) {
      if (m.canReset && !rst) ctl.insertBefore(h("button", { type: "button", class: "cbtn rst", "data-act": "reset",
        title: "Effacer mes réponses et revenir à la Q1", "aria-label": "Effacer mes réponses et revenir à la question 1" }, "↺"),
        ctl.querySelector('[data-act="toggle"]'));
      else if (!m.canReset && rst) rst.remove();
    }
  }

  function showCap({ id, q, cap }) {
    const card = root.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
    const msg = card && card.querySelector(`.capmsg[data-q="${q}"]`);
    if (msg) {
      msg.textContent = "";
      msg.textContent = `${cap} réponse${cap > 1 ? "s" : ""} maximum : décochez une case pour en choisir une autre.`;
    }
  }

  function activate(target) {
    const cardEl0 = target.closest(".card");
    if (!cardEl0) return;
    const id = cardEl0.dataset.id;
    const btn = target.closest("button[data-act]");
    if (btn) {
      const act = btn.dataset.act;
      if (act === "reset") commands.reset(id);
      else if (act === "next") commands.next(id);
      else if (act === "validate") commands.validate(id);
      else commands.toggleReveal(id);
      return;
    }
    const fig = target.closest(".figbtn");
    if (fig) { onOpenImage(fig.dataset.src, fig.querySelector("img").alt, fig); return; }
    const li = target.closest("li.prop");
    if (li) {
      const ul = li.closest("ul.props"), q = li.closest(".q").dataset.q;
      if (ul.classList.contains("editable")) commands.toggleKey(id, q, li.dataset.l);
      else if (ul.classList.contains("quiz")) commands.pick(id, q, li.dataset.l);
      return;
    }
    const sb = target.closest(".sbtn");
    if (sb) commands.setSelf(id, sb.closest(".selfeval").dataset.q, +sb.dataset.s);
  }

  root.addEventListener("click", (ev) => activate(ev.target));
  root.addEventListener("keydown", (ev) => {
    const li = ev.target.closest && ev.target.closest('li.prop[role="checkbox"]');
    if (li && (ev.key === " " || ev.key === "Enter")) { ev.preventDefault(); activate(li); }
  });
  root.addEventListener("input", (ev) => {
    const ta = ev.target.closest && ev.target.closest("textarea.note, textarea.atext");
    if (!ta) return;
    const fixed = arrowFix(ta.value, ta.selectionStart);
    if (fixed.value !== ta.value) { ta.value = fixed.value; try { ta.setSelectionRange(fixed.pos, fixed.pos); } catch { /* ignoré */ } }
    autosize(ta);
    const id = ta.closest(".card").dataset.id, q = ta.dataset.q;
    if (ta.classList.contains("note")) commands.setNote(id, q, ta.value);
    else commands.setAtext(id, q, ta.value);
  });

  return { render, refreshCard, refreshMeta, showCap };
}
