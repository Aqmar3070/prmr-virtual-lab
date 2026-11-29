// Espace Molécules : molécules (médicaments) et plantes (substances naturelles)
// tirées du registre des maladies, et combinaisons de 2 à 4 éléments.
// Aucun résultat chiffré n'est calculé pour une association : on montre ce qui
// est documenté (interactions de research-data/molecules.json, maladies et
// mécanismes de chaque élément), et on le dit quand rien ne l'est.
import {peindre} from "./atlas-rendu.mjs?v=4adf68de8a";
import { selectSpecimen, fermerSpecimen } from "./atlas-specimens.mjs?v=4387d3ae9a";
import { regrouper, combiner } from "./molecules.mjs";

const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const [registre, base, profils, conformeres, cafeine, autres, criblage] = await Promise.all([
  fetch("./research-data/maladies.json").then(r => r.json()),
  fetch("./research-data/molecules.json").then(r => r.json()),
  fetch("./research-data/botanique-atlas.json").then(r => r.json()),
  fetch("./research-data/r04_molecular_3d.json").then(r => r.json()),
  fetch("./research-data/cafeine-3d.json").then(r => r.json()),
  fetch("./research-data/atlas-conformeres.json").then(r => r.json()),
  fetch("./research-data/prmr-r02-screen.json").then(r => r.json())
]);
const elements = regrouper(registre);
const FORCE = { forte: "Forte", moyenne: "Moyenne", faible: "Faible", cas: "Cas", preclinique: "Préclinique", theorique: "Théorique" };
const onglet = new URLSearchParams(location.search).get("vue");
let catalogue=onglet==="plantes"?"plantes":"molecules";
let vue=onglet==="combinaisons"?"combinaisons":onglet==="fiche"||onglet==="plantes"?"fiche":"catalogue";
let page=0;
const pageSize=6;
let choix = [], fiche = null;
const sansAccent = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const botaniques = new Map(profils.flatMap(p=>p.noms.map(n=>[n,p])));
const locaux = {};
const familles={ARB:"Sartan",SGLT2:"Gliflozine",ANTIFIB:"Pyridone",PDE:"Méthylxanthines",DPP4:"Gliptine",MRA:"Antagoniste des minéralocorticoïdes",VDR:"Analogue de la vitamine D",XOR:"Analogue de purine"};
const structures=[...Object.values(conformeres),...Object.values(autres)];
for (const model of structures) {
  const descripteurs=criblage.molecules.find(m=>m.cid===model.cid);
  locaux[sansAccent(model.name)]={descripteurs,mass:descripteurs?.mass_g_mol,family:familles[descripteurs?.class_code],model,cid:model.cid,formula:model.formula,provenance:"Conformère RDKit du laboratoire"};
}
locaux.cafeine={model:cafeine,cid:2519,formula:cafeine.formula,mass:194.19,family:"Méthylxanthines",provenance:"Coordonnées NCI Chemical Structure Services"};
function inscrire(nom,classe) {
  if(!elements[classe].some(x=>sansAccent(x.nom)===sansAccent(nom))) elements[classe].push({nom,classe,maladies:[]});
}
inscrire("Caféine","molecules");inscrire("Caféier d’Arabie","plantes");
for(const m of structures)inscrire(m.name,"molecules");
for(const groupe of Object.values(elements))groupe.sort((a,b)=>a.nom.localeCompare(b.nom,"fr"));
const tous=[...elements.molecules,...elements.plantes];
try {
  const saved=JSON.parse(localStorage.getItem("prmr-atelier-v1")||"[]");
  if(Array.isArray(saved)) choix=tous.filter(x=>saved.includes(x.classe+"/"+x.nom)).slice(0,4);
} catch {}
function ajouter(x) {
  if(!x || choix.includes(x) || choix.length>=4)return;
  choix.push(x); rendreListe(); rendreCombinaison();
}
function changeView(next){vue=next;rendre()}
for(const b of document.querySelectorAll("button[data-vue]"))b.onclick=()=>changeView(b.dataset.vue);
$("collection").value=catalogue;
$("collection").onchange=e=>{
 catalogue=e.target.value;page=0;fiche=null;$("mo-recherche").value="";$("nature").value="";
 changeView("catalogue");
};
$("retour-catalogue").onclick=()=>changeView("catalogue");
$("mo-ajouter").onclick=()=>ajouter(fiche);
for(const id of ["mo-recherche","has-study","has-model","nature"])$(id).oninput=()=>{page=0;rendreListe()};
$("previous").onclick=()=>{page--;rendreListe()};
$("next").onclick=()=>{page++;rendreListe()};
const prioritaires=["cafeine","dapagliflozine","irbesartan","pirfenidone","pentoxifylline","allopurinol","cafeier d’arabie"];
function rank(x){const i=prioritaires.indexOf(sansAccent(x.nom));return i<0?100:i}
function meta(x){
 const m=locaux[sansAccent(x.nom)],bot=botaniques.get(x.nom);
 let type="Entrée du registre";
 if(bot)type="Plante ou préparation botanique";
 else if(x.classe==="plantes")type="Substance naturelle";
 else if(m)type="Molécule définie";
 else if(/mab\b|abatacept|insuline|albumine humaine|vaccin/i.test(x.nom))type="Biomédicament";
 else if(/extrait|préparation|alginate|huile|mélange/i.test(x.nom))type="Préparation";
 return {m,bot,type,famille:m?.family||bot?.famille||type};
}
function vignette(x){
 const {m,bot}=meta(x);
 if(m?.model){const c=el("canvas","vignette");c.width=520;c.height=214;c.setAttribute("aria-hidden","true");peindre(c,m.model);return c}
 const div=el("div","vignette textuelle");div.textContent=bot?.taxon||meta(x).type;
 return div;
}
function ouvrir(x){fiche=x;catalogue=x.classe;changeView("fiche")}
function lien(cle, sources) {
  const s = sources?.[cle]; if (!s) return null;
  const a = el("a", null, s.source); a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a;
}

function rendreListe() {
  const zone = $("mo-liste"); zone.replaceChildren();
  const q = sansAccent($("mo-recherche").value.trim());
  const groupe=elements[catalogue];
  const type=$("nature").value;
  $("nature").replaceChildren(new Option("Tous les types",""));
  for(const t of [...new Set(groupe.map(x=>meta(x).type))].sort())$("nature").add(new Option(t,t));
  $("nature").value=type;
  const liste=groupe.filter(x=>{
    const {m,bot,type:nature,famille}=meta(x);
    const texte=[x.nom,famille,m?.cid,bot?.taxon,...x.maladies.map(u=>u.maladie)].filter(Boolean).join(" ");
    return sansAccent(texte).includes(q) && (!type||type===nature) &&
      (!$("has-study").checked || x.maladies.length) && (!$("has-model").checked || m?.model || bot?.modeles?.length);
  }).sort((a,b)=>rank(a)-rank(b)||a.nom.localeCompare(b.nom,"fr"));
  $("mo-compte").textContent=liste.length+" / "+groupe.length+" entrées";
  const grid=$("catalog-grid");grid.replaceChildren();
  const pages=Math.max(1,Math.ceil(liste.length/pageSize));page=Math.min(Math.max(page,0),pages-1);
  $("page-num").textContent=(page+1)+" / "+pages;
  $("previous").disabled=page===0;$("next").disabled=page===pages-1;
  if(!liste.length){(vue==="fiche"?zone:grid).append(el("p","es-vide","Aucun résultat pour ces filtres."));return}
  if(vue==="catalogue"){
   for(const x of liste.slice(page*pageSize,(page+1)*pageSize)){
    const card=el("button","specimen-card");card.onclick=()=>ouvrir(x);
    card.append(vignette(x),el("strong",null,x.nom),el("small",null,meta(x).famille));grid.append(card);
   }
  }else if(vue==="fiche"){
   for(const x of liste){
    const b=el("button",null,x.nom);b.setAttribute("aria-pressed",String(fiche===x));b.onclick=()=>ouvrir(x);zone.append(b);
   }
  }
}
function dossier(which){
 for(const b of document.querySelectorAll("[data-panel]"))b.setAttribute("aria-pressed",String(b.dataset.panel===which));
 $("identity").hidden=which!=="identity";$("mo-fiche").hidden=which!=="studies";$("sources").hidden=which!=="sources";
}
for(const b of document.querySelectorAll("[data-panel]"))b.onclick=()=>dossier(b.dataset.panel);

function rendreFiche() {
  const zone = $("mo-fiche"); zone.replaceChildren();
  if (!fiche) { zone.append(el("p", "es-etiq", "Choisissez un élément pour voir les maladies où il a été étudié.")); return; }
  const {m,bot,type}=meta(fiche);
  const identity=$("identity"),sources=$("sources");identity.replaceChildren();sources.replaceChildren();
  identity.append(el("strong",null,fiche.nom),el("p",null,meta(fiche).famille+" · "+type));
  if(m?.descripteurs){
   const d=m.descripteurs;
   identity.append(el("p",null,"Descripteurs calculés par RDKit · logP "+d.clogp+" · Surface polaire "+d.tpsa_A2+" Å² · Donneurs "+d.hbd+" · Accepteurs "+d.hba+" · Liaisons rotatives "+d.rotatable));
  }
  const refs=new Map();
  if(m?.cid)refs.set("https://pubchem.ncbi.nlm.nih.gov/compound/"+m.cid,"PubChem · CID "+m.cid);
  if(m?.descripteurs)refs.set("./screening.html","Criblage moléculaire du laboratoire");
  if(bot)refs.set("https://powo.science.kew.org/results?q="+encodeURIComponent(bot.taxon),"Kew · "+bot.taxon);
  for(const model of bot?.modeles||[])refs.set("https://sketchfab.com/models/"+model[1],model[0]+" · "+model[2]);
  for(const u of fiche.maladies){const ref=registre.sources[u.source];if(ref?.url)refs.set(ref.url,ref.source)}
  for(const [href,txt] of refs){const a=el("a",null,txt);a.href=href;a.target="_blank";a.rel="noopener noreferrer";sources.append(a)}
  if(!refs.size)sources.append(el("p",null,"Aucune référence associée dans le registre."));
  dossier("identity");
  selectSpecimen(fiche,botaniques.get(fiche.nom),locaux);
  zone.append(el("h3", null, "Études du registre"));
  if(!fiche.maladies.length)zone.append(el("p","es-etiq","Aucune étude reliée à cette fiche dans le registre."));
  for (const u of fiche.maladies) {
    const d = el("details"); d.append(el("summary", null, u.maladie + " · " + (FORCE[u.force] || u.force)));
    const dl = el("dl");
    for (const [k, v] of [["Dose étudiée", u.dose], ["Résultat", u.effet], ["Mécanisme", u.mecanisme], ["Prudence", u.prudence]]) if (v) dl.append(el("dt", null, k), el("dd", null, v));
    d.append(dl);
    const a = lien(u.source, registre.sources); if (a) { const p = el("p", "es-etiq"); p.append(a); d.append(p); }
    zone.append(d);
  }
}

const carnet=$("mo-notes");
let carnetActif="";
function preparerCarnet() {
  const key=choix.length<2 ? "" : "prmr-note-v1:"+JSON.stringify(choix.map(x=>x.classe+"/"+x.nom).sort());
  carnet.hidden=!key;
  if(carnetActif===key)return;
  carnetActif=key;carnet.reset();carnet.querySelector("output").textContent="";
  if(!key)return;
  try {
    const saved=JSON.parse(localStorage.getItem(key)||"{}");
    for(const champ of carnet.querySelectorAll("textarea"))champ.value=saved[champ.name]||"";
  }catch {}
}
carnet.onsubmit=e=>{
  e.preventDefault();if(!carnetActif)return;
  try {localStorage.setItem(carnetActif,JSON.stringify(Object.fromEntries(new FormData(carnet))));carnet.querySelector("output").textContent="Notes enregistrées."}
  catch {carnet.querySelector("output").textContent="Le stockage local est indisponible."}
};
function rendreCombinaison() {
  preparerCarnet();
  try {localStorage.setItem("prmr-atelier-v1",JSON.stringify(choix.map(x=>x.classe+"/"+x.nom)))} catch {}
  $("mo-total").textContent=choix.length;
  $("mo-ajouter").disabled=!fiche||choix.includes(fiche)||choix.length>=4;
  $("mo-ajouter").textContent=choix.includes(fiche)?"Dans la combinaison":choix.length>=4?"Combinaison complète":"Ajouter à une combinaison";
  const c = $("mo-choix"); c.replaceChildren();
  for (const x of choix) {
    const s = el("span");s.append(vignette(x),el("strong",null,x.nom)); const r = el("button", null, "×"); r.type = "button"; r.setAttribute("aria-label", "Retirer " + x.nom);
    r.onclick = () => { choix = choix.filter(y => y !== x); rendreListe(); rendreCombinaison(); };
    s.append(r); c.append(s);
  }
  const compare=$("compare");compare.replaceChildren();
  if(choix.length){
   const t=el("table");const header=el("tr");header.append(el("th",null,"Critère"),...choix.map(x=>el("th",null,x.nom)));t.append(header);
   for(const [label,val] of [["Nature",x=>meta(x).type],["Identité",x=>meta(x).m?.cid?"PubChem "+meta(x).m.cid:meta(x).bot?.taxon||x.nom],["Partie étudiée",x=>meta(x).bot?.partie||(x.classe==="molecules"?"Sans objet":"Non précisée")]]){
    const row=el("tr");row.append(el("th",null,label),...choix.map(x=>el("td",null,val(x))));t.append(row);
   }compare.append(t);
  }
  const zone = $("mo-resultat"); zone.replaceChildren();
  if (choix.length < 2) { zone.append(el("p", "es-vide", "Ajoutez au moins deux éléments pour composer une association.")); return; }
  const r = combiner(choix, base.interactions);
  zone.append(el("h3", null, "Interactions documentées"));
  if (!r.interactions.length) zone.append(el("p", "es-vide", "Aucune interaction documentée dans la base PRMR pour ces éléments. Ce n’est pas une preuve d’absence : la base des interactions vient d’être créée."));
  for (const i of r.interactions) { const p = el("p", null, i.a + " + " + i.b + " : " + i.effet + " (" + i.nature + ")"); const a = lien(i.source, base.sources); if (a) p.append(" · ", a); zone.append(p); }
  zone.append(el("h3", null, "Maladies où ces éléments ont été étudiés"));
  const t = el("table"); const h = el("tr"); h.append(el("th", null, "Maladie"), ...choix.map(x => el("th", null, x.nom))); t.append(h);
  for (const ligne of r.maladies) {
    const tr = el("tr"); tr.append(el("td", null, ligne.maladie + (ligne.communs > 1 ? " · commun" : "")));
    for (const x of choix) { const u = ligne.par.get(x); tr.append(el("td", null, u ? (FORCE[u.force] || u.force) + (u.mecanisme ? " — " + u.mecanisme : "") : "—")); }
    t.append(tr);
  }
  if(r.maladies.length)zone.append(t);else zone.append(el("p","es-etiq","Aucune maladie reliée à cette sélection dans le registre."));
  zone.append(el("p", "es-etiq", "Sauf mention dans une fiche, cette association n’a pas été étudiée ensemble dans le registre : son résultat est inconnu. Des mécanismes différents peuvent se compléter, des mécanismes identiques peuvent s’additionner ou se gêner — à vérifier."));
}

function rendre() {
  document.body.dataset.vue = vue;
  for (const b of document.querySelectorAll("button[data-vue]")) b.setAttribute("aria-pressed", String(b.dataset.vue === vue));
  $("atlas-title").textContent=vue==="catalogue"?(catalogue==="plantes"?"Catalogue botanique":"Catalogue moléculaire"):vue==="fiche"?"Fiche de recherche":"Atelier de combinaisons";
  if(vue==="catalogue")$("catalog-search").append($("mo-recherche"));
  else $("rail").insertBefore($("mo-recherche"),$("mo-compte"));
  $("rail").hidden=vue==="combinaisons";$("catalog-panel").hidden=vue!=="catalogue";$("filtres").hidden=vue!=="catalogue";$("mo-liste").hidden=vue!=="fiche";$("collection").value=catalogue;
  $("mo-planche").hidden=vue!=="fiche";$("mo-atelier").hidden=vue!=="combinaisons";
  $("mo-titre-liste").textContent = catalogue === "plantes" ? "Plantes et substances naturelles" : "Molécules";
  const u = new URL(location.href); u.searchParams.set("vue", vue==="fiche"&&catalogue==="plantes"?"plantes":vue); history.replaceState(null, "", u);
  if(!fiche || fiche.classe!==catalogue)fiche=elements[catalogue].find(x=>x.nom===(catalogue==="plantes"?"Caféier d’Arabie":"Caféine"));
  rendreListe(); if(vue==="fiche")rendreFiche();else fermerSpecimen(); rendreCombinaison();
}
rendre();
