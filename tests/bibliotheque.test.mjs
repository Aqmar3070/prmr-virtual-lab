// Bibliothèque d'essais et pistes automatiques : structure des fichiers collectés et filtres de l'onglet.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {entreesBibliotheque,filtrerBibliotheque,TYPES_BIBLIO} from '../src/maladies-bibliotheque.mjs';

const dossier=new URL('../research-data/essais/',import.meta.url);
const registre=JSON.parse(readFileSync(new URL('../research-data/maladies.json',import.meta.url)));
const requetes=JSON.parse(readFileSync(new URL('requetes.json',dossier)));
const lire=f=>JSON.parse(gunzipSync(readFileSync(f)).toString());

test('Bibliothèque : une requête PubMed, ClinicalTrials.gov et Open Targets par maladie du registre',()=>{
 for(const m of registre.maladies){const r=requetes[m.id];assert.ok(r?.pm&&r?.ct&&r?.ot,m.id);}
});

test('Bibliothèque : fichiers collectés bien formés, index exact, rétractations marquées',()=>{
 const index=JSON.parse(readFileSync(new URL('index.json',dossier)));
 const fichiers=readdirSync(dossier).filter(f=>f.endsWith('.json.gz'));
 assert.ok(fichiers.length>=1);
 for(const f of fichiers){
  const d=lire(new URL(f,dossier));
  assert.ok(registre.maladies.some(m=>m.id===d.maladie),f);
  assert.equal(index.total[d.maladie],d.pubmed.length+d.ct.length,f);
  for(const p of d.pubmed){assert.match(p[0],/^\d+$/);assert.ok(Object.hasOwn(TYPES_BIBLIO,p[3]),f+' '+p[0]);assert.ok(p[5],f+' '+p[0]+' sans titre');assert.ok(p[7]===0||p[7]===1);}
  for(const c of d.ct)assert.match(c[0],/^NCT\d{8}$/);
 }
});

test('Bibliothèque : filtres de l’onglet (type, mots, résultats déposés)',()=>{
 const d={pubmed:[["1","10.1/x",2024,"r","BMJ","Curcumin in CKD","Curcumin reduced proteinuria.",0],["2","",2020,"m","Lancet","Diet","No effect.",1]],ct:[["NCT00000001","Metformin trial","COMPLETED","PHASE3",2019,"Metformin",1,300],["NCT00000002","Diet trial","RECRUITING","NA",2025,"Diet",0,50]]};
 const l=entreesBibliotheque(d);
 assert.equal(l.length,4);
 assert.equal(filtrerBibliotheque(l,{type:"r"}).length,1);
 assert.equal(filtrerBibliotheque(l,{texte:"curcumin proteinuria"}).length,1);
 assert.equal(filtrerBibliotheque(l,{type:"ct",resultats:true})[0].nct,"NCT00000001");
 assert.ok(l.find(e=>e.pmid==="2").retire);
});

test('Pistes automatiques : médicaments autorisés, cible associée, au plus 5 publications',()=>{
 const dp=new URL('../research-data/pistes-auto/',import.meta.url);
 if(!existsSync(dp))return;
 for(const f of readdirSync(dp).filter(f=>f.endsWith('.json.gz'))){
  const d=lire(new URL(f,dp));
  assert.ok(d.limites&&d.requete_maladie,f);
  for(const p of d.pistes){
   assert.match(p.chembl,/^CHEMBL\d+$/);assert.ok(p.publications>=0&&p.publications<=5,f+' '+p.nom);
   assert.ok(p.cibles.length&&p.cibles.every(c=>/^ENSG\d+$/.test(c.ensembl)&&c.mecanisme&&c.score>0),f+' '+p.nom);
  }
 }
});
