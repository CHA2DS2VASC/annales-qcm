// Image d'une question : chemin utilisé TEL QUEL (config/images…), chargement paresseux,
// ouverture dans la visionneuse interne (pas de nouvel onglet), message visible si introuvable.
import { h } from "./dom.js";

export function figure(src, alt) {
  const img = h("img", { class: "fig", src, alt, loading: "lazy", decoding: "async" });
  const btn = h("button", { type: "button", class: "figbtn", "data-src": src, "aria-label": alt + " — agrandir" }, img);
  img.addEventListener("error", () => {
    btn.replaceWith(h("div", { class: "figmissing", role: "img", "aria-label": "Image introuvable" },
      "Image introuvable : ", h("code", null, src)));
  }, { once: true });
  return btn;
}
