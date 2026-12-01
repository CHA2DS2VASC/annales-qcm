// Mise en page : panneau latéral en tiroir sur écran étroit (iPad portrait), bouton d'ouverture.
export function createLayout(doc = document) {
  const aside = doc.getElementById("nav");
  const toggle = doc.getElementById("navtoggle");
  const scrim = doc.getElementById("scrim");
  function setDrawer(open) {
    doc.body.classList.toggle("drawer-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      const cur = aside.querySelector(".navitem.on") || aside.querySelector(".navitem");
      if (cur) cur.focus({ preventScroll: false });
    }
  }
  doc.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && doc.body.classList.contains("drawer-open")) { setDrawer(false); toggle.focus(); }
  });
  return { setDrawer, toggle, scrim };
}
