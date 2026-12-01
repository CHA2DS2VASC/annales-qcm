// Moteur de l'application : copie MOT POUR MOT des fonctions de annales.html.
//
// Règles (Milestone 1) :
//  - Chaque bloc entre deux marqueurs « @verbatim » est la copie exacte des lignes indiquées
//    de annales.html (vérifié par tests/engine-verbatim.test.js). Ne jamais les modifier ici.
//  - Les blocs ne sont PAS réindentés, pour que leur texte reste identique à l'original.
//  - Exclus volontairement : stockage (CORR l.151, saveCorr l.155 -> passés en paramètre),
//    et tout ce qui produit du HTML ou touche au DOM (navNb, card, render…), repris en Milestone 2.
//
// Comme dans l'original, createEngine() ajoute les champs d'exécution _i et _gk aux objets
// dossier qu'on lui passe (en mémoire seulement ; les fichiers de données ne sont pas touchés).

export const VERBATIM_FUNCTIONS = ["did","corrDone","isCorrected","effKey","scoreQ","dossierNote",
  "groupNote","dossierAnswered","isValidated","groupComplete","corrClass","esc","docText",
  "annaleGroups","itemGroups","mkSub","subGroups"];

/**
 * @param {Array} DATA     dossiers (contenu de data/questions.json, déjà parsé)
 * @param {Object} ITITLES titres des items EDN (data/item-titles.json)
 * @param {Object} CORR    état utilisateur, même format que la clé localStorage "annales_corrections"
 */
export function createEngine(DATA, ITITLES, CORR) {
// @verbatim annales.html L146-L146
const TYPES = ["DP","KFP","QI","TCS","LCA"];
// @verbatim annales.html L148-L148
DATA.forEach((d,i)=>d._i=i);
// @verbatim annales.html L152-L154
const revealed = new Set();   // dossiers actuellement dévoilés (runtime, non persisté)
const prog = new Map();        // progression : nb de questions affichées en mode quiz (runtime)
function did(d){return d.serie+"|"+d.ep+"|"+d.type+"|"+d.num;}
// @verbatim annales.html L156-L183
function corrDone(id){const c=CORR[id]; if(!c) return false;
  return Object.values(c.correct||{}).some(a=>a&&a.length)||Object.values(c.notes||{}).some(t=>t&&t.trim());}
function isCorrected(d){return d.corpus==="ccb"?true:corrDone(did(d));}   // CCB = corrigé officiel embarqué
function effKey(c,q){return q.sol!==undefined ? q.sol : ((c.correct&&c.correct[q.num])||[]);}
// ---- notation CCB (barème par type de question) ----
function scoreQ(d,c,q){
  if(!q.props.length){ return (c.self&&c.self[q.num]!==undefined)?c.self[q.num]:null; } // QROC/QZONE = auto-éval
  const picked=(c.answers&&c.answers[q.num])||[]; if(!picked.length) return null;
  const key=effKey(c,q)||[], f=q.format;
  if(f==="QRU") return (picked.length===1&&key.includes(picked[0]))?1:0;
  if(f==="QRP"||f==="QRPL"){ const n=key.length||1; return picked.filter(l=>key.includes(l)).length/n; }
  const disc=key.filter(l=>!picked.includes(l)).length+picked.filter(l=>!key.includes(l)).length;  // QRM
  return disc===0?1:disc===1?0.5:disc===2?0.2:0;
}
function dossierNote(d){const c=CORR[did(d)]||{}; let a=0,sc=0;
  d.questions.forEach(q=>{const s=scoreQ(d,c,q); if(s!==null){a++; sc+=s;}});
  return {answered:a, total:d.questions.length, score:sc};}
function groupNote(items){const its=items.filter(d=>curResIds.has(d._i));
  if(!its.length||its[0].corpus!=="ccb") return null;
  let a=0,sc=0,tot=0; its.forEach(d=>{const n=dossierNote(d); a+=n.answered; sc+=n.score; tot+=n.total;});
  return a>0?{answered:a,score:sc,total:tot}:null;}
// un dossier est "répondu" quand TOUTES ses questions ont une réponse notable
function dossierAnswered(d){const n=dossierNote(d); return n.total>0 && n.answered>=n.total;}
// "validé" = répondu ET (bouton Valider cliqué OU correction ouverte) -> la note ne s'affiche qu'à ce moment
function isValidated(d){const c=CORR[did(d)]; return dossierAnswered(d) && (!!(c&&c.validated) || revealed.has(did(d)));}
// la note s'affiche quand le dossier (DP) ou tous les QI du bloc sont VALIDÉS
function groupComplete(items){const its=items.filter(d=>curResIds.has(d._i));
  return its.length>0 && its.every(isValidated);}
// @verbatim annales.html L186-L191
function corrClass(items){const its=items.filter(d=>curResIds.has(d._i)); if(!its.length) return "";
  if(its[0].corpus==="ccb"){   // CCB : vert = validé (note visible) ; jaune = répondu/en cours
    let val=0,any=0; its.forEach(d=>{ if(isValidated(d))val++; if(dossierNote(d).answered)any++; });
    return val===its.length?"gdone":(any?"gpart":"");}
  const done=its.filter(isCorrected).length; return done===0?"":(done===its.length?"gdone":"gpart");}
const byId={}; DATA.forEach(d=>byId[did(d)]=d);
// @verbatim annales.html L193-L211
// ---- regroupement : DP/KFP/TCS = 1 dossier ; QI consécutifs = 1 dossier commun ----
const GROUPS = {};
const eps = {};
DATA.forEach(d=>{(eps[d.serie+"|"+d.ep] ||= []).push(d);});
Object.entries(eps).forEach(([ek,list])=>{
  list.sort((a,b)=>a._i-b._i);   // ordre de LECTURE (pas le num) : garde les blocs de QI groupés même en CCB (num DP/QI séparés)
  let run=null, gi=0;
  const flush=()=>{ if(run){const gk=ek+"|g"+run.gi; const ns=run.items.map(x=>x.num);
    GROUPS[gk]={gkey:gk,label:ns.length>1?`QI ${ns[0]}–${ns[ns.length-1]}`:`QI ${ns[0]}`,type:"QI",
      serie:run.items[0].serie,ep:run.items[0].ep,order:run.items[0]._i,items:run.items};
    run.items.forEach(x=>x._gk=gk); run=null;} };
  list.forEach(d=>{
    if(d.type==="QI"){ if(!run){gi++;run={gi,items:[]};} run.items.push(d); }
    else { flush(); gi++; const gk=ek+"|g"+gi;
      GROUPS[gk]={gkey:gk,label:`${d.type} ${d.num}`,type:d.type,serie:d.serie,ep:d.ep,order:d._i,items:[d]};
      d._gk=gk; }
  });
  flush();
});
// @verbatim annales.html L219-L220
function esc(s){return (s||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));}
function docText(d){return (d.enonce+" "+d.questions.map(x=>x.enonce+" "+x.props.map(p=>p[1]).join(" ")).join(" ")).toLowerCase();}
// @verbatim annales.html L296-L335
// groupes par annale : réutilise GROUPS précalculés (QI consécutifs fusionnés)
function annaleGroups(res){
  const seen=new Set(), groups=[];
  res.forEach(d=>{if(!seen.has(d._gk)){seen.add(d._gk);groups.push(GROUPS[d._gk]);}});
  groups.sort((a,b)=>a.serie.localeCompare(b.serie)||a.ep.localeCompare(b.ep)||a.order-b.order);
  return groups;
}
// groupes par item : un dossier à 2 items apparaît sous les deux
function itemGroups(res){
  const map={};
  res.forEach(d=>(d.items||[]).forEach(n=>{(map[n] ||= []).push(d);}));
  return Object.keys(map).map(Number).sort((a,b)=>a-b).map(n=>({
    gkey:"it|"+n, label:"Item "+n+(ITITLES[n]?" — "+ITITLES[n]:""), type:"IT", order:n,
    items:map[n].slice().sort((a,b)=>a.serie.localeCompare(b.serie)||a.ep.localeCompare(b.ep)||a.num-b.num),
  }));
}
// sous-groupes d'un item (2e niveau) : par épreuve, QI consécutifs fusionnés en "QI a–b"
function mkSub(ig,d,items,label,type){
  return {gkey:ig.gkey+"|s|"+d.serie+"|"+d.ep+"|"+d.num, label, type,
          sub:d.serie+" · "+d.ep, items, nq:items.reduce((s,x)=>s+x.questions.length,0)};
}
function subGroups(ig){
  const byEp={};
  ig.items.filter(d=>curResIds.has(d._i)).forEach(d=>{(byEp[d.serie+"|"+d.ep] ||= []).push(d);});
  const out=[];
  Object.keys(byEp).sort().forEach(ek=>{
    const list=byEp[ek].sort((a,b)=>a.num-b.num);
    let i=0;
    while(i<list.length){
      const d=list[i];
      if(d.type==="QI"){
        let j=i; const run=[d];
        while(j+1<list.length && list[j+1].type==="QI" && list[j+1].num===list[j].num+1){run.push(list[j+1]);j++;}
        const ns=run.map(x=>x.num);
        out.push(mkSub(ig,d,run,ns.length>1?`QI ${ns[0]}–${ns[ns.length-1]}`:`QI ${ns[0]}`,"QI")); i=j+1;
      } else { out.push(mkSub(ig,d,[d],`${d.type} ${d.num}`,d.type)); i++; }
    }
  });
  return out;
}
// @verbatim annales.html L337-L337
let curResIds=new Set(), curGroups={}, curItemHeads={};
// @end-verbatim

return { DATA, ITITLES, CORR, TYPES, revealed, prog, byId, GROUPS,
  did, corrDone, isCorrected, effKey, scoreQ, dossierNote, groupNote, dossierAnswered,
  isValidated, groupComplete, corrClass, esc, docText, annaleGroups, itemGroups, mkSub, subGroups,
  // curResIds est réassigné par render() dans l'original : accès explicite ici.
  getResIds(){ return curResIds; },
  setResIds(s){ curResIds = s; } };
}
