// Références d'images : présence, format, chemins, fichiers orphelins.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { loadExtracted, rel, ROOT, did } from "./helpers.js";

const { DATA } = loadExtracted();
const refs = DATA.flatMap((d) => [
  ...d.dimages.map((src) => ({ d, src, q: null })),
  ...d.questions.flatMap((q) => q.images.map((src) => ({ d, src, q: q.num }))),
]);
const walk = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const onDisk = walk(rel("config")).map((p) => path.relative(ROOT, p).split(path.sep).join("/"));

test("291 références d'images, toutes uniques (202 annales + 89 CCB)", () => {
  assert.equal(refs.length, 291);
  assert.equal(new Set(refs.map((r) => r.src)).size, 291);
  assert.equal(refs.filter((r) => r.src.startsWith("config/images/")).length, 202);
  assert.equal(refs.filter((r) => r.src.startsWith("config/images_ccb/")).length, 89);
});

test("chemins relatifs sûrs (pas d'URL, pas de .., pas d'antislash)", () => {
  for (const { src, d } of refs) {
    assert.match(src, /^config\/images(_ccb)?\/[^/]+\/[^/]+\.(jpeg|png)$/, did(d) + " " + src);
    assert.ok(!src.includes("..") && !src.includes("\\") && !/^[a-z]+:/i.test(src), src);
  }
});

test("chaque image référencée existe, n'est pas vide et a la bonne signature (JPEG/PNG)", () => {
  for (const { src } of refs) {
    const st = statSync(rel(src));
    assert.ok(st.isFile() && st.size > 0, src);
    const b = readFileSync(rel(src)).subarray(0, 4);
    if (src.endsWith(".png")) assert.equal(b.toString("hex"), "89504e47", src);
    else assert.equal(b.subarray(0, 2).toString("hex"), "ffd8", src);
  }
});

test("une épreuve = un dossier d'images, et inversement", () => {
  const m = {};
  for (const { d, src } of refs) (m[d.serie + "|" + d.ep] ||= new Set()).add(src.split("/")[2]);
  const folders = Object.values(m).map((s) => [...s]);
  assert.ok(folders.every((f) => f.length === 1));
  assert.equal(new Set(folders.flat()).size, folders.length);
});

test("fichiers non référencés : exactement les 2 doublons connus", () => {
  const used = new Set(refs.map((r) => r.src));
  assert.deepEqual(onDisk.filter((f) => !used.has(f)).sort(), [
    "config/images/ECN23bMar_U1/DP17_q0_5 3.jpeg",
    "config/images/ECN23bMar_U1/DP37_q0_8 3.jpeg",
  ]);
  assert.equal(onDisk.length, 293);
});

test("anomalie conservée : 9 images CCB Avr. 2026 dont le nom de fichier ne correspond pas au numéro du dossier", () => {
  // Décalage de numérotation dans les noms de fichiers. Contrôle ponctuel (QI 22, QI 5) : le texte
  // de la question correspond bien à une image. À vérifier visuellement par un humain.
  const bad = refs.filter(({ d, src }) => !src.split("/")[3].startsWith(d.type + d.num + "_"));
  assert.deepEqual(bad.map(({ d, src }) => did(d) + " -> " + src.split("/").slice(2).join("/")), [
    "CCB Paris Avr. 2026|P1|QI|22 -> CCB2026_P1/QI23_q1_1.png",
    "CCB Paris Avr. 2026|P2|QI|5 -> CCB2026_P2/QI4_q1_1.png",
    "CCB Paris Avr. 2026|P2|KFP|3 -> CCB2026_P2/DP2_d_1.png",
    "CCB Paris Avr. 2026|P2|QI|25 -> CCB2026_P2/DP6_q5_1.png",
    "CCB Paris Avr. 2026|P2|QI|37 -> CCB2026_P2/QI38_q1_1.png",
    "CCB Paris Avr. 2026|P2|QI|58 -> CCB2026_P2/DP7_q5_1.png",
    "CCB Paris Avr. 2026|P3|QI|9 -> CCB2026_P3/QI8_q1_1.png",
    "CCB Paris Avr. 2026|P3|DP|4 -> CCB2026_P3/DP2_q1_1.png",
    "CCB Paris Avr. 2026|P3|DP|12 -> CCB2026_P3/DP11_q6_1.png",
  ]);
});
