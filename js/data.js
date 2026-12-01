// Chargement des données : téléchargement → contrôle d'intégrité → lecture JSON.
// Aucune donnée n'est jamais modifiée ici.
//
// Intégrité : trois états distincts.
//   "verified"     : empreintes SHA-256 conformes à celles épinglées dans js/data-pins.js.
//   "unverifiable" : le navigateur ne peut pas calculer l'empreinte (crypto.subtle absent,
//                    p. ex. http:// sur une adresse IP locale). Avertissement visible permanent.
//                    Interdit en production.
//   "mismatch"     : empreinte ou taille différente. Erreur bloquante : rien n'est affiché.
//
// Mode de déploiement :
//   "dev"        : localhost ou réseau local (tools/serve.mjs, test sur iPad en Wi-Fi).
//   "production" : toute autre adresse. Exige HTTPS ET intégrité "verified".
//   "file"       : ouverture directe du fichier (file://) : non pris en charge (utiliser annales.html).

import { DATA_PINS } from "./data-pins.js";

export const FILES = {
  questions: "data/questions.json",
  titles: "data/item-titles.json",
  issues: "data/known-issues.json",
};

export class LoadError extends Error {
  /** @param {"file"|"insecure"|"network"|"integrity-mismatch"|"integrity-unverifiable"|"parse"|"schema"} kind */
  constructor(kind, message, detail = "") {
    super(message);
    this.kind = kind;
    this.detail = detail;
  }
}

const PRIVATE_HOST = /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}|[a-z0-9-]+\.local)$/i;

export function deploymentMode(loc) {
  if (loc.protocol === "file:") return "file";
  return PRIVATE_HOST.test(loc.hostname) ? "dev" : "production";
}

const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** Vérifie un fichier téléchargé contre son empreinte épinglée. */
export async function checkIntegrity(path, buf, subtle, pins = DATA_PINS) {
  const pin = pins[path];
  if (!pin) throw new LoadError("integrity-mismatch", `Aucune empreinte attendue pour ${path}.`);
  if (buf.byteLength !== pin.bytes) {
    throw new LoadError("integrity-mismatch", `Taille inattendue pour ${path}.`, `${buf.byteLength} octets reçus, ${pin.bytes} attendus`);
  }
  if (!subtle) return "unverifiable";
  const got = hex(await subtle.digest("SHA-256", buf));
  if (got !== pin.sha256) {
    throw new LoadError("integrity-mismatch", `Empreinte inattendue pour ${path}.`, `reçue ${got.slice(0, 12)}…, attendue ${pin.sha256.slice(0, 12)}…`);
  }
  return "verified";
}

async function fetchBytes(fetchFn, path) {
  let res;
  try {
    res = await fetchFn(path, { cache: "no-cache" });
  } catch (err) {
    throw new LoadError("network", `Impossible de télécharger ${path}.`, String(err && err.message || err));
  }
  if (!res.ok) throw new LoadError("network", `Impossible de télécharger ${path}.`, `HTTP ${res.status}`);
  return res.arrayBuffer();
}

function parseJson(path, buf) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    throw new LoadError("parse", `${path} n'est pas un texte UTF-8 valide.`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new LoadError("parse", `${path} n'est pas un JSON valide.`, String(err.message));
  }
}

/**
 * Charge les trois fichiers.
 * @returns {Promise<{DATA:Array, ITITLES:Object, KNOWN:Object, integrity:"verified"|"unverifiable", mode:string}>}
 */
export async function loadData({ fetch: fetchFn, subtle, location, pins = DATA_PINS }) {
  const mode = deploymentMode(location);
  if (mode === "file") {
    throw new LoadError("file", "Cette version doit être ouverte via un serveur web (http ou https).",
      "Pour un usage hors ligne en double-clic, ouvrir annales.html. Pour tester : npm run serve.");
  }
  if (mode === "production" && location.protocol !== "https:") {
    throw new LoadError("insecure", "Connexion non sécurisée : HTTPS est obligatoire en production.");
  }
  const paths = [FILES.questions, FILES.titles, FILES.issues];
  const bufs = await Promise.all(paths.map((p) => fetchBytes(fetchFn, p)));
  const states = [];
  for (let i = 0; i < paths.length; i++) states.push(await checkIntegrity(paths[i], bufs[i], subtle, pins));
  const integrity = states.every((s) => s === "verified") ? "verified" : "unverifiable";
  if (integrity !== "verified" && mode === "production") {
    throw new LoadError("integrity-unverifiable",
      "Impossible de vérifier l'intégrité des données : affichage refusé en production.");
  }
  const DATA = parseJson(paths[0], bufs[0]);
  const ITITLES = parseJson(paths[1], bufs[1]);
  const KNOWN = parseJson(paths[2], bufs[2]);
  if (!Array.isArray(DATA) || !ITITLES || typeof ITITLES !== "object" || !KNOWN || !Array.isArray(KNOWN.issues)) {
    throw new LoadError("schema", "Structure des données inattendue.");
  }
  return { DATA, ITITLES, KNOWN, integrity, mode };
}
