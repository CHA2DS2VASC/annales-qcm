// Avertissement discret et dépliable pour un problème connu de la source.
// Le texte d'origine de la question n'est jamais modifié ; ceci s'affiche à côté.
import { h } from "./dom.js";

export function issuesBox(issues, categories) {
  if (!issues || !issues.length) return null;
  const cats = [...new Set(issues.map((x) => categories[x.category] || x.category))];
  return h("details", { class: "issues" },
    h("summary", null, "⚠ Problème connu dans la source", h("span", { class: "issue-cats" }, " · " + cats.join(", "))),
    h("ul", null, issues.map((x) =>
      h("li", { "data-issue": x.id, "data-category": x.category },
        h("span", { class: "issue-cat" }, (categories[x.category] || x.category) + " (" + x.id + ") : "), x.note))),
    h("p", { class: "issue-foot" }, "Le contenu est affiché tel qu'il figure dans la source, sans correction."));
}
