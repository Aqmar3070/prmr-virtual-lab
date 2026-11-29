// Espace Molécules : molécules (médicaments) et plantes (substances naturelles)
// tirées du registre des maladies, et combinaisons de 2 à 4 éléments.
// Aucun résultat chiffré n'est calculé pour une association : on montre ce qui
// est documenté (interactions de research-data/molecules.json, maladies et
// mécanismes de chaque élément), et on le dit quand rien ne l'est.
import { selectSpecimen } from "./atlas-specimens.mjs?v=fe83f9f99a";
import { regrouper, combiner } from "./molecules.mjs";

const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
const [registre, base, profils, conformeres, cafeine] = await Promise.all([
  fetch("./research-data/maladies.json").then(r => r.json()),
  fetch("./research-data/molecules.json").then(r => r.json()),
  fetch("./research-data/botanique-atlas.json").then(r => r.json()),
  fetch("./research-data/r04_molecular_3d.json").then(r => r.json()),
  fetch("./research-data/cafeine-3d.json").then(r => r.json())
]);
const elements = regrouper(registre);
const FORCE = { forte: "Forte", moyenne: "Moyenne", faible: "Faible", cas: "Cas", preclinique: "Préclinique", theorique: "Théorique" };
const onglet = new URLSearchParams(location.search).get("vue");
let vue = ["plantes","combinaisons"].includes(onglet) ? onglet : "molecules";
let catalogue = vue === "plantes" ? "plantes" : "molecules";
let choix = [], fiche = null;
const sansAccent = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const botaniques = new Map(profils.flatMap(p=>p.noms.map(n=>[n,p])));
const locaux = {};
for (const model of Object.values(conformeres)) {
  locaux[sansAccent(model.name)]={model,cid:model.cid,formula:model.formula,provenance:"Conformère RDKit du laboratoire"};
}
locaux.cafeine={model:cafeine,cid:2519,formula:cafeine.formula,mass:194.19,family:"Méthylxanthines",provenance:"Coordonnées NCI Chemical Structure Services"};
function inscrire(nom,classe) {
  if(!elements[classe].some(x=>x.nom===nom)) elements[classe].push({nom,classe,maladies:[]});
}
inscrire("Caféine","molecules");inscrire("Caféier d’Arabie","plantes");
for(const m of Object.values(conformeres))inscrire(m.name,"molecules");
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
for (const b of document.querySelectorAll("button[data-vue]")) b.onclick = () => {
  vue=b.dataset.vue;
  if(vue!=="combinaisons"){catalogue=vue;$("mo-recherche").value="";}
  rendre();
};
$("mo-ajouter").onclick=()=>ajouter(fiche);
$("mo-recherche").oninput = () => rendreListe();

function lien(cle, sources) {
  const s = sources?.[cle]; if (!s) return null;
  const a = el("a", null, s.source); a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a;
}

function rendreListe() {
  const zone = $("mo-liste"); zone.replaceChildren();
  const q = sansAccent($("mo-recherche").value.trim());
  const liste = elements[catalogue].filter(x => !q || sansAccent(x.nom).includes(q));
  $("mo-compte").textContent = liste.length + " " + (catalogue === "plantes" ? "plantes et substances naturelles" : "entrées moléculaires");
  for (const x of liste) {
    const ligne = el("div"); ligne.style.display = "flex"; ligne.style.gap = "4px";
    const b = el("button"); b.type = "button"; b.style.flex = "1"; b.setAttribute("aria-pressed", String(fiche === x));
    b.append(el("span", null, x.nom), el("small", null, x.maladies.length + " maladie" + (x.maladies.length > 1 ? "s" : "")));
    b.onclick = () => { fiche=x;vue=catalogue;rendre(); };
    const plus = el("button", null, "+"); plus.type = "button"; plus.title = "Ajouter à la combinaison"; plus.setAttribute("aria-label", "Ajouter " + x.nom + " à la combinaison");
    plus.disabled = choix.includes(x) || choix.length >= 4;
    plus.onclick = () => ajouter(x);
    ligne.append(b, plus); zone.append(ligne);
  }
}

function rendreFiche() {
  const zone = $("mo-fiche"); zone.replaceChildren();
  if (!fiche) { zone.append(el("p", "es-etiq", "Choisissez un élément pour voir les maladies où il a été étudié.")); return; }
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
    const s = el("span", null, x.nom); const r = el("button", null, "×"); r.type = "button"; r.setAttribute("aria-label", "Retirer " + x.nom);
    r.onclick = () => { choix = choix.filter(y => y !== x); rendreListe(); rendreCombinaison(); };
    s.append(r); c.append(s);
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
  $("mo-planche").hidden=vue==="combinaisons";$("mo-atelier").hidden=vue!=="combinaisons";
  $("mo-titre-liste").textContent = catalogue === "plantes" ? "Plantes et substances naturelles" : "Molécules";
  const u = new URL(location.href); u.searchParams.set("vue", vue); history.replaceState(null, "", u);
  if(!fiche || fiche.classe!==catalogue)fiche=elements[catalogue].find(x=>x.nom===(catalogue==="plantes"?"Caféier d’Arabie":"Caféine"));
  rendreListe(); if(vue!=="combinaisons")rendreFiche(); rendreCombinaison();
}
rendre();
