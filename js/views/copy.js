// « Copie propre » : portage du gestionnaire de copie d'origine (l.431-459). Copier une sélection
// ne rapporte que l'énoncé et les propositions ; corrections, justifications, notes et
// éléments ajoutés par cette version (avertissements, consignes) sont retirés.
const COPY_STRIP = ".pcmt,.snote,.myans,.selfeval,.corrctl,.top,.nextwrap,.cbtn,.cdone,textarea," +
  ".issues,.hints,.capmsg,.sr-only,.figbtn,.figmissing";

function copyText(root) {
  const out = [];
  root.querySelectorAll(".enonce,.qh,.props li").forEach((n) => {
    let t;
    if (n.tagName === "LI") {
      const l = n.querySelector(".l"), p = n.querySelector(".ptxt");
      t = ((l ? l.textContent.trim() + " " : "") + (p ? p.textContent : n.textContent));
    } else if (n.classList.contains("qh")) {
      const f = n.querySelector(".fmt"), all = n.textContent;
      t = f ? f.textContent.trim() + " " + all.slice(f.textContent.length) : all;
    } else t = n.textContent;
    t = t.replace(/\s+/g, " ").trim();
    if (t) out.push(t);
  });
  return out.join("\n");
}

export function installCleanCopy(doc = document) {
  doc.addEventListener("copy", (e) => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !e.clipboardData) return;
    const box = doc.createElement("div");
    for (let i = 0; i < sel.rangeCount; i++) box.appendChild(sel.getRangeAt(i).cloneContents());
    box.querySelectorAll(COPY_STRIP).forEach((n) => n.remove());
    const txt = copyText(box);
    if (!txt) return;
    e.clipboardData.setData("text/plain", txt);
    e.preventDefault();
  });
}
