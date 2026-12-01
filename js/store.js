// Sauvegarde locale des réponses : MÊME clé et MÊME format que annales.html
// ("annales_corrections" = { [dossier]: { answers, correct, notes, atext, self, validated } }).
// Les deux versions de l'application lisent et écrivent donc les mêmes données.
//
// Sûreté :
//  - Valeur illisible au démarrage : copiée telle quelle sous une clé de secours AVANT toute
//    écriture ; si la copie échoue, plus aucune écriture n'écrase la valeur d'origine.
//  - Entrées de forme invalide : mises de côté (non chargées dans le moteur) mais réécrites
//    telles quelles à chaque sauvegarde, donc jamais perdues.
//  - Échec d'écriture (quota…) : signalé ; les réponses restent en mémoire, nouvel essai à la
//    sauvegarde suivante.
//  - Import transactionnel : instantané brut → lecture → validation → fusion sur une copie →
//    écriture → relecture. Au moindre échec, la valeur brute d'origine est restaurée à
//    l'identique et la mémoire n'est pas modifiée.

export const KEY = "annales_corrections";
export const BACKUP_PREFIX = "annales_corrections.secours.";

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Forme acceptée pour une entrée (anciens états partiels compris). */
export function validEntry(c) {
  if (!isObj(c)) return false;
  for (const k of ["answers", "correct"]) {
    if (c[k] === undefined || c[k] === null) continue;
    if (!isObj(c[k])) return false;
    for (const v of Object.values(c[k])) {
      if (v !== null && !(Array.isArray(v) && v.every((s) => typeof s === "string"))) return false;
    }
  }
  for (const k of ["notes", "atext"]) {
    if (c[k] === undefined || c[k] === null) continue;
    if (!isObj(c[k])) return false;
    for (const v of Object.values(c[k])) if (v !== null && typeof v !== "string") return false;
  }
  if (c.self !== undefined && c.self !== null) {
    if (!isObj(c.self)) return false;
    for (const v of Object.values(c.self)) if (v !== null && v !== 0 && v !== 1) return false;
  }
  if (c.validated !== undefined && typeof c.validated !== "boolean") return false;
  return true;
}

export function splitValid(obj) {
  const valid = {}, invalid = {};
  for (const [k, v] of Object.entries(obj)) (validEntry(v) ? valid : invalid)[k] = v;
  return { valid, invalid };
}

export class ImportError extends Error {
  constructor(step, message, detail = "") { super(message); this.step = step; this.detail = detail; }
}

/**
 * @param {Storage|null} storage  localStorage (ou null s'il est inaccessible)
 * @param {{clone?:Function, stringify?:Function, stamp?:Function}} deps  injectables pour les tests
 */
export function createStore(storage, deps = {}) {
  const clone = deps.clone || ((o) => structuredClone(o));
  const stringify = deps.stringify || ((o) => JSON.stringify(o));
  const stamp = deps.stamp || (() => new Date().toISOString().replace(/[:.]/g, "-"));
  let available = !!storage;
  let protectRaw = false;
  let quarantine = {};

  const full = (corr) => (Object.keys(quarantine).length ? { ...quarantine, ...corr } : corr);

  function backupRaw(raw, warnings, kind) {
    const key = BACKUP_PREFIX + stamp();
    try {
      storage.setItem(key, raw);
      if (storage.getItem(key) !== raw) throw new Error("relecture différente");
      warnings.push({ kind, backupKey: key });
    } catch (err) {
      protectRaw = true;
      warnings.push({ kind: kind + "-unprotected", detail: String(err && err.message || err) });
    }
  }

  function load() {
    const warnings = [];
    if (!storage) return { corr: {}, warnings: [{ kind: "storage-unavailable" }] };
    let raw;
    try {
      raw = storage.getItem(KEY);
    } catch (err) {
      available = false;
      return { corr: {}, warnings: [{ kind: "storage-unavailable", detail: String(err && err.message || err) }] };
    }
    if (raw === null || raw === "") return { corr: {}, warnings };   // annales.html : JSON.parse(raw||"{}")
    let parsed;
    try { parsed = JSON.parse(raw); } catch { parsed = undefined; }
    if (!isObj(parsed)) {
      backupRaw(raw, warnings, "corrupt-saved");
      return { corr: {}, warnings };
    }
    const { valid, invalid } = splitValid(parsed);
    if (Object.keys(invalid).length) {
      backupRaw(raw, warnings, "invalid-entries");
      warnings.push({ kind: "invalid-entries-list", ids: Object.keys(invalid) });
      quarantine = invalid;
    }
    return { corr: valid, warnings };
  }

  function save(corr) {
    if (!available) return { ok: false, error: "unavailable" };
    if (protectRaw) return { ok: false, error: "protected" };
    try {
      storage.setItem(KEY, stringify(full(corr)));
      return { ok: true };
    } catch (err) {
      const quota = err && (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014);
      return { ok: false, error: quota ? "quota" : "write", detail: String(err && err.message || err) };
    }
  }

  function restore(snapshot) {
    if (snapshot === null) storage.removeItem(KEY);
    else storage.setItem(KEY, snapshot);
    if (storage.getItem(KEY) !== snapshot) throw new Error("valeur restaurée différente");
  }

  /** Import transactionnel. `corr` (objet du moteur) n'est modifié qu'en cas de succès complet. */
  function importText(text, corr) {
    const persist = available && !protectRaw;
    if (available && protectRaw) {
      return { ok: false, step: "refused", message: "Import refusé : la sauvegarde illisible n'a pas pu être protégée." };
    }
    let snapshot = null, wrote = false;
    try {
      if (persist) {
        try { snapshot = storage.getItem(KEY); } catch (err) { throw new ImportError("snapshot", "Lecture de l'état actuel impossible.", String(err)); }
      }
      let parsed;
      try { parsed = JSON.parse(text); } catch (err) { throw new ImportError("parse", "Fichier invalide : ce n'est pas du JSON.", String(err.message)); }
      if (!isObj(parsed)) throw new ImportError("validate", "Fichier invalide : un objet { dossier: réponses } est attendu.");
      const bad = Object.keys(parsed).filter((k) => !validEntry(parsed[k]));
      if (bad.length) throw new ImportError("validate", `Fichier invalide : ${bad.length} entrée(s) de forme incorrecte.`, bad.slice(0, 5).join(" ; "));
      let next, s;
      try {
        next = clone(full(corr));
        Object.assign(next, clone(parsed));                 // règle d'origine : remplacement par dossier
      } catch (err) { throw new ImportError("merge", "Fusion impossible.", String(err && err.message || err)); }
      try { s = stringify(next); } catch (err) { throw new ImportError("serialize", "Sérialisation impossible.", String(err && err.message || err)); }
      if (persist) {
        wrote = true;
        try { storage.setItem(KEY, s); } catch (err) {
          throw new ImportError("write", "Écriture impossible (espace de stockage plein ?).", String(err && err.message || err));
        }
        let back;
        try { back = storage.getItem(KEY); } catch (err) { throw new ImportError("verify", "Relecture impossible.", String(err)); }
        if (back !== s) throw new ImportError("verify", "La relecture ne correspond pas à l'écriture.");
      }
      // Validé et écrit : on met à jour la mémoire.
      const { valid, invalid } = splitValid(next);
      for (const k of Object.keys(corr)) delete corr[k];
      Object.assign(corr, valid);
      quarantine = invalid;
      return { ok: true, count: Object.keys(parsed).length, saved: persist };
    } catch (err) {
      let restored = !wrote;
      if (wrote) {
        try { restore(snapshot); restored = true; } catch { restored = false; }
      }
      return {
        ok: false, step: err.step || "unknown", message: err.message || String(err), detail: err.detail || "",
        restored,
      };
    }
  }

  function exportText(corr) {
    return JSON.stringify(full(corr), null, 2);   // même mise en forme que annales.html
  }

  return {
    load, save, importText, exportText,
    get available() { return available; },
    get protected() { return protectRaw; },
    get quarantined() { return Object.keys(quarantine); },
  };
}
