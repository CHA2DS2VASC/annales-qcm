// Affichage d'une question à partir de son modèle (js/models.js). Mêmes classes CSS que
// annales.html (q, qh, fmt, props, prop, picked/correct/wrong/missed, pcmt, atext, myans,
// snote, selfeval, note), plus les attributs d'accessibilité.
import { h, srOnly } from "./dom.js";
import { issuesBox } from "./issues.js";
import { figure } from "./figure.js";

const STATE_TEXT = {
  picked: "cochée", correct: "bonne réponse, cochée", missed: "bonne réponse, non cochée", wrong: "réponse fausse, cochée", "": "",
};

function propItem(p, mode, qnum) {
  const interactive = mode === "quiz" || mode === "editable";
  const checked = mode === "editable" ? (p.state === "correct" || p.state === "missed") : p.state === "picked";
  const cls = ["prop", p.state === "missed" ? "correct missed" : p.state];
  const attrs = { class: cls, "data-l": p.l };
  if (interactive) {
    Object.assign(attrs, { role: "checkbox", tabindex: "0", "aria-checked": checked ? "true" : "false",
      "aria-label": `${mode === "editable" ? "Bonne réponse ? " : ""}Q${qnum} proposition ${p.l}` });
  }
  return h("li", attrs,
    h("span", { class: "l" }, p.l + "."),
    h("span", { class: "ptxt" }, p.text, p.cmt ? h("div", { class: "pcmt" }, p.cmt) : null),
    !interactive && STATE_TEXT[p.state] ? srOnly(" — " + STATE_TEXT[p.state]) : null);
}

export function questionEl(m, qm, ctx) {
  const n = qm.num;
  const label = `Question ${n}`;
  const el = h("section", { class: "q", "data-q": String(n), "aria-label": label },
    h("h3", { class: "qh" }, h("span", { class: "fmt" }, qm.format), label));
  const hints = [];
  if (qm.approx) hints.push(h("span", { class: "hint approx" }, "Barème approximatif : TCS noté avec la règle des QRM"));
  if (qm.cap !== null && qm.mode === "quiz") hints.push(h("span", { class: "hint cap" }, `${qm.cap} réponse${qm.cap > 1 ? "s" : ""} attendue${qm.cap > 1 ? "s" : ""}`));
  if (hints.length) el.append(h("div", { class: "hints" }, hints));
  const ib = issuesBox(qm.issues, ctx.categories);
  if (ib) el.append(ib);
  if (qm.enonce) el.append(h("div", { class: "enonce" }, qm.enonce));
  qm.images.forEach((src, i) => el.append(figure(src, `Illustration ${i + 1} de la question ${n}`)));
  if (qm.props.length) {
    const ul = h("ul", { class: ["props", qm.mode], role: "group", "aria-label": `Propositions de la question ${n}` },
      qm.props.map((p) => propItem(p, qm.mode, n)));
    el.append(ul);
    if (qm.cap !== null) el.append(h("p", { class: "capmsg", "aria-live": "polite", "data-q": String(n) }));
  }
  if (qm.atext !== null) {
    el.append(h("textarea", { class: "atext", "data-q": String(n), placeholder: "Ta réponse…",
      "aria-label": `Ta réponse à la question ${n}`, value: qm.atext }));
  }
  if (qm.myAns) el.append(h("div", { class: "myans" }, h("b", null, "Ta réponse :"), " " + qm.myAns));
  if (qm.official) {
    if (qm.official.soltext) el.append(h("div", { class: "myans official" }, h("b", null, "Réponse :"), " " + qm.official.soltext));
    if (qm.official.snote) el.append(h("div", { class: "snote" }, h("b", null, "Correction :"), " " + qm.official.snote));
    if (qm.official.selfShown) {
      const sv = qm.official.self;
      el.append(h("div", { class: "selfeval", "data-q": String(n), role: "group", "aria-label": `Auto-évaluation de la question ${n}` },
        "Auto-évaluation :",
        h("button", { type: "button", class: ["sbtn", sv === 1 && "on"], "data-s": "1", "aria-pressed": sv === 1 ? "true" : "false" }, "Juste (1)"),
        h("button", { type: "button", class: ["sbtn ko", sv === 0 && "on"], "data-s": "0", "aria-pressed": sv === 0 ? "true" : "false" }, "Faux (0)")));
    }
  }
  if (qm.note !== null) {
    el.append(h("textarea", { class: "note", "data-q": String(n), placeholder: `Note / correction pour la Q${n}…`,
      "aria-label": `Note personnelle pour la question ${n}`, value: qm.note }));
  }
  return el;
}
