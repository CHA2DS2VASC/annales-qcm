# Milestone 2: Application foundation (verification report)

Status: **all applicable acceptance tests pass. Waiting for your review before Milestone 3.**
Branch: `claude/upbeat-hypatia-d3hnzz` (not merged into `main`).
Environment: Node 22.23.5, Playwright 1.63.0, Chromium 1243 (headless). No WebKit available (see limits).

## 1. What was built

A new modular app, **`app.html`**, that loads the extracted data and the word-for-word engine, and behaves like `annales.html`. `index.html` still redirects to `annales.html`.

| Layer | Files | Role |
|---|---|---|
| Data loading | `js/data.js`, `js/data-pins.js` (generated), `js/validate.js` | Download → SHA-256 check against **pinned** fingerprints → JSON parse → schema check → anomaly detection compared with the known-issues list |
| Storage | `js/store.js` | Same key `annales_corrections`, same format. Backup of unreadable data, quarantine of malformed entries, quota handling, **transactional import** |
| Business logic | `js/actions.js`, `js/filters.js`, `js/models.js` | Original handlers, filters, `render()` and `card()` ported as pure functions (no DOM). All scoring goes through `js/engine.js` |
| App state | `js/state.js`, `js/commands.js` | UI state + event bus. Commands = action → save → event |
| Rendering | `js/render.js`, `js/views/*.js`, `css/app.css`, `app.html` | Toolbar, sidebar, dossier cards, questions, picture viewer, notices, clean copy, drawer |
| Boot | `js/app.js` (112 lines) | Wires the modules; no business logic |
| Known issues | `data/known-issues.json`, `docs/unresolved-issues.md` | 282 entries, 7 categories, shown as discreet, collapsible warnings |
| Tools | `tools/serve.mjs` (`npm run serve`), `tools/extract.mjs` (now also writes the pins) | Local server for computer and iPad testing. No dependencies |

Still **not modified**: `annales.html`, `index.html`, `data/questions.json`, `data/item-titles.json`, `config/`, `js/engine.js`. `package.json` still has **zero dependencies**: Playwright is the pre-installed copy, loaded only by the browser tests.

### Formats handled
- **With options** (QRU, QRM, QRP, QRPL, TCS, QTCS): tick / untick, key entry (annales), correction colours, CCB per-option justifications.
- **Free text** (QROC): answer box, accepted answers (raw), comment, self-assessment (CCB).
- **Picture zone** (ZAP, QZONE): picture(s) + free text + self-assessment.
- **Source edge cases**: TCS without options, empty options, zone question without a picture, out-of-order letters. Shown as stored, with a warning.
- **Progressive DP/KFP/TCS/LCA, and QI blocks**: same behaviour as the original.

## 2. Integrity and trust (final point 1)
- Three states, visible on `<body data-integrity>` and in the footer:
  - **verified**: all three files match.
  - **unverifiable**: the browser can't compute SHA-256 (plain http on a LAN address). A **permanent banner** says so (no close button).
  - **mismatch**: a blocking error screen. **Nothing is parsed or displayed** (tested by changing one byte without changing the size).
- **Production** = any host that isn't localhost or a private LAN address. Rules:
  - plain http is refused before anything is downloaded;
  - "unverifiable" is refused;
  - only https + verified loads.
- **Where trust comes from**: the expected fingerprints live **in the app code** (`js/data-pins.js`), not in `data/manifest.json`. The loader never reads the manifest (a test checks this). Changing the data alone is therefore detected. The trust root is the app code served over HTTPS, i.e. the reviewed commit.
  - **Limit**: someone who can change the JS on the host can change anything. An in-page check can't prevent that; it is a hosting-security matter (HTTPS, access control), to be handled at deployment.
- `data/known-issues.json` is pinned the same way. After editing it, run `npm run extract` to refresh the pins (a test fails otherwise).

## 3. Storage and import safety (final point 2)
- **Unreadable saved value** (bad JSON, array, number, `null`): the raw text is copied to `annales_corrections.secours.<date>` and read back **before any write**. The app starts empty, with a warning. If that copy fails, the app **never writes** to the key again in that session, and imports are refused.
- **Malformed entries**: set aside (not loaded), a backup copy of the raw value is made, and they are rewritten unchanged on every save. They are never lost.
- **Older/partial states** (no `answers`/`atext`/`self`/`validated`, `null` values): accepted as is.
- **Quota or write failure**: permanent warning. Answers stay on screen; the next save retries. Nothing is overwritten.
- **Import is a transaction**:
  - Steps: snapshot of the raw value → parse → validate every entry → merge on a **copy** (original rule: replace per dossier) → serialise → write → **read back and compare**.
  - Any failure restores the **exact raw value** (or removes the key if there was none). In-memory answers are swapped only after a confirmed write.
  - A failed rollback is reported as such.
  - Tested by injecting a failure at every step.
- **Backward and two-way compatibility** (final point 3): see E10 below.

## 4. How to run
```
npm test            # 104 unit tests (≈ 4 s), no browser needed
npm run test:e2e    # 32 browser tests (≈ 1 min), Chromium via the pre-installed Playwright
npm run serve       # http://localhost:8080/app.html — on the iPad: http://<computer IP>:8080/app.html
```

## 5. Test results (actual runs)

### Unit tests: 104/104 pass
| File | Tests | Covers |
|---|---|---|
| `tests/source-untouched.test.js` | 4/4 | `annales.html`, data and **engine** hashes unchanged; manifest; `extract --check` (incl. pins) |
| `tests/data-extraction.test.js` | 6/6 | M1 (unchanged) |
| `tests/data-integrity.test.js` | 20/20 | M1 (unchanged) |
| `tests/assets.test.js` | 6/6 | M1 (unchanged) |
| `tests/engine-verbatim.test.js` | 3/3 | M1 (unchanged) |
| `tests/scoring-equivalence.test.js` | 13/13 | M1 (unchanged, 448,709 scoring comparisons) |
| `tests/unit/data-loading.test.js` | 15/15 | **U1 + U9**: dev/production modes, verified / unverifiable / mismatch, http refused in production, file://, same-size byte change (never parsed), truncation, 404, network failure, unpinned file, schema, detected anomalies == known issues, undocumented anomaly flagged |
| `tests/unit/known-issues.test.js` | 5/5 | **U2**: targets exist, categories, counts match the doc, match the hand-written M1 lists, only harmless entries hidden |
| `tests/unit/storage.test.js` | 19/19 | **U8**: empty/absent key, original format re-saved identically, partial old states, unreadable values (5 kinds), failed backup = writes blocked, quarantine, quota, storage unavailable, valid import (original merge rule and key order), **failure injected at parse / validate / merge / serialise / write / read-back**, rollback with no previous key, failed rollback reported, export format |
| `tests/unit/actions.test.js` | 9/9 | **U3**: exact object shapes for every action, `->` replacement, **QRP cap** (counts every tick, refusal creates nothing, untick then replace, QRPL, no cap on annales/QRU/QRM), imported over-cap state shown and scored as is |
| `tests/unit/parity.test.js` | 4/4 | **U4**: filters on 1,240 combinations + 48 searches. **U5**: sidebar, 48 states. **U6**: **all 1,708 dossier cards × 6 states** vs the original `card()` |

### Browser tests: 32/32 pass (Chromium)
| File | Tests | Covers |
|---|---|---|
| `tests/e2e/differential.e2e.js` | 9/9 | **E2**: rendering vs `annales.html` on **143 groups × 3 states (429 comparisons)** + 10 items in "by item" mode. **E3**: 5 identical interaction sessions (CCB DP with Valider, CCB DP with QROC + self-assessment, annales QI block + key entry + note, ↺ + filters + search + sort + corpus, file import), with **byte-identical localStorage** after every step. **E10**: two-way compatibility |
| `tests/e2e/app.e2e.js` | 21/21 | **E1** start-up. **E4** progression. **E5** pictures (291 decoded; 184 groups, 291 seen in cards; viewer; missing picture). **E6** failures (network + retry, mismatch, unverifiable banner, simulated production https/http, localStorage blocked, quota, unreadable save, 3 bad imports). **E7** iPad portrait/landscape/phone + drawer + touch. **E8** intended differences + export identical to the original. **E9** keyboard + accessible names |
| `tests/e2e/perf.e2e.js` | 2/2 | Timings (below) + **targeted rendering**: one tap = 1 card replaced, other cards untouched, 0 structural change in the sidebar |

### Independent comparisons (final point 5)
- **Reference** = `annales.html`'s own code:
  - in the unit tests, its `<script>` runs as is in a sandbox that records what it writes;
  - in the browser tests, it is the real `annales.html` page, in its own browser context.
- **Test-only readers**: `parseHtml` in `tests/helpers.js`, and `extractCards` / `extractNav` in `tests/e2e/_setup.js`. They read both sides the same way and **import no app code**.
- **Expected values** are never computed with `js/models.js`, `js/actions.js` or the views. App code is only used to *choose* which groups to test and to *drive* `app.html`.
- **Hand-written expectations**: U3 and the M1 hand-computed scores.

### Tamper check (do the tests catch regressions?)
Each deliberate change was made in a scratch copy, never in the repo:

| Deliberate change | Unit tests failing | Browser tests failing |
|---|---|---|
| QRP cap removed | 3 | 1 |
| Import rollback removed | 3 | 0 |
| Integrity comparison disabled | 1 | 1 |
| Full re-render after every tap | 0 | 1 (targeted rendering) |
| Different object shape for self-assessment | 1 | 0 |
| M2 model mutations (reset button, score rounding, "à cocher", search case, subject sort, Valider condition), unit parity file only | 1 each | — |

## 6. Performance (final point 4)
Median timings, headless Chromium on the build machine. "4×" = CPU slowed 4× (a rough stand-in for an older iPad, not a measurement on one).

| CPU | Action | annales.html | app.html |
|---|---|---|---|
| 1× | Start-up (until first dossier shown) | 238 ms | 178 ms |
| 1× | Tap (DP, 13 questions) | 7 ms | 8 ms |
| 1× | Tap (LCA, 16 questions) | 9 ms | 11 ms |
| 1× | Tap (block of 64 QIs) | 34 ms | **4 ms** |
| 1× | Change of subject | 27 ms | 28 ms |
| 1× | Search keystroke* | 24 ms | 26 ms |
| 4× | Start-up | 785 ms | 913 ms |
| 4× | Tap (DP, 13 questions) | 42 ms | 38 ms |
| 4× | Tap (LCA, 16 questions) | 41 ms | 50 ms |
| 4× | Tap (block of 64 QIs) | 123 ms | **24 ms** |
| 4× | Change of subject | 110 ms | 139 ms |
| 4× | Search keystroke* | 111 ms | 144 ms |

\* Without `app.html`'s 150 ms typing delay, which further reduces the work while typing.

Limits observed:
- **Start-up at 4×** is ~130 ms slower: SHA-256 of 2.8 MB + schema check + anomaly detection.
- **Filter changes** are ~30 ms slower at 4×: the sidebar is rebuilt with DOM calls (~1,000 buttons).
- Both stay under 150 ms. A tap never rebuilds more than one card.

## 7. Intended differences from annales.html (complete list)
1. QRP/QRPL tick cap (CCB). It counts all ticked options; untick to replace. The hint reads "2 réponses attendues". Over-cap imported states are kept and scored as is.
2. TCS/QTCS hint: "Barème approximatif : TCS noté avec la règle des QRM".
3. Discreet, collapsible known-issue warnings (60 shown out of 282 entries), in 7 categories. Original text untouched.
4. Pictures open in an in-app viewer (no new tab). A missing picture shows its path.
5. Current dossier kept in the address (`#c=…&s=…&g=…`). Progress within a dossier is **not** kept, as in the original.
6. iPad sizing:
   - 16 px fields
   - 44 px targets
   - drawer in portrait
   - hover effects only with a mouse
   - focus outlines
   - accessible names
7. Loading, integrity and storage screens and banners. Import results are shown as messages instead of `alert()`.
8. Text inserted with `textContent`. The only visible effect, measured in E2: **NUL characters (D2) are kept** in 4 dossiers, where the original's HTML parser silently dropped them.
9. `app.html` must be served over http(s). `annales.html` remains the double-click version.

## 8. Known limitations
- **Real Safari/WebKit is not tested** (not installed here). Browser tests ran in Chromium with iPad sizes and touch emulation. See the manual checklist.
- E2 compares the rendered page on a sample (143 groups). Every one of the 1,708 dossiers is compared at model level in U6 against the original `card()`.
- The 4× CPU timings are an approximation, not an iPad measurement.
- On the iPad over the LAN (http), integrity is "unverifiable" (banner shown). Verified integrity needs https, or localhost on the computer.
- `app.html` and `annales.html` share the same saved answers on the same address. Two open tabs: the last write wins (same as two tabs of the original).
- Saved entries with an unexpected shape are kept but not displayed.
- Pictures (70 MB) load on demand; nothing works offline yet (M3/M10).
- `README.md` is unchanged. It doesn't mention `app.html` yet, and still says "31 spécialités" (D11).

## 9. Unresolved discrepancies
Listed in `docs/unresolved-issues.md` (D1–D17). **None corrected.** New since M1:
- **D16**: the 8 LCA dossiers don't include their article.
- **D17**: 3 DP/KFP have an empty stem; the case presentation is in Q1. Informational only.

Still needing human input:
- D1: check the 9 pictures visually.
- D4, D7, D16: source material is missing.
- D12: check the 3 single-answer QRPs against the source.

## 10. Hashes (SHA-256, first 16 hex characters)
| File | Hash | |
|---|---|---|
| `annales.html` | `668db20511e22d1b…` | unchanged since the audit |
| `index.html` | `36240c8576b2b873…` | unchanged |
| `data/questions.json` | `bf7380337356772f…` | unchanged since M1 |
| `data/item-titles.json` | `814a2d0762cc6c2d…` | unchanged since M1 |
| `js/engine.js` | `b0bd4c408170c4d9…` | unchanged since M1 |
| `data/known-issues.json` | `451f2b4317b52b89…` | new, pinned |
| `js/data-pins.js` | `6f40d1092313de69…` | generated |
| `app.html` | `3a80af39cf21a4e7…` | new |
| `css/app.css` | `7afb43395ec18221…` | new |

## 11. Manual check on a real iPad (Safari): to do on your side
1. On the computer: `npm run serve`. On the iPad (same Wi-Fi): open `http://<IP>:8080/app.html`.
   - Expected: questions appear, plus the "intégrité NON vérifiée" banner (normal over http on a LAN).
2. Tap options in a QI and in a DP.
   - Expected: no zoom, no delay.
   - "Afficher la suite", "Valider", "Voir la correction" work.
3. Tap a text box (QROC, notes).
   - Expected: **no automatic zoom**; the keyboard doesn't hide the text being typed.
4. Portrait: the "☰ Dossiers" button opens and closes the drawer, and choosing a dossier closes it. Landscape: the sidebar is visible.
5. Tap a picture.
   - Expected: full-screen viewer, pinch zoom, "Taille réelle", "Fermer". You stay in the app.
6. "↓ Export": the file is offered (Files / share sheet). Then "↑ Import" of that file: "Corrections importées".
7. Open `annales.html` on the same address: your answers appear there too.
8. Rotate the iPad several times: no horizontal scrolling, and the dossier stays the same.
9. Optional: Settings › Safari › Advanced › Web Inspector, to check the console for errors.

Please report any difference. Those behaviours can only be confirmed on a real device.
