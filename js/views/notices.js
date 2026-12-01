// Messages : bandeaux persistants (intégrité, stockage, contrôle des données) et annonces
// passagères (import, plafond) lues par les lecteurs d'écran (aria-live).
import { h, clear } from "./dom.js";

export function createNotices(root, live) {
  const items = new Map();
  function show({ id, level = "info", text, persistent = false, details = null, remove = false }) {
    if (items.has(id)) { items.get(id).remove(); items.delete(id); }
    if (remove) return;
    const el = h("div", { class: ["notice", "n-" + level], "data-notice": id, role: level === "error" ? "alert" : null },
      h("p", null, text),
      details ? h("details", null, h("summary", null, "Détails"), h("ul", null, details.map((d) => h("li", null, d)))) : null,
      persistent ? null : h("button", { type: "button", class: "nclose", "aria-label": "Fermer ce message" }, "✕"));
    const btn = el.querySelector(".nclose");
    if (btn) btn.addEventListener("click", () => { el.remove(); items.delete(id); });
    items.set(id, el);
    root.append(el);
    if (!persistent) { live.textContent = ""; live.textContent = text; }
  }
  return { show, clearAll() { items.clear(); clear(root); } };
}

/** Écran d'erreur bloquant (chargement impossible, intégrité, etc.) : aucune donnée affichée. */
export function showFatal(root, err, onRetry) {
  clear(root);
  const titles = {
    file: "Ouverture directe non prise en charge",
    insecure: "Connexion non sécurisée",
    network: "Données introuvables",
    "integrity-mismatch": "Données altérées : affichage refusé",
    "integrity-unverifiable": "Intégrité invérifiable : affichage refusé",
    parse: "Données illisibles",
    schema: "Structure des données inattendue",
  };
  root.append(h("section", { class: "fatal", role: "alert", "data-error": err.kind || "unknown" },
    h("h2", null, titles[err.kind] || "Erreur au chargement"),
    h("p", null, err.message || String(err)),
    err.detail ? h("p", { class: "fdetail" }, err.detail) : null,
    err.kind === "integrity-mismatch" ? h("p", null, "Les fichiers reçus ne correspondent pas aux empreintes attendues. Aucune question n'est affichée pour éviter de montrer un contenu modifié ou incomplet.") : null,
    h("p", null, h("a", { href: "annales.html" }, "Ouvrir l'ancienne version (annales.html)")),
    onRetry ? h("button", { type: "button", class: "cbtn next", onclick: onRetry }, "Réessayer") : null));
}
