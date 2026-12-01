// Modèles d'affichage : objets simples décrivant ce qu'il faut afficher, sans DOM.
// Portage de render() (l.338-374), navNb (l.184-185), applyNavEl (l.383-387) et card() (l.232-294).
// Toute note/statut vient du moteur (js/engine.js) : aucun calcul de score ici.

import { tickCap } from "./actions.js";

const sumQ = (items, ids) => items.filter((d) => ids.has(d._i)).reduce((s, d) => s + d.questions.length, 0);

/** Pastille de droite : note si le groupe est validé, sinon nombre de questions (navNb). */
export function navBadge(e, items, nq) {
  const gn = e.groupNote(items);
  return gn && e.groupComplete(items)
    ? { text: (+gn.score.toFixed(2)) + "/" + gn.total, score: true }
    : { text: String(nq), score: false };
}

/**
 * Barre latérale. `sel` = { group, openItem } ; renvoie aussi la sélection corrigée comme le fait render().
 * Met à jour curResIds du moteur (comme l'original).
 */
export function buildNav(e, f, sel, res) {
  const ids = new Set(res.map((d) => d._i));
  e.setResIds(ids);
  const groups = {}, itemHeads = {}, entries = [];
  let { group, openItem } = sel;
  if (f.sort === "item") {
    const itemgs = e.itemGroups(res);
    if (!itemgs.find((g) => g.gkey === openItem)) { openItem = itemgs.length ? itemgs[0].gkey : null; group = null; }
    for (const ig of itemgs) {
      itemHeads[ig.gkey] = ig;
      const open = ig.gkey === openItem;
      entries.push({ kind: "itemhead", key: ig.gkey, label: ig.label, type: "IT", open,
        status: e.corrClass(ig.items), badge: navBadge(e, ig.items, sumQ(ig.items, ids)) });
      if (open) {
        const subs = e.subGroups(ig);
        subs.forEach((sg) => (groups[sg.gkey] = sg));
        if (!groups[group]) group = subs.length ? subs[0].gkey : null;
        for (const sg of subs) {
          entries.push({ kind: "sub", key: sg.gkey, label: sg.label + " · " + sg.sub, type: sg.type,
            on: sg.gkey === group, status: e.corrClass(sg.items), badge: navBadge(e, sg.items, sg.nq) });
        }
      }
    }
  } else {
    const gs = e.annaleGroups(res);
    gs.forEach((g) => (groups[g.gkey] = g));
    if (!groups[group]) group = gs.length ? gs[0].gkey : null;
    let curEp = "";
    for (const g of gs) {
      const ep = g.serie + " · " + g.ep;
      if (ep !== curEp) { curEp = ep; entries.push({ kind: "head", label: ep }); }
      entries.push({ kind: "group", key: g.gkey, label: g.label, type: g.type, on: g.gkey === group,
        status: e.corrClass(g.items), badge: navBadge(e, g.items, sumQ(g.items, ids)) });
    }
  }
  const nq = res.reduce((s, d) => s + d.questions.length, 0);
  const countText = `${res.length} dossier${res.length > 1 ? "s" : ""} · ${nq} question${nq > 1 ? "s" : ""}`;
  return { entries, groups, itemHeads, group, openItem, countText, ids };
}

/** Statut et pastille d'une entrée existante (refreshNavGreen / applyNavEl). */
export function navEntryStatus(e, items, ids) {
  return { status: e.corrClass(items), badge: navBadge(e, items, sumQ(items, ids)) };
}

/** Problèmes connus affichables pour une cible (dossier ou question). */
function issuesFor(known, target) {
  return (known && known.get(target) || []).filter((x) => x.show);
}

/** Dossier : portage de card(). */
export function cardModel(e, d, known = null) {
  const id = e.did(d), c = e.CORR[id] || { correct: {}, notes: {} }, rv = e.revealed.has(id), corr = e.isCorrected(d);
  const isCCB = d.corpus === "ccb", val = !!c.validated;
  const showTags = rv || val;
  const hasAns = (c.answers && Object.values(c.answers).some((a) => a && a.length)) ||
    (c.atext && Object.values(c.atext).some((t) => t && t.trim()));
  const multi = d.questions.length > 1;
  const prog = e.prog.get(id) || 1;
  const shown = rv ? d.questions.length : (multi ? Math.min(prog, d.questions.length) : d.questions.length);
  const m = {
    id, type: d.type, num: d.num, serie: d.serie, ep: d.ep, corpus: d.corpus, isCCB, rv, val, corr,
    tags: showTags ? { mats: d.mats, items: d.items || [] } : null,
    tagsHidden: !showTags && !!(d.mats.length || (d.items || []).length),
    canReset: !rv && (hasAns || (multi && prog > 1)),
    toggleLabel: rv ? "Masquer la correction" : (corr ? "Voir la correction" : "＋ Corriger"),
    enonce: d.enonce, dimages: d.dimages,
    issues: issuesFor(known, id),
    questions: [], footer: null,
  };
  for (const q of d.questions.slice(0, shown)) {
    const keys = e.effKey(c, q);
    const ans = (c.answers && c.answers[q.num]) || [];
    const hasProps = q.props.length > 0;
    const qm = {
      num: q.num, format: q.format, enonce: q.enonce, images: q.images,
      mode: hasProps ? (rv ? (isCCB ? "locked" : "editable") : ((isCCB && val) ? "locked-ans" : "quiz")) : null,
      props: q.props.map((p) => {
        const isC = keys.includes(p[0]), isP = ans.includes(p[0]);
        let state = "";
        if (rv) { if (isC) state = isP ? "correct" : "missed"; else if (isP) state = "wrong"; }
        else if (isP) state = "picked";
        return { l: p[0], text: p[1], state, cmt: rv && p[2] ? p[2] : null };
      }),
      atext: null, myAns: null, official: null, note: null,
      cap: hasProps ? tickCap(d, q) : null, ticked: ans.length,
      approx: hasProps && (q.format === "TCS" || q.format === "QTCS"),
      issues: issuesFor(known, id + "#" + q.num),
    };
    const myA = (c.atext && c.atext[q.num]) || "";
    if (!hasProps && !rv) qm.atext = myA;
    if (!hasProps && rv && myA) qm.myAns = myA;
    if (rv && isCCB) {
      qm.official = { soltext: q.soltext || null, snote: q.snote || null, self: null, selfShown: !hasProps };
      if (!hasProps) qm.official.self = c.self ? c.self[q.num] : undefined;
    }
    if (rv) qm.note = (c.notes && c.notes[q.num]) || "";
    m.questions.push(qm);
  }
  if (!rv) {
    if (multi && shown < d.questions.length) m.footer = { act: "next", label: `Afficher la suite (Q${d.questions[shown].num}) ▾` };
    else if (isCCB && !val && e.dossierAnswered(d)) m.footer = { act: "validate", label: "Valider mes réponses ✓" };
    else if (multi || (isCCB && val)) m.footer = { act: "toggle", label: "Voir la correction ✓" };
  }
  return m;
}
