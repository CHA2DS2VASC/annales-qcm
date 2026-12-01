// Visionneuse d'images interne (<dialog> modal) : le focus reste dedans, Échap ferme,
// on ne quitte jamais la page (important dans une application installée sur iPad).
import { h } from "./dom.js";

export function createViewer() {
  const img = h("img", { class: "vimg", alt: "" });
  const zoomBtn = h("button", { type: "button", class: "tbtn", "data-v": "zoom", "aria-pressed": "false" }, "Taille réelle");
  const closeBtn = h("button", { type: "button", class: "tbtn", "data-v": "close" }, "Fermer ✕");
  const caption = h("p", { class: "vcap" });
  const dlg = h("dialog", { class: "viewer", "aria-label": "Image agrandie" },
    h("div", { class: "vbar" }, caption, zoomBtn, closeBtn),
    h("div", { class: "vscroll" }, img));
  document.body.append(dlg);
  let opener = null;

  function setZoom(on) {
    dlg.classList.toggle("zoom", on);
    zoomBtn.setAttribute("aria-pressed", String(on));
    zoomBtn.textContent = on ? "Ajuster à l'écran" : "Taille réelle";
  }
  zoomBtn.addEventListener("click", () => setZoom(!dlg.classList.contains("zoom")));
  img.addEventListener("click", () => setZoom(!dlg.classList.contains("zoom")));
  closeBtn.addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => { if (opener && opener.isConnected) opener.focus(); opener = null; });

  return {
    open(src, alt, from) {
      opener = from || null;
      img.src = src; img.alt = alt || "";
      caption.textContent = alt || "";
      setZoom(false);
      if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
      closeBtn.focus();
    },
    get element() { return dlg; },
  };
}
