// Changements d'état des réponses, portés depuis les gestionnaires d'événements de annales.html
// (out.onclick, out.oninput : lignes 393-471). Même logique, mêmes formes d'objets créés
// (pour que localStorage et les exports restent identiques octet pour octet), mais séparés du DOM.
//
// `q` est le numéro de question tel que lu dans le DOM d'origine (chaîne) ; les clés d'objet
// JavaScript étant des chaînes, "1" et 1 désignent la même entrée.
//
// Chaque fonction renvoie { save: bool } : faut-il sauvegarder (là où l'original appelait saveCorr).
// Seul écart voulu : le plafond QRP/QRPL (pick), décidé en Milestone 0.

const fresh = () => ({ correct: {}, notes: {}, answers: {} });

/** Nombre maximal de cases pour une question, ou null si pas de plafond. */
export function tickCap(d, q) {
  if (d.corpus !== "ccb") return null;
  if (q.format !== "QRP" && q.format !== "QRPL") return null;
  if (!Array.isArray(q.sol) || !q.sol.length) return null;
  return q.sol.length;
}

const findQ = (d, q) => d.questions.find((x) => String(x.num) === String(q));

/** Cocher / décocher une proposition en mode réponse (l.424-429). */
export function pick(e, id, q, l) {
  const d = e.byId[id];
  const qo = d && findQ(d, q);
  const cur = (e.CORR[id] && e.CORR[id].answers && e.CORR[id].answers[q]) || [];
  if (qo && !cur.includes(l)) {
    const cap = tickCap(d, qo);
    // Plafond : on compte TOUTES les cases cochées (justes ou non). Décocher reste toujours possible.
    if (cap !== null && cur.length >= cap) return { save: false, refused: "cap", cap };
  }
  const c = e.CORR[id] || (e.CORR[id] = fresh()); c.answers || (c.answers = {});
  const arr = c.answers[q] || (c.answers[q] = []);
  const i = arr.indexOf(l); if (i >= 0) arr.splice(i, 1); else arr.push(l);
  return { save: true };
}

/** Saisie de la clé de correction (annales EDN/ECN, mode correction) (l.407-416). */
export function toggleKey(e, id, q, l) {
  const c = e.CORR[id] || (e.CORR[id] = fresh()); c.correct || (c.correct = {});
  const arr = c.correct[q] || (c.correct[q] = []);
  const i = arr.indexOf(l); if (i >= 0) arr.splice(i, 1); else arr.push(l);
  return { save: true };
}

/** Auto-évaluation QROC/zone (CCB) (l.418-422). */
export function setSelf(e, id, q, v) {
  const c = e.CORR[id] || (e.CORR[id] = { correct: {}, notes: {}, answers: {}, atext: {}, self: {} }); c.self || (c.self = {});
  if (c.self[q] === v) delete c.self[q]; else c.self[q] = v;
  return { save: true };
}

/** ↺ (l.396). */
export function reset(e, id) {
  if (e.CORR[id]) { e.CORR[id].answers = {}; e.CORR[id].atext = {}; e.CORR[id].validated = false; }
  e.prog.delete(id);
  return { save: true };
}

/** « Afficher la suite » (l.397). */
export function next(e, id) {
  e.prog.set(id, (e.prog.get(id) || 1) + 1);
  return { save: false };
}

/** « Valider mes réponses » (l.398). */
export function validate(e, id) {
  const c = e.CORR[id] || (e.CORR[id] = fresh()); c.validated = true;
  return { save: true };
}

/** Voir / masquer la correction (l.399-404) : ouvrir la correction d'un dossier CCB entièrement répondu le valide. */
export function toggleReveal(e, id) {
  if (e.revealed.has(id)) { e.revealed.delete(id); return { save: false }; }
  e.revealed.add(id);
  const d = e.byId[id];
  if (d && d.corpus === "ccb" && e.dossierAnswered(d)) {
    const c = e.CORR[id] || (e.CORR[id] = fresh()); c.validated = true;
    return { save: true };
  }
  return { save: false };
}

/** Remplacement « -> » par « → » pendant la saisie (l.461-463). Renvoie la valeur et la position du curseur. */
export function arrowFix(value, pos) {
  if (value.indexOf("->") < 0) return { value, pos };
  const removed = (value.slice(0, pos).match(/->/g) || []).length;
  return { value: value.replace(/->/g, "→"), pos: pos - removed };
}

/** Note personnelle sous une question (l.469). */
export function setNote(e, id, q, value) {
  const c = e.CORR[id] || (e.CORR[id] = { correct: {}, notes: {}, answers: {}, atext: {} });
  c.notes || (c.notes = {}); c.notes[q] = value;
  return { save: true };
}

/** Réponse rédigée QROC/zone (l.470). */
export function setAtext(e, id, q, value) {
  const c = e.CORR[id] || (e.CORR[id] = { correct: {}, notes: {}, answers: {}, atext: {} });
  c.atext || (c.atext = {}); c.atext[q] = value;
  return { save: true };
}
