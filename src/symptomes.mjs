// Recherche par symptômes : une maladie reste affichée tant qu'elle présente TOUS les symptômes cochés.
// Données : research-data/symptomes.json (symptômes principaux des fiches du Manuel MSD).
import {plier} from "./maladies.mjs";

// Un symptôme précis implique le symptôme général : « toux avec crachats » compte comme « toux »,
// « diarrhée avec sang » comme « diarrhée » et « sang dans les selles », etc. Sans cela, cocher
// « toux » écartait la pneumonie (fiche MSD qui dit « toux avec crachats »).
export const IMPLIQUE={
 toux_grasse:["toux"],toux_sang:["toux"],sueurs_nuit:["sueurs"],cephalee_brutale:["cephalee"],
 essoufflement_severe:["essoufflement"],douleur_thoracique_effort:["douleur_thoracique"],douleur_respirer:["douleur_thoracique"],
 diarrhee_sang:["diarrhee","sang_selles"],vomir_sang:["vomissements"],
 demangeaisons_anales:["demangeaisons"],demangeaisons_genitales:["demangeaisons"],demangeaisons_orteils:["demangeaisons"],demangeaisons_nuit:["demangeaisons"],demangeaisons_tete:["demangeaisons"],
 parole_lente:["parole"],fourmillements_mains:["fourmillements"],fourmillements_pieds:["fourmillements"],engourdissement_pieds:["fourmillements"],
 douleur_bas_droite:["douleur_ventre"],douleur_bas_gauche:["douleur_ventre"],douleur_haut_ventre:["douleur_ventre"],douleur_droite_haut:["douleur_ventre"],
 vision_floue_loin:["vision_trouble"],vision_floue_pres:["vision_trouble"],vision_centrale:["vision_trouble"],vision_double:["vision_trouble"],perte_vision:["vision_trouble"],lignes_deformees:["vision_trouble"],champ_visuel:["vision_trouble"],halos:["vision_trouble"],
 faiblesse_un_cote:["faiblesse_musculaire"],faiblesse_jambe:["faiblesse_musculaire"],faiblesse_main:["faiblesse_musculaire"],
 chevilles_gonflees:["oedemes"],
 genou_gonfle:["douleur_genou"],articulations_gonflees:["douleurs_articulaires"],douleur_gros_orteil:["douleurs_articulaires"],
};
const ETENDUS=new WeakMap();
export function symptomesDe(m){
 let e=ETENDUS.get(m);
 if(!e){e=new Set(m.symptomes);for(const s of m.symptomes)for(const p of IMPLIQUE[s]||[])e.add(p);ETENDUS.set(m,e);}
 return e;
}

const SEXES={female:"F",male:"H"};
export const compatibleSexe=(m,sexe)=>!m.sexe||!SEXES[sexe]||m.sexe===SEXES[sexe];

// Maladies classées par nombre de symptômes en commun : un symptôme atypique n'élimine plus une maladie.
// Chaque résultat porte {m, communs, absents} ; les plus concordantes d'abord.
export function filtrer(data,choix,sexe){
 const liste=[...choix];
 if(!liste.length)return [];
 return data.maladies.filter(m=>compatibleSexe(m,sexe)).map(m=>{
  const e=symptomesDe(m),communs=liste.filter(s=>e.has(s));
  return {m,communs,absents:liste.filter(s=>!e.has(s))};
 }).filter(r=>r.communs.length)
  .sort((a,b)=>b.communs.length-a.communs.length||b.communs.length/b.m.symptomes.length-a.communs.length/a.m.symptomes.length||a.m.nom.localeCompare(b.m.nom,"fr"));
}

// Recherche qui se resserre, symptôme après symptôme, sans jamais tomber à zéro.
// Le premier symptôme coché retient les maladies qui le présentent. Chaque symptôme suivant
// ne garde, parmi les maladies restantes, que celles qui le présentent aussi. Si aucune des
// maladies restantes ne le présente (fiches MSD limitées aux symptômes principaux), la liste
// n'est pas vidée : le symptôme est signalé comme « non retrouvé » et la liste reste la même.
// La liste ne peut donc que se réduire, ou rester identique, à chaque ajout.
export function correspondances(data,choix,sexe){
 const ordre=[...choix];
 if(!ordre.length)return {exactes:[],ignores:[],proches:[]};
 let reste=data.maladies.filter(m=>compatibleSexe(m,sexe));
 const ignores=[];
 let premier=true;
 for(const s of ordre){
  const avec=reste.filter(m=>symptomesDe(m).has(s));
  if(avec.length){reste=avec;premier=false;}
  else ignores.push(s);
 }
 if(premier)return {exactes:[],ignores,proches:[]};
 const exactes=reste.map(m=>{const e=symptomesDe(m);return {m,communs:ordre.filter(s=>e.has(s)),absents:ordre.filter(s=>!e.has(s))};})
  .sort((a,b)=>b.communs.length/b.m.symptomes.length-a.communs.length/a.m.symptomes.length||a.m.nom.localeCompare(b.m.nom,"fr"));
 return {exactes,ignores,proches:[]};
}

// Pistes de solution d'une fiche du laboratoire : traitements classiques d'un côté,
// substances naturelles (plantes, vitamines, minéraux, alimentation) de l'autre.
// Seuls les traitements testés chez l'humain et favorables sont retenus, les mieux prouvés d'abord.
const ORDRE={forte:0,moyenne:1,faible:2};
const DEFAVORABLE=/^pas d|non significatif|sans effet|pas d.effet|aggrav|risque augment|à éviter|a eviter|suspendu|freine le fer|pas de bénéfice|lié au tabac|incertain|inefficace|échec|excès/i;
export function pistesSoin(fiche,max=4){
 if(!fiche)return null;
 const ok=fiche.substances.filter(s=>s.force in ORDRE&&!s.id.startsWith("cafe")&&!DEFAVORABLE.test((s.resume||"")+" "+(s.nom||"")))
  .sort((a,b)=>ORDRE[a.force]-ORDRE[b.force]);
 const vu=new Set(),uniques=ok.filter(s=>{const k=s.nom.toLowerCase();if(vu.has(k))return false;vu.add(k);return true;});
 return {classiques:uniques.filter(s=>s.type==="medicament").slice(0,max),
  naturels:uniques.filter(s=>s.type==="naturel"||s.type==="regime").slice(0,max)};
}

// Symptômes qui départagent le mieux les maladies restantes (présents chez environ la moitié).
export function departager(resultats,choix,max=8){
 const restantes=resultats.map(r=>r.m);
 if(restantes.length<2)return [];
 const n=new Map();
 for(const m of restantes)for(const s of symptomesDe(m))if(!choix.has(s))n.set(s,(n.get(s)||0)+1);
 return [...n].filter(([,c])=>c<restantes.length)
  .sort((a,b)=>Math.min(b[1],restantes.length-b[1])-Math.min(a[1],restantes.length-a[1])||b[1]-a[1])
  .slice(0,max).map(([s])=>s);
}

export function urgence(data,choix){
 return data.urgence.some(s=>choix.has(s))||(choix.has("fievre")&&choix.has("raideur_nuque"));
}

export function zonesDe(data,choix){
 const z=new Set();
 for(const s of data.symptomes)if(choix.has(s.id))for(const x of s.zones)z.add(x);
 return [...z];
}

export function chercher(data,texte){
 const q=plier(texte.trim());
 return q?data.symptomes.filter(s=>plier(s.nom+" "+s.groupe).includes(q)):[];
}
