# Unresolved issues (living list)

Source problems and open questions. **Nothing listed here has been corrected in the data.**
The machine-readable list used by the app is `data/known-issues.json` (one entry per affected dossier/question, with a category and a `show` flag). Tests check that it matches the real data exactly.

`show = true`: a discreet, collapsible "⚠ problème connu dans la source" note appears on the question in `app.html`.
`show = false`: recorded only (cosmetic or no effect on answering).

| ID | Category | Issue | Affected | In app | Status |
|---|---|---|---|---|---|
| D1 | image | Picture file name points to another question number (e.g. QI 22 uses `QI23_q1_1.png`). Spot check of 2 consistent with the text | 9, CCB Paris Avr. 2026 | shown | **Needs a human to look at the 9 pictures** |
| D2 | caracteres | NUL characters (35) inside texts | 4 questions (ECN 2024 P1 QI 41; EDN 2025 P3 QI 20; CCB Nat. 2026 P1 QI 36, P3 QI 56) | shown | Open |
| D3 | caracteres | Zero-width space (1 option), byte-order mark (1 stem) | EDN 2023 P1 QI 20; CCB Avr. 2025 P2 DP 12 Q5 | hidden | Open |
| D4 | contenu | All 5 options have empty text (key = C) | CCB Nat. 2026 P1 QI 30 | shown | Needs the source paper |
| D5 | ordre | Options stored out of letter order | 4 CCB Nat. 2026 questions | shown | Open (key letters are consistent) |
| D6 | format | "TCS" entries with no options = the *Nota bene* instruction | EDN 2025 P2 DP 39 Q1, R1 DP 37 Q1 | shown | Open |
| D7 | image | Zone question (QZONE) with no picture at all | 13 CCB questions | shown | Needs the pictures |
| D8 | export | Export leftovers in comments ("Poids (en Kg) …", "docimologie_…", leading date) | 16 comments | shown | Open |
| D8 | export | Accepted-answer list ends with ";" | 17 QROC | hidden | Cosmetic |
| D9 | caracteres | Stem ends with a line break / invisible character | 3 questions | hidden | Cosmetic |
| D10 | metadonnees | No EDN item (166) / no subject (7) | 166 dossiers | hidden | Invisible to item/subject filters |
| D11 | — | README says "31 spécialités"; data has 30 | `README.md` | — | Doc only (README not edited in M2) |
| D12 | contenu | QRP whose key has a single answer (cap = 1 tick) | 3 CCB questions | shown | Check against the source |
| D13 | metadonnees | Item titles cut with "…" | 24 items | hidden | Cosmetic |
| D14 | — | 2 unused duplicate pictures (`… 3.jpeg`); `.gitignore` covers `* 2.*` only | `config/images/ECN23bMar_U1/` | — | Open |
| D15 | — | Scoring behaviours kept on purpose: QRP/QRPL "tick all = full marks" (now limited in the app by the tick cap), TCS scored with the QRM rule (labelled "barème approximatif"), internal non-zero scores without a key on the annales corpus (never displayed) | `scoreQ` | label on TCS | Decided |
| D16 | contenu | LCA dossiers don't include the article they are about; one has an empty stem | 8 LCA (CCB) | shown | Needs the articles |
| D17 | contenu | Empty dossier stem; the case presentation sits in Q1 | 3 CCB DP/KFP | hidden | Informational |

Counts per ID in `data/known-issues.json`: D1 9 · D2 4 · D3 2 · D4 1 · D5 4 · D6 2 · D7 13 · D8 33 · D9 3 · D10 173 · D12 3 · D13 24 · D16 8 · D17 3 (282 entries; D11, D14 and D15 have no data target).

## Open questions (not data)
- Real-Safari behaviour can only be confirmed on a device (no WebKit in the build environment). See the manual checklist in `docs/milestone-2-report.md`.
