# Milestone 1: Extract and lock down (verification report)

Status: **done, waiting for approval before Milestone 2.**
Scope: data extraction, word-for-word engine copy, regression tests. No interface or PWA work.

## What was added

| Path | Role |
|---|---|
| `tools/extract.mjs` | Copies the `DATA` and `ITITLES` literals out of `annales.html` **byte for byte** (no re-serialisation). `--check` mode verifies without writing. |
| `data/questions.json` | The 1,708 dossiers, identical bytes to `annales.html` line 144. |
| `data/item-titles.json` | The 367 EDN item titles, identical bytes to line 145. |
| `data/manifest.json` | SHA-256 of the source and of each extracted file. |
| `js/engine.js` | Scoring, identity, status and grouping functions, **copied line for line** from `annales.html` (9 marked blocks, not re-indented). Only a wrapper `createEngine(DATA, ITITLES, CORR)` was added around them. |
| `tests/*.test.js` | 51 regression tests (`node:test`, no dependencies). |
| `package.json` | `npm test`, `npm run extract`, `npm run check`. **Zero dependencies.** |

`annales.html`, `README.md`, `index.html` and `config/` were not touched.

Left out of the engine on purpose (Milestone 2): localStorage access (`CORR` read, `saveCorr`), and everything that builds HTML or touches the page (`navNb`, `card`, `render`, filters). The test suite lists every excluded line.

## How to verify

```
npm test            # 51 tests, ~2 s
npm run check       # data/ == fresh extraction of annales.html
```

## Original vs extracted counts

Computed independently: the "original" column runs the **original `<script>` of `annales.html`** in a sandbox and reads its in-memory data; the "extracted" column reads `data/*.json`.

| Measure | Original | Extracted | |
|---|---|---|---|
| Dossiers | 1708 | 1708 | ✅ |
| Questions | 3186 | 3186 | ✅ |
| Dossiers EDN/ECN (off) | 994 | 994 | ✅ |
| Questions EDN/ECN (off) | 1836 | 1836 | ✅ |
| Dossiers CCB | 714 | 714 | ✅ |
| Questions CCB | 1350 | 1350 | ✅ |
| Unique dossier IDs | 1708 | 1708 | ✅ |
| Unique question IDs | 3186 | 3186 | ✅ |
| Options (propositions) | 14706 | 14706 | ✅ |
| Official answer keys (`sol`) | 1350 | 1350 | ✅ |
| Accepted QROC answers (`soltext`) | 131 | 131 | ✅ |
| Teaching comments (`snote`) | 408 | 408 | ✅ |
| Per-option justifications | 691 | 691 | ✅ |
| Image references | 291 | 291 | ✅ |
| Distinct subjects | 30 | 30 | ✅ |
| EDN items referenced | 311 | 311 | ✅ |
| Item titles | 367 | 367 | ✅ |
| Exam papers (série × épreuve) | 35 | 35 | ✅ |

Beyond counts: extracted files are **byte-identical** to the literals in `annales.html`. They are equal as JavaScript values (evaluated like a browser would). They are equal **field by field** for every dossier and question, key order included.

SHA-256 values:
- `annales.html`: `668db205…bcdc5` (same as at the Phase 0 audit, enforced by a test)
- `data/questions.json`: `bf738033…19da0`
- `data/item-titles.json`: `814a2d07…0a9e5`

## Test results: 51/51 pass

| File | Tests | What it covers |
|---|---|---|
| `source-untouched.test.js` | 3/3 | `annales.html` hash unchanged; manifest hashes; `extract --check` |
| `data-extraction.test.js` | 6/6 | byte identity, JS-value identity, identity with the original app's in-memory data, field-by-field comparison, item titles |
| `data-integrity.test.js` | 20/20 | totals per corpus/type/format/paper, unique IDs, question numbering, schema, answer-key consistency, key-size table, subjects/items, **pinned anomalies** |
| `assets.test.js` | 6/6 | 291 references exist, safe paths, JPEG/PNG signatures, one folder per paper, orphans, file-name mismatches |
| `engine-verbatim.test.js` | 3/3 | each engine block == cited lines of `annales.html`; only listed lines skipped; each function's source text == the original's |
| `scoring-equivalence.test.js` | 13/13 | see below |

**Scoring equivalence** (original code run from `annales.html` vs `js/engine.js`):
- `scoreQ`: **448,709 comparisons** over all 3,186 real questions. Every subset of options when there are ≤ 6, 48 random subsets otherwise. Key exact / minus one / plus one, invalid letter, user-typed keys for the annales corpus, self-assessment variants. Exact float equality (`Object.is`).
- Dossier and group level: 5 random user states (including fully answered ones) × with/without opened corrections × 3 visibility filters. Compared: `dossierNote`, `dossierAnswered`, `isValidated`, `isCorrected`, `corrDone`, `groupNote`, `groupComplete`, `corrClass`, `itemGroups`, `subGroups`.
- Grouping: `GROUPS`, `_i`/`_gk`, `annaleGroups`, `itemGroups` under 5 filters, search text (`docText`), `esc`.
- Hand-computed edge cases, run on **both** implementations, using real questions only:
  - QRU: right / wrong / two ticks / all / invalid letter / official key beats a typed key.
  - QRM: 0, 1, 2, 3 and 5 discordances, order doesn't matter, single-answer QRM.
  - QRP/QRPL: proportional scoring, **all options ticked = full marks** (original behaviour, kept), 1/3 exact.
  - TCS/QTCS: scored with the QRM rule (kept, as decided).
  - QROC/ZAP/QZONE: self-assessment only.
  - Annales corpus without a key: the user-typed key is used; with no key, behaviour is pinned.
  - CCB dossier: score, "answered", "validated" (by button or by opening the correction), green/yellow status, group score, float sum order.
  - Annales corpus: never a group score; green/yellow driven by typed keys or notes.

**Tamper check**: the suite was rerun on a scratch copy after each deliberate change. Every change made tests fail:

| Deliberate change | Failing tests |
|---|---|
| QRM score for 2 discordances 0.2 → 0.25 in `engine.js` | 5 |
| QRP score wrapped in a cap (`Math.min`) | 2 |
| One answer-key letter changed in `data/questions.json` | 9 |
| One space added to one question | 7 |
| One byte appended to `annales.html` | 2 |
| One referenced picture deleted | 2 |

## Discrepancies found (documented, NOT fixed)

All of these are pinned by tests, so a silent "fix" makes the suite fail. None was changed.

| # | Discrepancy | Where | Impact |
|---|---|---|---|
| D1 | **9 picture file names don't match the question they're attached to** (e.g. QI 22 uses `QI23_q1_1.png`). | CCB Paris Avr. 2026 (P1, P2, P3) | Likely a numbering offset in the file names. Spot check of 2 (QI 22 renal colic, QI 5 "cet ECG") is consistent with the question text. **A person should look at all 9.** |
| D2 | 35 NUL characters (`\u0000`) in 5 texts | ECN 2024 P1 QI 41 (stem); EDN 2025 P3 QI 20 (2 options); CCB Nat. 2026 P1 QI 36 and P3 QI 56 (comments) | Invisible or odd box symbol on screen |
| D3 | 1 zero-width space; 1 byte-order mark at the end of a stem | EDN 2023 P1 QI 20 (option); CCB Avr. 2025 P2 DP 12 Q5 | Invisible; can break search on that word |
| D4 | All 5 options have **empty text** (key = C) | CCB Nat. 2026 P1 QI 30 | Question can't be answered meaningfully |
| D5 | Options listed out of letter order (e.g. C, B, A, D, E, F) | CCB Nat. 2026: P1 DP 2 Q6, P1 QI 57, P2 QI 25, P3 QI 29 | Displayed in that order; key letters still valid |
| D6 | 2 "TCS" entries with no options (they are the *Nota bene* instructions) | EDN 2025 P2 DP 39 Q1, EDN 2025 R1 DP 37 Q1 | Shown as an answerable question |
| D7 | 13 zone questions (QZONE) with **no picture** at all | CCB (Déc. 2025, Avr. 2025, Nat. 2026) | Can't be done; self-assessment only |
| D8 | Export leftovers in comments: 12 × "Poids (en Kg) …", 1 × "docimologie_…", 3 starting with a date ("29/09 …"); 17 accepted-answer lists ending with ";" | CCB `snote` / `soltext` | Cosmetic; hint of extraction from another platform (licensing, see Phase 0) |
| D9 | 3 stems end with a line break or BOM | see D3 + 2 CCB DPs | Cosmetic |
| D10 | 166 dossiers without an EDN item; 7 without a subject (6 LCA + CCB Nat. 2026 P1 QI 10) | both corpora | Invisible to item/subject filters |
| D11 | README says "31 spécialités"; data has **30** | `README.md` | Documentation mismatch |
| D12 | 3 QRP with a single correct answer (QRP normally expects ≥ 2) | CCB Déc. 2025 P2 QI 21; Avr. 2026 P1 DP 11 Q2; Avr. 2026 P2 DP 3 Q1 | May be right; worth checking against the source |
| D13 | 24 item titles cut with "…" | `ITITLES` | Cosmetic |
| D14 | 2 unused duplicate pictures (`… 3.jpeg`); `.gitignore` covers `* 2.*` only | `config/images/ECN23bMar_U1/` | 2 wasted files in the offline download |
| D15 | Scoring behaviours kept as decided: QRP/QRPL "tick everything = full marks"; TCS via the QRM rule; annales corpus without a key gives non-zero scores internally (never displayed). | `scoreQ` | Will be handled in the UI (QRP cap) per the agreed plan |

Informational (not errors): 5 generic stems appear twice across papers (e.g. "Quel traitement proposez-vous ?"). Each dossier keeps its own ID.

## Notes
- `data/questions.json` holds the same content as `annales.html`. It does not expose anything that isn't already public in this repo. The private-deployment decision still applies.
- `createEngine()` adds the runtime fields `_i` and `_gk` to dossier objects **in memory**, exactly like the original. Files are never changed.
- Test names and code comments are in French, to match the existing code.

## Next (needs your approval)
Milestone 2: modular app at feature parity (new `index.html` using `js/engine.js` + `data/`, same behaviour as `annales.html`, side-by-side check).
