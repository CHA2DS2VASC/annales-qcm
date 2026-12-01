// Commandes : action pure (js/actions.js) → sauvegarde (js/store.js) → événement pour les vues.
// Aucune logique de notation ni d'affichage ici.

import * as A from "./actions.js";
import { applyFilterChange } from "./filters.js";

export function createCommands({ engine: e, store, state, bus }) {
  let saveFailing = false;

  function persist() {
    const r = store.save(e.CORR);
    if (!r.ok) {
      saveFailing = true;
      const why = { quota: "espace de stockage plein", write: "écriture refusée", unavailable: "stockage local indisponible",
        protected: "ancienne sauvegarde illisible à protéger" }[r.error] || r.error;
      bus.emit("notice", { id: "save", level: "warn", persistent: true,
        text: `Réponses NON enregistrées (${why}). Elles restent affichées jusqu'à la fermeture de la page ; exportez-les pour ne pas les perdre.` });
    } else if (saveFailing) {
      saveFailing = false;
      bus.emit("notice", { id: "save", remove: true });
    }
  }

  /** Action sur un dossier : la carte concernée est réaffichée seule, la barre latérale mise à jour sur place. */
  function onCard(id, res, { card = true } = {}) {
    if (res.save) persist();
    if (card) bus.emit("card", id);
    bus.emit("status");
    return res;
  }

  return {
    pick(id, q, l) {
      const res = A.pick(e, id, q, l);
      if (res.refused === "cap") {
        bus.emit("cap", { id, q, cap: res.cap });
        return res;
      }
      return onCard(id, res);
    },
    toggleKey: (id, q, l) => onCard(id, A.toggleKey(e, id, q, l)),
    setSelf: (id, q, v) => onCard(id, A.setSelf(e, id, q, v)),
    reset: (id) => onCard(id, A.reset(e, id)),
    next: (id) => onCard(id, A.next(e, id)),
    validate: (id) => onCard(id, A.validate(e, id)),
    toggleReveal: (id) => onCard(id, A.toggleReveal(e, id)),
    // Saisie de texte : pas de réaffichage de la carte (comme l'original), seulement l'en-tête.
    setNote(id, q, value) { A.setNote(e, id, q, value); persist(); bus.emit("meta", id); bus.emit("status"); },
    setAtext(id, q, value) { A.setAtext(e, id, q, value); persist(); bus.emit("meta", id); },

    setFilter(change) {
      const s = state.get();
      const { filters, resetSelection } = applyFilterChange(s.filters, change);
      if (filters === s.filters) return;
      state.patch(resetSelection ? { filters, group: null, openItem: null } : { filters });
      bus.emit("all");
    },
    selectGroup(gkey) {
      state.patch({ group: gkey, drawer: false });
      bus.emit("group");
    },
    openItem(key) {
      state.patch({ openItem: key, group: null });
      bus.emit("all", { top: true });
    },
    setDrawer(open) { state.patch({ drawer: !!open }); bus.emit("drawer"); },

    exportText: () => store.exportText(e.CORR),
    importText(text) {
      const r = store.importText(text, e.CORR);
      if (r.ok) {
        bus.emit("notice", { id: "import", level: "ok",
          text: `Corrections importées : ${r.count} dossier(s).` + (r.saved ? "" : " (Non enregistrées : stockage local indisponible.)") });
        bus.emit("all");
      } else {
        bus.emit("notice", { id: "import", level: "error",
          text: `Import refusé : ${r.message}${r.detail ? " (" + r.detail + ")" : ""}. ` +
            (r.restored ? "Vos réponses existantes n'ont pas été modifiées." : "ATTENTION : la restauration de la sauvegarde a échoué ; exportez vos réponses maintenant.") });
      }
      return r;
    },
  };
}
