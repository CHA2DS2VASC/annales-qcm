// Contrôle des données au chargement : schéma + détection des anomalies.
// Ne corrige RIEN. Les anomalies déjà documentées (data/known-issues.json) sont attendues ;
// toute autre anomalie est signalée comme « inattendue » dans le panneau de contrôle.

const FORMATS = new Set(["QRU", "QRM", "QRP", "QRPL", "QROC", "ZAP", "QZONE", "TCS", "QTCS"]);
const TYPES = new Set(["DP", "KFP", "QI", "TCS", "LCA"]);
const QKEYS = new Set(["num", "format", "enonce", "props", "images", "sol", "soltext", "snote"]);
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const dossierId = (d) => d.serie + "|" + d.ep + "|" + d.type + "|" + d.num;
export const questionId = (d, q) => dossierId(d) + "#" + q.num;

const isStrArr = (a) => Array.isArray(a) && a.every((s) => typeof s === "string");

/** Erreurs de schéma (structure). Une erreur ici = donnée inexploitable, à signaler. */
export function schemaErrors(DATA, ITITLES) {
  const errs = [];
  const err = (target, msg) => errs.push({ target, msg });
  if (!Array.isArray(DATA)) return [{ target: "DATA", msg: "n'est pas une liste" }];
  const seen = new Set();
  for (const d of DATA) {
    if (!d || typeof d !== "object") { err("?", "dossier invalide"); continue; }
    const id = dossierId(d);
    if (seen.has(id)) err(id, "identifiant en double");
    seen.add(id);
    if (!["off", "ccb"].includes(d.corpus)) err(id, "corpus inconnu");
    if (typeof d.serie !== "string" || !d.serie || typeof d.ep !== "string" || !d.ep) err(id, "série/épreuve");
    if (!TYPES.has(d.type)) err(id, "type inconnu");
    if (!Number.isInteger(d.num)) err(id, "numéro");
    if (!isStrArr(d.mats)) err(id, "matières");
    if (!Array.isArray(d.items) || !d.items.every(Number.isInteger)) err(id, "items");
    if (typeof d.enonce !== "string") err(id, "énoncé");
    if (!isStrArr(d.dimages)) err(id, "images du dossier");
    if (!Array.isArray(d.questions) || !d.questions.length) { err(id, "questions"); continue; }
    const qnums = new Set();
    for (const q of d.questions) {
      const qid = id + "#" + (q && q.num);
      if (!q || typeof q !== "object") { err(qid, "question invalide"); continue; }
      if (qnums.has(q.num)) err(qid, "numéro de question en double");
      qnums.add(q.num);
      for (const k of Object.keys(q)) if (!QKEYS.has(k)) err(qid, "clé inconnue " + k);
      if (!Number.isInteger(q.num)) err(qid, "numéro");
      if (!FORMATS.has(q.format)) err(qid, "format inconnu " + q.format);
      if (typeof q.enonce !== "string") err(qid, "énoncé");
      if (!isStrArr(q.images)) err(qid, "images");
      if (!Array.isArray(q.props) || !q.props.every((p) => isStrArr(p) && (p.length === 2 || p.length === 3))) {
        err(qid, "propositions");
        continue;
      }
      const letters = q.props.map((p) => p[0]);
      if (new Set(letters).size !== letters.length || !letters.every((l) => l.length === 1 && LETTERS.includes(l))) err(qid, "lettres");
      if ("sol" in q && (!isStrArr(q.sol) || !q.sol.every((l) => letters.includes(l)))) err(qid, "corrigé");
      if ("soltext" in q && typeof q.soltext !== "string") err(qid, "réponse attendue");
      if ("snote" in q && typeof q.snote !== "string") err(qid, "commentaire");
    }
  }
  if (!ITITLES || typeof ITITLES !== "object" || Array.isArray(ITITLES)) err("ITITLES", "titres d'items");
  return errs;
}

/** Anomalies détectées : [{ id: "D4", target }]. Détection indépendante de data/known-issues.json. */
export function detectAnomalies(DATA, ITITLES) {
  const out = [];
  const add = (id, target) => out.push({ id, target });
  for (const d of DATA) {
    const id = dossierId(d);
    const prefix = d.type + d.num + "_";
    for (const s of d.dimages) if (!String(s.split("/").pop()).startsWith(prefix)) add("D1", id);
    if (!d.items.length || !d.mats.length) add("D10", id);
    if (d.type === "LCA") add("D16", id);
    else if (d.type !== "QI" && !d.enonce) add("D17", id);
    for (const q of d.questions) {
      const qid = id + "#" + q.num;
      for (const s of q.images) if (!String(s.split("/").pop()).startsWith(prefix)) add("D1", qid);
      const texts = [q.enonce, ...q.props.flatMap((p) => p.slice(1)), q.snote || "", q.soltext || ""].join("\n");
      if (texts.includes("\u0000")) add("D2", qid);
      if (/[​﻿]/.test(texts)) add("D3", qid);
      if (q.props.length && q.props.some((p) => p[1].trim() === "")) add("D4", qid);
      if (q.props.map((p) => p[0]).join("") !== LETTERS.slice(0, q.props.length)) add("D5", qid);
      if ((q.format === "TCS" || q.format === "QTCS") && !q.props.length) add("D6", qid);
      if ((q.format === "ZAP" || q.format === "QZONE") && !q.images.length && !d.dimages.length) add("D7", qid);
      const sn = q.snote || "";
      if (sn.includes("Poids (en Kg)") || sn.includes("docimologie_") || /^\d\d\/\d\d /.test(sn) ||
          (q.soltext || "").trim().endsWith(";")) add("D8", qid);
      if (q.enonce !== q.enonce.trim()) add("D9", qid);
      if (q.format === "QRP" && Array.isArray(q.sol) && q.sol.length === 1) add("D12", qid);
    }
  }
  for (const [k, v] of Object.entries(ITITLES)) if (typeof v === "string" && v.endsWith("…")) add("D13", "item:" + k);
  return out;
}

/** Compare la détection à la liste documentée. */
export function compareWithKnown(detected, known) {
  const key = (x) => x.id + " " + x.target;
  const knownKeys = new Set(known.issues.map(key));
  const detKeys = new Set(detected.map(key));
  return {
    unexpected: [...detKeys].filter((k) => !knownKeys.has(k)),
    notDetected: [...knownKeys].filter((k) => !detKeys.has(k)),
  };
}

/** Index des problèmes connus par cible, pour l'affichage. */
export function indexKnown(known) {
  const by = new Map();
  for (const x of known.issues) {
    if (!by.has(x.target)) by.set(x.target, []);
    by.get(x.target).push(x);
  }
  return by;
}
