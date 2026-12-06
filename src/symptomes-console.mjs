// Vue Symptômes : symptômes à gauche, corps 3D au centre, maladies correspondantes à droite.
import {correspondances,pistesSoin,departager,urgence,zonesDe,chercher} from "./symptomes.mjs?v=16808d7af4";

const $=id=>document.getElementById("sy-"+id);
const MSD="https://www.msdmanuals.com/fr/professional/";
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const sexe=()=>document.querySelector("#sex-choice [aria-pressed=true]")?.dataset.sex||"male";
const active=()=>document.body.dataset.vue==="symptomes";
const choix=new Set();
let data=null,parId=new Map(),ouverts=new Set(),fiches=new Map();
const FORCE={forte:"Preuve forte",moyenne:"Preuve moyenne",faible:"Preuve faible"};

function bouton(s){
 const b=el("button",s.nom,"sy-symptome");b.type="button";b.dataset.symptome=s.id;
 b.setAttribute("aria-pressed",String(choix.has(s.id)));
 b.onclick=()=>basculer(s.id);return b;
}
function basculer(id){if(choix.has(id))choix.delete(id);else choix.add(id);limite=30;rendre();}

function rendreGauche(){
 const q=$("recherche").value;
 const sel=$("choisis");sel.replaceChildren();
 for(const id of choix){const s=parId.get(id);const b=el("button",s.nom+" ×","sy-puce");b.type="button";b.setAttribute("aria-label","Retirer "+s.nom);b.onclick=()=>basculer(id);sel.append(b);}
 if(choix.size){const t=el("button","Tout effacer","sy-effacer");t.type="button";t.onclick=()=>{choix.clear();rendre();};sel.append(t);}
 const dest=$("groupes");dest.replaceChildren();
 if(q.trim()){
  const r=chercher(data,q);
  if(!r.length)dest.append(el("p","Aucun symptôme ne correspond.","sy-vide"));
  for(const s of r)dest.append(bouton(s));
  return;
 }
 for(const g of data.groupes){
  const items=data.symptomes.filter(s=>s.groupe===g);
  const d=el("details");d.open=ouverts.has(g);d.ontoggle=()=>{if(d.open)ouverts.add(g);else ouverts.delete(g);};
  const n=items.filter(s=>choix.has(s.id)).length;
  const sum=el("summary",g);if(n)sum.append(el("b",String(n)));d.append(sum);
  const box=el("div",null,"sy-liste");box.append(...items.map(bouton));d.append(box);dest.append(d);
 }
}

function carte({m,communs,absents}){
 const d=el("details",null,absents.length?"sy-maladie":"sy-maladie sy-complete");
 const sum=el("summary");sum.append(el("span",m.nom));
 sum.append(el("small",communs.length+" / "+choix.size));
 d.title=communs.length+" de vos "+choix.size+" symptômes sur "+m.symptomes.length+" décrits pour cette maladie";
 d.append(sum);
 const ul=el("div",null,"sy-signes");
 for(const id of m.symptomes){const s=parId.get(id);const t=el("button",s.nom,choix.has(id)?"sy-signe sy-ok":"sy-signe");t.type="button";t.title=choix.has(id)?"Symptôme coché":"Ajouter ce symptôme";t.onclick=()=>basculer(id);ul.append(t);}
 d.append(ul);
 if(absents.length)d.append(el("p","Non décrits dans cette fiche : "+absents.map(id=>parId.get(id).nom).join(", ")+".","sy-absents"));
 d.append(soins(m));
 const liens=el("p",null,"sy-liens");
 if(m.fiche){const a=el("a","Fiche PRMR : Guéris · Testés · Pistes");a.href="?vue=maladies&maladie="+encodeURIComponent(m.id);liens.append(a);}
 if(m.msd){const a=el("a","Manuel MSD");a.href=MSD+m.msd;a.target="_blank";a.rel="noopener noreferrer";liens.append(a);}
 else liens.append(el("small","Source de référence à compléter"));
 d.append(liens);return d;
}

function colonne(titre,liste,vide){
 const c=el("div",null,"sy-soin-col");c.append(el("h4",titre));
 if(!liste.length){c.append(el("p",vide,"sy-soin-vide"));return c;}
 const ul=el("ul");
 for(const s of liste){const li=el("li");li.append(el("b",s.nom));li.append(el("span",(s.resume?s.resume+" · ":"")+FORCE[s.force],"sy-soin-force"));li.title=s.effet+(s.prudence?"\nPrudence : "+s.prudence:"");ul.append(li);}
 c.append(ul);return c;
}
function soins(m){
 const box=el("div",null,"sy-soins");box.append(el("h4","Pistes de solution","sy-soins-titre"));
 const p=pistesSoin(fiches.get(m.id));
 if(!p){box.append(el("p","Traitements pas encore étudiés dans le laboratoire pour cette maladie : voir la rubrique Traitement du Manuel MSD ci-dessous.","sy-soin-vide"));return box;}
 const g=el("div",null,"sy-soin-grille");
 g.append(colonne("Traitement classique",p.classiques,"Aucun médicament testé retenu dans la fiche."));
 g.append(colonne("Naturel : plantes, vitamines, minéraux, alimentation",p.naturels,"Aucune substance naturelle testée chez l'humain dans la fiche."));
 box.append(g);
 box.append(el("p","Orientation tirée des études de la fiche, pas une prescription : avis d'un médecin ou d'un pharmacien avant toute prise, surtout avec d'autres traitements, une grossesse ou une maladie des reins ou du foie.","sy-soin-note"));
 return box;
}

let limite=30;
function rendreDroite(){
 const {exactes,proches}=choix.size?correspondances(data,choix,sexe()):{exactes:[],proches:[]};
 $("n").textContent=choix.size?String(exactes.length):"";
 $("alerte").hidden=!urgence(data,choix);
 const dest=$("resultats");dest.replaceChildren();
 if(!choix.size)dest.append(el("p","Cochez un symptôme à gauche : les maladies qui le présentent s'affichent ici. Chaque symptôme ajouté réduit la liste, jusqu'à ne garder que celles qui présentent tous vos symptômes.","sy-vide"));
 else if(exactes.length){
  dest.append(el("p",exactes.length===1?"Une seule maladie présente tous vos symptômes.":exactes.length+" maladies présentent tous vos symptômes. Ajoutez un symptôme pour réduire la liste.","sy-resume"));
  for(const r of exactes.slice(0,limite))dest.append(carte(r));
  if(exactes.length>limite){const b=el("button","Afficher les "+(exactes.length-limite)+" autres","sy-plus");b.type="button";b.onclick=()=>{limite=exactes.length;rendreDroite();};dest.append(b);}
 }else{
  dest.append(el("p","Aucune maladie du registre ne présente tous ces symptômes à la fois."+(proches.length?" Voici celles à qui il n'en manque qu'un (le symptôme manquant est indiqué) :":" Retirez un symptôme pour élargir."),"sy-resume"));
  for(const r of proches.slice(0,limite))dest.append(carte(r));
 }
 const aff=$("affiner");aff.replaceChildren();
 const dep=exactes.length>1?departager(exactes,choix):[];
 if(dep.length){aff.append(el("h3","Pour affiner, le sujet a-t-il aussi :"));const box=el("div",null,"sy-liste");box.append(...dep.map(id=>bouton(parId.get(id))));aff.append(box);}
}

function envoyerAtlas(){
 if(!data||!active())return;
 const zones=zonesDe(data,choix);
 document.dispatchEvent(new CustomEvent("xp-atlas",{detail:{sex:sexe(),signals:zones.length?[{zones,niveau:"modere"}]:[]}}));
}
function rendre(){if(!data)return;rendreGauche();rendreDroite();envoyerAtlas();}

$("recherche").addEventListener("input",rendreGauche);
document.getElementById("sex-choice").addEventListener("click",()=>setTimeout(()=>{if(active()&&data){rendreDroite();envoyerAtlas();}}));
document.addEventListener("xp-vue",e=>{if(e.detail==="symptomes")rendre();});
document.addEventListener("xp-atlas-ready",envoyerAtlas);
fetch("./research-data/symptomes.json").then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{
 data=d;parId=new Map(d.symptomes.map(s=>[s.id,s]));$("note").textContent=d.avertissement;rendre();
 fetch("./research-data/maladies.json").then(r=>r.ok?r.json():null).then(reg=>{if(reg){fiches=new Map(reg.maladies.map(m=>[m.id,m]));rendre();}}).catch(()=>{});
}).catch(()=>{$("resultats").textContent="Données des symptômes indisponibles.";});
