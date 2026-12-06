import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {filtrer,correspondances,pistesSoin,departager,urgence,zonesDe,chercher} from "../src/symptomes.mjs";
const data=JSON.parse(readFileSync(new URL("../research-data/symptomes.json",import.meta.url)));
const registre=JSON.parse(readFileSync(new URL("../research-data/maladies.json",import.meta.url)));
const msd=new Set(JSON.parse(readFileSync(new URL("../research-data/msd-sujets-fr.json",import.meta.url))));
const ids=new Set(data.symptomes.map(s=>s.id));

test("Données : symptômes connus, zones 3D, fiches et sources valides",()=>{
 assert.ok(data.maladies.length>=200);
 for(const s of data.symptomes)assert.ok(s.zones.length&&data.groupes.includes(s.groupe),s.id);
 for(const m of data.maladies){
  for(const s of m.symptomes)assert.ok(ids.has(s),m.id+" "+s);
  if(m.msd)assert.ok(msd.has(m.msd),m.id);
  assert.equal(m.fiche,registre.maladies.some(x=>x.id===m.id),m.id);
 }
 for(const m of registre.maladies)assert.ok(data.maladies.some(x=>x.id===m.id),"fiche sans symptômes : "+m.id);
});

test("Classement par symptômes communs : jamais vide à cause d'un symptôme atypique",()=>{
 const ids=r=>r.map(x=>x.m.id);
 const tete=ids(filtrer(data,new Set(["cephalee"]),"male"));
 for(const id of ["migraine","angiome_cerebral","meningite","paludisme","grippe","cephalee_tension"])assert.ok(tete.includes(id),id);
 const trois=filtrer(data,new Set(["cephalee","photophobie","raideur_nuque"]),"male");
 assert.equal(trois[0].absents.length,0);assert.ok(ids(trois.filter(r=>!r.absents.length)).includes("meningite"));
 assert.ok(ids(trois).indexOf("meningite")<ids(trois).indexOf("grippe"));
 // Paludisme + toux : la toux n'est pas dans la fiche, le paludisme reste proposé avec 2 symptômes sur 3.
 const palu=filtrer(data,new Set(["fievre","frissons","toux"]),"male").find(r=>r.m.id==="paludisme");
 assert.ok(palu);assert.deepEqual(palu.absents,["toux"]);
});

test("Sexe, départage, urgence, zones, recherche",()=>{
 assert.ok(!filtrer(data,new Set(["douleur_pelvienne"]),"male").some(r=>r.m.id==="endometriose"));
 assert.ok(filtrer(data,new Set(["douleur_pelvienne"]),"female").some(r=>r.m.id==="endometriose"));
 const r=filtrer(data,new Set(["fievre"]),"male");assert.ok(r.every(x=>x.communs.length===1));const d=departager(r,new Set(["fievre"]));
 assert.ok(d.length>0&&!d.includes("fievre"));
 assert.ok(urgence(data,new Set(["fievre","raideur_nuque"])));assert.ok(!urgence(data,new Set(["fievre"])));
 assert.ok(zonesDe(data,new Set(["cephalee"])).includes("brain"));
 assert.ok(chercher(data,"nuque").some(s=>s.id==="raideur_nuque"));
});

test("Plus on coche de symptômes, plus la liste se réduit, sans jamais tomber à zéro",()=>{
 const choix=new Set();let avant=Infinity;
 for(const s of ["fievre","cephalee","raideur_nuque"]){choix.add(s);const {exactes}=correspondances(data,choix,"male");
  assert.ok(exactes.length<=avant,s);avant=exactes.length;}
 assert.ok(correspondances(data,choix,"male").exactes.some(r=>r.m.id==="meningite"));
 // Parcours au hasard : la liste ne grandit jamais et ne se vide jamais.
 const ids=data.symptomes.map(s=>s.id);
 for(let t=0;t<200;t++){const c=new Set();let n=Infinity;
  for(let k=0;k<6;k++){c.add(ids[(t*37+k*53)%ids.length]);const {exactes,ignores}=correspondances(data,c,"female");
   if(ignores.length===c.size)continue; // symptômes propres à l'autre sexe
   assert.ok(exactes.length>0&&exactes.length<=n,[...c].join());n=exactes.length;
   for(const r of exactes)for(const s of c)if(!ignores.includes(s)&&r.absents.includes(s))assert.fail("symptôme retenu absent");}}
});

test("Pistes de solution : traitements classiques et naturels testés chez l'humain, favorables",()=>{
 const fiche=id=>registre.maladies.find(m=>m.id===id);
 const p=pistesSoin(fiche("hta"));
 assert.ok(p.classiques.length&&p.naturels.length);
 for(const s of [...p.classiques,...p.naturels]){assert.ok(["forte","moyenne","faible"].includes(s.force));assert.ok(!s.id.startsWith("cafe"));}
 assert.ok(p.classiques.every(s=>s.type==="medicament"));
 assert.ok(p.naturels.every(s=>s.type==="naturel"||s.type==="regime"));
 assert.ok(!pistesSoin(fiche("fibromes")).classiques.some(s=>s.id==="ulipristal"));
 assert.equal(pistesSoin(undefined),null);
});
