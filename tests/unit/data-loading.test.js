// U1 + U9 : chargement, états d'intégrité, règle de production, contrôle de schéma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rel } from "../helpers.js";
import { loadData, deploymentMode, checkIntegrity, FILES } from "../../js/data.js";
import { DATA_PINS } from "../../js/data-pins.js";
import { schemaErrors, detectAnomalies, compareWithKnown } from "../../js/validate.js";
import { sha256 } from "../../tools/extract.mjs";

const real = Object.fromEntries(Object.values(FILES).map((p) => [p, readFileSync(rel(p))]));
const subtle = globalThis.crypto.subtle;
const DEV = { protocol: "http:", hostname: "localhost" };
const PROD = { protocol: "https:", hostname: "qcm.example.org" };

/** fetch simulé : sert les vrais fichiers, avec des remplacements éventuels. */
function fakeFetch(over = {}) {
  const calls = [];
  const f = async (path) => {
    calls.push(path);
    const o = over[path];
    if (o === "throw") throw new TypeError("Failed to fetch");
    if (o === 404) return { ok: false, status: 404 };
    const buf = o instanceof Uint8Array ? o : real[path];
    return { ok: true, status: 200, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };
  f.calls = calls;
  return f;
}
async function rejects(p, kind) {
  await assert.rejects(p, (err) => { assert.equal(err.kind, kind, err.message); return true; });
}

test("U9 mode de déploiement : file / dev (localhost, LAN) / production", () => {
  const m = (protocol, hostname) => deploymentMode({ protocol, hostname });
  assert.equal(m("file:", ""), "file");
  for (const h of ["localhost", "127.0.0.1", "192.168.1.20", "10.0.0.5", "172.20.1.1", "mon-mac.local", "[::1]"]) assert.equal(m("http:", h), "dev", h);
  for (const h of ["qcm.example.org", "8.8.8.8", "172.32.0.1", "user.github.io"]) assert.equal(m("https:", h), "production", h);
});

test("U9 les empreintes épinglées dans le code correspondent aux fichiers", () => {
  for (const [p, buf] of Object.entries(real)) {
    assert.equal(DATA_PINS[p].bytes, buf.length, p);
    assert.equal(DATA_PINS[p].sha256, sha256(buf), p);
  }
  const loader = readFileSync(rel("js/data.js"), "utf8");
  assert.ok(!loader.includes("manifest"), "la vérification ne doit pas lire data/manifest.json");
});

test("U1/U9 données réelles en dev : intégrité « verified », chargement complet", async () => {
  const r = await loadData({ fetch: fakeFetch(), subtle, location: DEV });
  assert.equal(r.integrity, "verified");
  assert.equal(r.mode, "dev");
  assert.equal(r.DATA.length, 1708);
  assert.equal(Object.keys(r.ITITLES).length, 367);
  assert.equal(r.KNOWN.issues.length, 282);
});

test("U9 production en HTTPS : « verified » obligatoire et obtenu", async () => {
  const r = await loadData({ fetch: fakeFetch(), subtle, location: PROD });
  assert.equal(r.integrity, "verified");
  assert.equal(r.mode, "production");
});

test("U9 intégrité invérifiable (pas de crypto.subtle) : acceptée en dev avec l'état « unverifiable »", async () => {
  const r = await loadData({ fetch: fakeFetch(), subtle: undefined, location: { protocol: "http:", hostname: "192.168.1.20" } });
  assert.equal(r.integrity, "unverifiable");
  assert.equal(r.DATA.length, 1708);
});

test("U9 intégrité invérifiable en production : refus", async () => {
  await rejects(loadData({ fetch: fakeFetch(), subtle: undefined, location: PROD }), "integrity-unverifiable");
});

test("U9 production sans HTTPS : refus avant tout téléchargement", async () => {
  const f = fakeFetch();
  await rejects(loadData({ fetch: f, subtle, location: { protocol: "http:", hostname: "qcm.example.org" } }), "insecure");
  assert.equal(f.calls.length, 0);
});

test("U1 ouverture en file:// : erreur explicite", async () => {
  await rejects(loadData({ fetch: fakeFetch(), subtle, location: { protocol: "file:", hostname: "" } }), "file");
});

test("U1 un octet modifié (même taille) : « mismatch », et JAMAIS de lecture des données", async () => {
  const bad = new Uint8Array(real[FILES.questions]);
  bad[10] = bad[10] === 0x7b ? 0x5b : 0x7b;              // reste de la même taille
  await rejects(loadData({ fetch: fakeFetch({ [FILES.questions]: bad }), subtle, location: DEV }), "integrity-mismatch");
  const garbage = new Uint8Array(real[FILES.questions].length).fill(0x41); // pas du JSON, même taille
  await rejects(loadData({ fetch: fakeFetch({ [FILES.questions]: garbage }), subtle, location: DEV }), "integrity-mismatch");
});

test("U1 taille différente : « mismatch », même sans crypto.subtle", async () => {
  const cut = real[FILES.questions].subarray(0, 1000);
  await rejects(loadData({ fetch: fakeFetch({ [FILES.questions]: cut }), subtle: undefined, location: DEV }), "integrity-mismatch");
});

test("U1 JSON tronqué (empreintes ajustées pour atteindre l'étape de lecture) : erreur de lecture", async () => {
  const cut = new Uint8Array(real[FILES.questions].subarray(0, 5000));
  const pins = { ...DATA_PINS, [FILES.questions]: { bytes: cut.length, sha256: sha256(cut) } };
  await rejects(loadData({ fetch: fakeFetch({ [FILES.questions]: cut }), subtle, location: DEV, pins }), "parse");
});

test("U1 fichier manquant (404) ou réseau coupé : erreur réseau", async () => {
  await rejects(loadData({ fetch: fakeFetch({ [FILES.titles]: 404 }), subtle, location: DEV }), "network");
  await rejects(loadData({ fetch: fakeFetch({ [FILES.issues]: "throw" }), subtle, location: DEV }), "network");
});

test("U1 fichier sans empreinte épinglée : refusé", async () => {
  await assert.rejects(checkIntegrity("data/autre.json", new ArrayBuffer(3), subtle), (e) => e.kind === "integrity-mismatch");
});

test("U1 schéma : aucune erreur sur les vraies données ; anomalies détectées == problèmes connus", () => {
  const D = JSON.parse(real[FILES.questions]), I = JSON.parse(real[FILES.titles]), K = JSON.parse(real[FILES.issues]);
  assert.deepEqual(schemaErrors(D, I), []);
  const cmp = compareWithKnown(detectAnomalies(D, I), K);
  assert.deepEqual(cmp, { unexpected: [], notDetected: [] });
});

test("U1 schéma : une anomalie NON documentée est signalée comme inattendue", () => {
  const D = JSON.parse(real[FILES.questions]), I = JSON.parse(real[FILES.titles]), K = JSON.parse(real[FILES.issues]);
  D[0].questions[0].props[1][1] = "";                    // copie en mémoire, pour le test uniquement
  const cmp = compareWithKnown(detectAnomalies(D, I), K);
  assert.deepEqual(cmp.unexpected, ["D4 ECN 2023|U1|QI|1#1"]);
  D[0].questions[0].format = "XYZ";
  assert.ok(schemaErrors(D, I).some((x) => x.msg.includes("format inconnu")));
});
