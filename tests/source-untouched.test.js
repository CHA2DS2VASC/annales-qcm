// annales.html doit rester strictement identique ; data/ doit en être l'extraction exacte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { ORIGINAL_SHA256, rel, readJson } from "./helpers.js";
import { sha256 } from "../tools/extract.mjs";

test("annales.html n'a pas été modifié (empreinte SHA-256 de l'audit)", () => {
  assert.equal(sha256(readFileSync(rel("annales.html"))), ORIGINAL_SHA256);
});

test("js/engine.js et les données extraites n'ont pas été modifiés depuis le Milestone 1", () => {
  const pinned = {
    "js/engine.js": "b0bd4c408170c4d96d7ce4840e31ccad8d3c96531e616711978e162b381020a2",
    "data/questions.json": "bf7380337356772f77d57a27dcc9c40c16ff700ebbfb820f9c4bb032e0b19da0",
    "data/item-titles.json": "814a2d0762cc6c2df3f6ddfca88161164e98540deeedfb0c241146f29bf0a9e5",
  };
  for (const [f, h] of Object.entries(pinned)) assert.equal(sha256(readFileSync(rel(f))), h, f);
});

test("data/manifest.json se réfère bien à cette version de annales.html", () => {
  const m = readJson("data/manifest.json");
  assert.equal(m.sourceSha256, ORIGINAL_SHA256);
  for (const [file, meta] of Object.entries(m.files)) {
    const buf = readFileSync(rel(file));
    assert.equal(buf.length, meta.bytes, file);
    assert.equal(sha256(buf), meta.sha256, file);
  }
});

test("tools/extract.mjs --check : data/ est identique à une nouvelle extraction", () => {
  const r = spawnSync(process.execPath, [rel("tools/extract.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});
