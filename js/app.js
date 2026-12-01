// Démarrage : charge et vérifie les données, crée le moteur et les vues, puis les relie.
// Aucune logique métier ici.
import { loadData } from "./data.js";
import { schemaErrors, detectAnomalies, compareWithKnown, indexKnown } from "./validate.js";
import { createStore } from "./store.js";
import { createEngine } from "./engine.js";
import { createState, createBus, readHash } from "./state.js";
import { createCommands } from "./commands.js";
import { createSearchIndex } from "./filters.js";
import { createRenderer } from "./render.js";
import { createToolbar } from "./views/toolbar.js";
import { createNavView } from "./views/nav.js";
import { createDossierView } from "./views/dossier.js";
import { createViewer } from "./views/viewer.js";
import { createNotices, showFatal } from "./views/notices.js";
import { createLayout } from "./views/layout.js";
import { installCleanCopy } from "./views/copy.js";

const $ = (id) => document.getElementById(id);

function getStorage() {
  try { const s = window.localStorage; s.getItem("annales_corrections"); return s; } catch { return null; }
}

const STORAGE_TEXT = {
  "storage-unavailable": "Stockage local indisponible (navigation privée ?) : vos réponses ne seront pas enregistrées.",
  "corrupt-saved": "Sauvegarde précédente illisible : elle a été copiée telle quelle (clé de secours) et l'application démarre sans réponses.",
  "corrupt-saved-unprotected": "Sauvegarde précédente illisible et copie de secours impossible : elle est conservée intacte, aucune nouvelle réponse ne sera enregistrée.",
  "invalid-entries": "Certaines réponses enregistrées ont une forme inattendue : elles sont conservées telles quelles mais non affichées (copie de secours faite).",
};

async function boot() {
  const main = $("detail");
  const notices = createNotices($("notices"), $("live"));
  document.body.dataset.state = "loading";
  let loaded;
  try {
    loaded = await loadData({
      fetch: (u, o) => fetch(u, o),
      subtle: (window.isSecureContext && window.crypto && window.crypto.subtle) || undefined,
      location: window.location,
    });
  } catch (err) {
    document.body.dataset.state = "error";
    showFatal(main, err, () => window.location.reload());
    return;
  }
  const errs = schemaErrors(loaded.DATA, loaded.ITITLES);
  if (errs.length) {
    document.body.dataset.state = "error";
    showFatal(main, { kind: "schema", message: `${errs.length} erreur(s) de structure dans les données.`,
      detail: errs.slice(0, 5).map((x) => x.target + " : " + x.msg).join(" ; ") });
    return;
  }

  const store = createStore(getStorage());
  const { corr, warnings } = store.load();
  const engine = createEngine(loaded.DATA, loaded.ITITLES, corr);
  const state = createState();
  const bus = createBus();
  const commands = createCommands({ engine, store, state, bus });
  const known = indexKnown(loaded.KNOWN);
  const categories = loaded.KNOWN.categories;
  const layout = createLayout();
  const viewer = createViewer();
  const views = {
    toolbar: createToolbar($("toolbar"), { commands }),
    nav: createNavView($("nav"), { engine, commands }),
    dossier: createDossierView(main, { engine, commands, known, categories,
      onOpenImage: (src, alt, from) => bus.emit("image", { src, alt, from }) }),
    notices, viewer, layout,
  };
  const renderer = createRenderer({ engine, state, bus, searchIndex: createSearchIndex(engine), views });
  layout.toggle.addEventListener("click", () => commands.setDrawer(!state.get().drawer));
  layout.scrim.addEventListener("click", () => commands.setDrawer(false));
  installCleanCopy();

  // Bandeaux : intégrité, stockage, contrôle des données.
  document.body.dataset.integrity = loaded.integrity;
  $("integrity").textContent = loaded.integrity === "verified"
    ? "Données vérifiées (empreintes SHA-256)." : "Intégrité des données NON vérifiée.";
  if (loaded.integrity !== "verified") {
    notices.show({ id: "integrity", level: "warn", persistent: true,
      text: "Intégrité des données NON vérifiée : ce navigateur ne permet pas le contrôle SHA-256 sur une adresse non sécurisée (http). Utilisable pour un test local seulement ; en production, HTTPS est obligatoire." });
  }
  for (const w of warnings) {
    if (STORAGE_TEXT[w.kind]) notices.show({ id: "storage-" + w.kind, level: "warn", persistent: true,
      text: STORAGE_TEXT[w.kind] + (w.backupKey ? ` (clé : ${w.backupKey})` : "") });
  }
  const cmp = compareWithKnown(detectAnomalies(loaded.DATA, loaded.ITITLES), loaded.KNOWN);
  if (cmp.unexpected.length || cmp.notDetected.length) {
    notices.show({ id: "datacheck", level: "warn", persistent: true,
      text: `Contrôle des données : ${cmp.unexpected.length} anomalie(s) non documentée(s), ${cmp.notDetected.length} problème(s) documenté(s) non retrouvé(s).`,
      details: [...cmp.unexpected.map((x) => "non documentée : " + x), ...cmp.notDetected.map((x) => "non retrouvé : " + x)].slice(0, 50) });
  }

  // Emplacement mémorisé dans l'adresse.
  const h = readHash(window.location.hash);
  const s0 = state.get();
  state.patch({
    filters: { ...s0.filters, corpus: h.corpus || s0.filters.corpus, sort: h.sort || s0.filters.sort },
    group: h.group || null, openItem: h.openItem || null,
  });
  renderer.renderAll();
  document.body.dataset.state = "ready";

  if (new URLSearchParams(window.location.search).has("debug")) {
    window.__qcm = { engine, state, commands, store, bus, loaded };
  }
}

boot();
