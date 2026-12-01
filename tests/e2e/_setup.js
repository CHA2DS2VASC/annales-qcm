// Outils des tests navigateur (Playwright pré-installé, Chromium). Aucune dépendance ajoutée.
// Les extracteurs ci-dessous sont PROPRES AUX TESTS : ils lisent de la même façon la page
// d'origine (annales.html) et la nouvelle (app.html), sans utiliser le code de l'application.
import { createRequire } from "node:module";
import { startServer } from "../../tools/serve.mjs";

const require = createRequire(import.meta.url);
let pw = null;
try { pw = require("playwright"); } catch { pw = null; }
export const playwright = pw;
export const skip = pw ? false : "Playwright absent : tests navigateur ignorés";

export const IPAD_PORTRAIT = { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1 };
export const IPAD_LANDSCAPE = { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1 };
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

export async function setup() {
  const srv = await startServer({ port: 0, host: "127.0.0.1", quiet: true });
  const browser = await pw.chromium.launch();
  const base = `http://127.0.0.1:${srv.port}`;
  return {
    base, browser,
    async close() { await browser.close(); await srv.close(); },
  };
}

/** Ouvre une page en suivant les erreurs de console. */
export async function openPage(ctx, url, { waitReady = true } = {}) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push("console: " + m.text()); });
  await page.goto(url);
  if (waitReady && url.includes("app.html")) await page.waitForSelector("body[data-state=ready], body[data-state=error]");
  return page;
}

// ---------- pilotage ----------
/** Original : place l'interface sur un groupe (variables de son propre script). */
export const origGoto = (page, { corpus, sort = "annale", group = null, openItem = null }) =>
  page.evaluate(({ corpus, sort, group, openItem }) => {
    st.corpus = corpus; st.sort = sort; st.serie = ""; st.ep = ""; st.mat = ""; st.q = "";
    st.group = group; st.openItem = openItem;
    fillSerie(); fillEp(); fillMat(); render();      // eslint-disable-line no-undef
  }, { corpus, sort, group, openItem });

/** Nouvelle version : mêmes actions via ses commandes (app.html?debug). */
export const appGoto = (page, { corpus, sort = "annale", group = null, openItem = null }) =>
  page.evaluate(({ corpus, sort, group, openItem }) => {
    const q = window.__qcm;
    const s = q.state.get();
    q.state.patch({ filters: { ...s.filters, corpus, sort, serie: "", ep: "", mat: "", q: "" }, group, openItem });
    q.bus.emit("all");
  }, { corpus, sort, group, openItem });

// ---------- extracteurs (exécutés dans la page) ----------
export function extractCards() {
  const t = (n) => (n ? n.textContent : null);
  const ptxt = (li) => { const p = li.querySelector(".ptxt").cloneNode(true); p.querySelectorAll(".pcmt").forEach((x) => x.remove()); return p.textContent; };
  return [...document.querySelectorAll("#detail .card")].map((card) => ({
    id: card.dataset.id,
    badge: card.querySelector(".badge").textContent.trim(),
    loc: t(card.querySelector(".loc")),
    mats: [...card.querySelectorAll(".mchip")].map(t),
    items: [...card.querySelectorAll(".ichip")].map(t),
    hidden: !!card.querySelector(".hidechip"),
    corrDone: !!card.querySelector(".cdone"),
    reset: !!card.querySelector(".rst"),
    toggle: t(card.querySelector('.top [data-act="toggle"]')),
    enonce: [...card.querySelectorAll(".body > .enonce")].map(t),
    dimages: [...card.querySelectorAll(".body > a > img.fig, .body > .figbtn > img.fig")].map((i) => i.getAttribute("src")),
    questions: [...card.querySelectorAll(".q")].map((q) => {
      const ul = q.querySelector("ul.props");
      const on = q.querySelector(".selfeval .sbtn.on");
      const off = q.querySelector(".myans.official");
      return {
        num: q.dataset.q, qh: t(q.querySelector(".qh")).replace(/\s+/g, " ").trim(),
        enonce: t(q.querySelector(":scope > .enonce")),
        images: [...q.querySelectorAll("img.fig")].map((i) => i.getAttribute("src")),
        mode: ul ? [...ul.classList].filter((c) => c !== "props").join(" ") : null,
        props: [...q.querySelectorAll("ul.props > li")].map((li) => ({
          l: li.dataset.l, cls: ["picked", "correct", "wrong", "missed"].filter((c) => li.classList.contains(c)).join(" "),
          letter: t(li.querySelector(".l")), text: ptxt(li), cmt: t(li.querySelector(".pcmt")),
        })),
        atext: q.querySelector("textarea.atext") ? q.querySelector("textarea.atext").value : null,
        myAns: t([...q.querySelectorAll(".myans")].find((x) => !x.classList.contains("official"))),
        official: t(off), snote: t(q.querySelector(".snote")),
        self: q.querySelector(".selfeval") ? (on ? on.dataset.s : "none") : null,
        note: q.querySelector("textarea.note") ? q.querySelector("textarea.note").value : null,
      };
    }),
    footer: card.querySelector(".nextwrap button")
      ? { act: card.querySelector(".nextwrap button").dataset.act, label: card.querySelector(".nextwrap button").textContent } : null,
  }));
}

export function extractNav() {
  return [...document.querySelectorAll("#nav .navhead, #nav .navitem")].map((n) => {
    if (n.classList.contains("navhead")) return { kind: "head", label: n.textContent };
    const nb = n.querySelector(".nb"), lbl = n.querySelector(".itlbl");
    const full = n.textContent;
    return {
      key: n.dataset.gk || n.dataset.it,
      label: lbl ? lbl.textContent : full.slice(0, full.length - nb.textContent.length),
      cls: ["gdone", "gpart", "on", "open", "itemhead", "sub"].filter((c) => n.classList.contains(c)).join(" ")
        + " " + ([...n.classList].find((c) => c.startsWith("t-")) || ""),
      nb: nb.textContent, score: nb.classList.contains("score"),
    };
  });
}

export const storageValue = (page) => page.evaluate(() => localStorage.getItem("annales_corrections"));
