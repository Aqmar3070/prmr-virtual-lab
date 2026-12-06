import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FORCES,TYPES,chercherMaladies,substancesPour,zonesPour,concerne} from '../src/maladies.mjs';

const registre=JSON.parse(readFileSync(new URL('../research-data/maladies.json',import.meta.url)));
const mrc=registre.maladies.find(m=>m.id==='mrc');
const ids=(m,st)=>substancesPour(m,st).map(s=>s.id);

test('Registre des maladies : chaque substance est classée et sourcée',()=>{
 for(const m of registre.maladies){
  assert.ok(registre.sources[m.source]?.url.startsWith('https://'),m.id);
  for(const s of m.substances){
   assert.ok(s.force in FORCES,s.id);
   for(const k of [s.source,s.source2].filter(Boolean))assert.ok(registre.sources[k]?.url.startsWith('https://'),s.id+' '+k);
   for(const champ of ['nom','type','dose','population','effet','force'])assert.ok(s[champ],s.id+' sans '+champ);
  }
 }
 for(const cle of Object.keys(FORCES))assert.ok(registre.regle_force[cle],cle);
});

test('Maladie rénale chronique : substances filtrées selon le DFG étudié',()=>{
 assert.ok(ids(mrc,'G3a').includes('dapagliflozine'));
 assert.ok(!ids(mrc,'G5').includes('dapagliflozine'));
 assert.ok(!ids(mrc,'G1').includes('empagliflozine_rein'));
 assert.ok(ids(mrc,'G5').includes('cetoanalogues'));
 assert.ok(ids(mrc,'G4').includes('bicarbonate'));
 assert.ok(ids(mrc,'G4').includes('fruits_legumes')&&!ids(mrc,'G3a').includes('fruits_legumes'));
 assert.ok(concerne({dfg:[25,75]},{dfg:[15,29]}));
 const liste=substancesPour(mrc,'');
 assert.equal(liste[0].force,'forte');
 assert.equal(liste.at(-1).force,'theorique');
 assert.ok(!liste.some(s=>s.force==='a_eviter'),'le registre ne recense que des substances bénéfiques');
 const fortes=liste.filter(s=>s.force==='forte').map(s=>s.id);assert.equal(fortes[0],'tolvaptan');
 assert.equal(zonesPour(mrc,'G4').niveau,'eleve');
 assert.deepEqual(zonesPour(mrc,'G4').zones,['kidney_l','kidney_r']);
});

test('Recherche par nom courant et stades du diabète',()=>{
 assert.equal(chercherMaladies(registre,'insuffisance renale')[0].id,'mrc');
 assert.ok(chercherMaladies(registre,'Diabète').length>=2);
 const dt2=registre.maladies.find(m=>m.id==='dt2');
 assert.deepEqual(ids(dt2,'prediabete').sort(),['aloe_vera_dt2','cafe_dt2','curcuma_prevention','metformine_prevention','mode_de_vie','moringa_dt2','pioglitazone_prevention']);
 assert.ok(zonesPour(dt2,'diabete_rein').zones.includes('kidney_l'));
});

test('Une seule page : vues Substances et Maladies dans le bandeau, ancienne adresse redirigée',()=>{
 const html=readFileSync(new URL('../exposures.html',import.meta.url),'utf8');
 assert.match(html,/class="xp-vues"[^>]*><button[^>]*data-choix-vue="substances"[^>]*>Substances<\/button><button[^>]*data-choix-vue="maladies"[^>]*>Maladies<\/button>/);
 assert.ok(!html.includes('xp-atlas-nav'));
 for(const id of ['mx-liste','mx-stade','mx-substances','mx-g-preuve','mx-g-effet','mx-g-balance','xr-forest','xr-balance'])assert.ok(html.includes('id="'+id+'"'),id);
 const ancienne=readFileSync(new URL('../maladies.html',import.meta.url),'utf8');
 assert.match(ancienne,/exposures\.html\?vue=maladies/);
});

test('Rapports de risque publiés lus dans le texte des essais',async()=>{
 const {rapportPublie}=await import('../src/maladies.mjs');
 assert.deepEqual(rapportPublie({effet:'Moins d’événements (HR 0,61 ; IC 95 % 0,51 à 0,72).'}),{rr:0.61,bas:0.51,haut:0.72});
 assert.equal(rapportPublie({effet:'Amélioration du DFG de 5 mL/min.'}),null);
 const mrc=registre.maladies.find(m=>m.id==='mrc');
 assert.ok(mrc.substances.filter(s=>rapportPublie(s)).length>=5);
});

test('Lot 2 : maladies complexes, recherche et stades',()=>{
 for(const [mot,id] of [['drépanocytose','drepanocytose'],['tension','hta'],['alzheimer','alzheimer'],['parkinson','parkinson'],['insuffisance cardiaque','insuffisance_cardiaque'],['hépatite B','hepatite_b'],['VIH','vih']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 const hta=registre.maladies.find(m=>m.id==='hta');
 assert.ok(ids(hta,'hta').includes('bissap')&&ids(hta,'hta').includes('ail'));
 assert.ok(!ids(hta,'elevee').includes('antihypertenseurs'));
 assert.deepEqual(zonesPour(hta,'elevee').zones,['heart','aorta']);
 const drepano=registre.maladies.find(m=>m.id==='drepanocytose');
 assert.equal(substancesPour(drepano,'enfant')[0].id,'hydroxyuree');
 const pk=registre.maladies.find(m=>m.id==='parkinson');
 assert.ok(ids(pk,'installe').includes('mucuna')&&!ids(pk,'installe').includes('lixisenatide'));
 for(const m of registre.maladies)for(const s of m.substances)assert.ok(s.resume,m.id+' '+s.id+' sans résumé');
});

test('Pistes de guérison : guérisons obtenues puis hypothèses sourcées',()=>{
 assert.ok(registre.regle_appui?.avertissement);
 for(const m of registre.maladies)for(const g of m.guerison||[]){
  assert.ok(['obtenue','hypothese'].includes(g.type),g.id);
  if(g.type==='hypothese'){assert.ok(['fort','moyen','faible'].includes(g.appui),g.id);assert.ok(g.raisonnement&&g.a_tester&&g.risques,g.id);}
  else assert.ok(g.resultat,g.id);
  assert.ok(registre.sources[g.source]?.url.startsWith('https://'),g.id);
  if(g.source2)assert.ok(registre.sources[g.source2]?.url.startsWith('https://'),g.id+' source2');
  for(const c of g.composants)if(c.ref)assert.ok(m.substances.some(s=>s.id===c.ref),g.id+' → '+c.ref);
 }
 assert.ok(registre.maladies.find(m=>m.id==='drepanocytose').guerison.some(g=>g.type==='obtenue'));
});

test('Lot 3 : cancers, fibromes et maladies du foie, guérisons d’abord',()=>{
 for(const [mot,id] of [['cancer du sein','cancer_sein'],['prostate','cancer_prostate'],['carcinome hépatocellulaire','cancer_foie'],['col de l’utérus','cancer_col'],['côlon','cancer_colorectal'],['fibrome','fibromes'],['stéatose','mash'],['cirrhose','cirrhose'],['hépatite C','hepatite_c']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 for(const id of ['cancer_sein','cancer_prostate','cancer_foie','cancer_col','cancer_colorectal','fibromes','mash','cirrhose','hepatite_c']){
  const m=registre.maladies.find(x=>x.id===id);
  assert.ok(m.guerison.some(g=>g.type==='obtenue'),id+' sans guérison obtenue');
 }
 for(const id of ['cancer_sein','cancer_col','fibromes'])assert.equal(registre.maladies.find(x=>x.id===id).sexe,'female');
 assert.equal(registre.maladies.find(x=>x.id==='cancer_prostate').sexe,'male');
});

test('Lot 4 : antiparasitaires et médicaments repositionnés dans les cancers, cas rapportés à part',()=>{
 assert.equal(FORCES.cas.rang,FORCES.faible.rang+1);
 assert.ok(FORCES.preclinique.rang>FORCES.cas.rang);
 const colon=registre.maladies.find(m=>m.id==='cancer_colorectal');
 assert.ok(ids(colon,'local').includes('levamisole_colon'));
 assert.equal(colon.substances.find(s=>s.id==='levamisole_colon').force,'forte');
 for(const [mot,id] of [['glioblastome','glioblastome'],['pancréas','cancer_pancreas'],['mélanome','melanome'],['poumon','cancer_poumon'],['vermifuge','cancers_rares']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 // Chaque cas rapporté dit pourquoi il ne prouve rien : précaution obligatoire.
 const cas=registre.maladies.flatMap(m=>m.substances.filter(s=>s.force==='cas'));
 assert.ok(cas.length>=8);
 for(const s of cas)assert.ok(s.prudence&&s.prudence.length>40,s.id+' sans précaution');
 // Un cas ne passe jamais devant un essai.
 const prostate=registre.maladies.find(m=>m.id==='cancer_prostate');
 const liste=substancesPour(prostate,'metastatique').map(s=>s.force);
 assert.ok(liste.indexOf('cas')>liste.lastIndexOf('faible'));
 // Fenbendazole : l'atteinte du foie publiée est toujours citée.
 for(const s of cas.filter(s=>s.id.startsWith('fenbendazole')))assert.match(s.prudence,/foie/);
});

test('Lot 5 : rein et diabète, petites études et cas rapportés',()=>{
 const dt2=registre.maladies.find(m=>m.id==='dt2');
 assert.ok(ids(dt2,'diabete').includes('direct_regime')&&ids(dt2,'diabete').includes('jeune_dt2_cas'));
 assert.ok(!ids(dt2,'prediabete').includes('jeune_dt2_cas'));
 assert.ok(ids(mrc,'G3a').includes('vegetal_rein_cas')&&!ids(mrc,'G5').includes('vegetal_rein_cas'));
 const dt1=registre.maladies.find(m=>m.id==='dt1');
 assert.equal(substancesPour(dt1,'installe').at(-1).force,'cas');
 assert.match(dt2.substances.find(s=>s.id==='jeune_dt2_cas').prudence,/insuline/);
});

test('Lot 6 : VIH, Alzheimer, tension, fibromes — guérisons rapportées et petites études',()=>{
 const vih=registre.maladies.find(m=>m.id==='vih');
 const g=vih.substances.find(s=>s.id==='greffe_ccr5_cas');
 assert.equal(g.force,'cas');assert.ok(g.source&&g.source2);assert.match(g.prudence,/cancers du sang/);
 const ad=registre.maladies.find(m=>m.id==='alzheimer');
 assert.ok(ids(ad,'precoce').includes('mend_cas')&&!ids(ad,'modere').includes('mend_cas'));
 for(const m of registre.maladies)for(const s of m.substances)assert.ok(Array.isArray(s.zones)&&s.zones.length,m.id+' '+s.id+' sans zone');
});

test('Vermox (mébendazole) retrouvé par son nom commercial',()=>{
 const trouves=chercherMaladies(registre,'Vermox').map(m=>m.id);
 for(const id of ['cancer_colorectal','glioblastome','cancers_rares'])assert.ok(trouves.includes(id),id);
 const colon=registre.maladies.find(m=>m.id==='cancer_colorectal');
 assert.equal(colon.substances.find(s=>s.id==='mebendazole_folfox').force,'moyenne');
 for(const m of registre.maladies)for(const s of m.substances)if(/mébendazole/i.test(s.nom))assert.match(s.nom,/Vermox/,s.id);
});

test('Rein bloqué : gestes de désobstruction classés et filtrés par fonction restante',()=>{
 const r=registre.maladies.find(m=>m.id==='rein_obstrue');
 assert.ok(chercherMaladies(registre,'hydronéphrose').some(m=>m.id==='rein_obstrue'));
 assert.ok(ids(r,'fonction_conservee').includes('levee_obstruction'));
 assert.ok(!ids(r,'fonction_basse').includes('levee_obstruction'));
 assert.ok(r.substances.every(s=>s.type in TYPES));
});

test('Lot 7 : maladies du rein (polykystose, IgA, HSF, drépanocytose, lupus)',()=>{
 for(const [mot,id] of [['polykystose','polykystose'],['Berger','nephropathie_iga'],['FSGS','hsf'],['néphropathie drépanocytaire','rein_drepanocytaire'],['néphrite lupique','nephrite_lupique']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 const pkd=registre.maladies.find(m=>m.id==='polykystose');
 assert.ok(ids(pkd,'avance').includes('tolvaptan_pkd')&&!ids(pkd,'debut').includes('tolvaptan_pkd'));
});

test('Lot 8 : cancers du sang, ovaire, estomac, œsophage, tête et cou, lymphomes',()=>{
 for(const [mot,id] of [['myélome','myelome'],['LMC','leucemies'],['ovaire','cancer_ovaire'],['Helicobacter','cancer_estomac'],['œsophage','cancer_oesophage'],['gorge','cancer_orl'],['lymphome','lymphome']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 const l=registre.maladies.find(m=>m.id==='leucemies');
 assert.ok(l.guerison.some(g=>g.type==='obtenue'));
 assert.ok(ids(l,'lmc').includes('imatinib_lmc')&&!ids(l,'lap').includes('imatinib_lmc'));
});

test('Lot 9 : auto-immunes et côlon (colopathie comprise)',()=>{
 for(const [mot,id] of [['lupus','lupus'],['polyarthrite','polyarthrite'],['Crohn','crohn'],['rectocolite','rch'],['sclérose en plaques','sep'],['psoriasis','psoriasis'],['vitiligo','vitiligo'],['colopathie','intestin_irritable'],['constipation','constipation'],['diverticule','diverticulite'],['gluten','coeliaque']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 assert.ok(registre.maladies.find(m=>m.id==='lupus').guerison.some(g=>g.type==='obtenue'));
});

test('Lot 10 : cerveau, foie, poumon, cœur',()=>{
 for(const [mot,id] of [['Charcot','sla'],['épilepsie','epilepsie'],['Huntington','huntington'],['neuropathie','neuropathie_diabetique'],['cholangite biliaire','cbp'],['delta','hepatite_d'],['fibrose pulmonaire','fibrose_pulmonaire'],['BPCO','bpco'],['HTAP','htap']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
});

test('Lot 11 : génétique, femme, vieillissement, infections',()=>{
 for(const [mot,id] of [['thalassémie','thalassemie'],['hémophilie','hemophilie'],['mucoviscidose','mucoviscidose'],['Duchenne','duchenne'],['endométriose','endometriose'],['infertilité','sopk'],['coxarthrose','arthrose'],['ostéoporose','osteoporose'],['glaucome','glaucome'],['DMLA','dmla'],['tuberculose','tuberculose_mr']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
});

test('Approfondissement 1 : plantes et petites études ajoutées aux nouvelles maladies',()=>{
 const m=registre.maladies.find(x=>x.id==='myelome');
 assert.ok(ids(m,'precurseur').includes('curcumine_mgus')&&!ids(m,'rechute').includes('curcumine_mgus'));
 for(const [mid,sid] of [['nephropathie_iga','huile_poisson_iga'],['crohn','absinthe_crohn'],['bpco','nac_bpco'],['polykystose','ceto_pkd_cas']])
  assert.ok(registre.maladies.find(x=>x.id===mid).substances.some(s=>s.id===sid),sid);
});

test('Approfondissement 2 : prévention du cancer de l’estomac et lymphome MALT',()=>{
 const e=registre.maladies.find(x=>x.id==='cancer_estomac');
 assert.ok(ids(e,'prevention').includes('vitamines_ail')&&!ids(e,'operable').includes('vitamines_ail'));
 const l=registre.maladies.find(x=>x.id==='lymphome');
 assert.ok(ids(l,'malt').includes('hp_malt_cas'));
});

test('Arthrose de toutes localisations et hernie discale',()=>{
 const a=registre.maladies.find(x=>x.id==='arthrose');
 assert.ok(ids(a,'hanche').includes('exercice_hanche')&&!ids(a,'mains').includes('exercice_hanche'));
 assert.ok(ids(a,'mains').includes('prednisolone_mains'));
 for(const mot of ['hernie discale','sciatique'])assert.ok(chercherMaladies(registre,mot).some(m=>m.id==='hernie_discale'),mot);
});

test('Maladies principales : témoignages et petites études supplémentaires',()=>{
 const c=registre.maladies.find(x=>x.id==='cirrhose');
 assert.ok(ids(c,'compensee').includes('tenofovir_cirrhose'));
 const g=registre.maladies.find(x=>x.id==='glioblastome');
 assert.ok(ids(g,'nouveau').includes('ceto_gbm_cas'));
 const mrc=registre.maladies.find(x=>x.id==='mrc');
 assert.match(mrc.substances.find(s=>s.id==='vegetal_rein_cas').prudence,/jus/);
});

test('Maladies peu fournies : deuxième traitement ajouté',()=>{
 for(const id of ['cancer_pancreas','cancer_ovaire','sep','cbp','fibrose_pulmonaire','mucoviscidose','hemophilie','dmla','cancer_oesophage','cancer_orl'])
  assert.ok(registre.maladies.find(m=>m.id===id).substances.length>=2,id);
 const p=registre.maladies.find(m=>m.id==='cancer_pancreas');
 assert.ok(ids(p,'opere').includes('folfirinox')&&!ids(p,'avance').includes('folfirinox'));
});

test('Profil du patient (rein) : comparaison aux populations étudiées',async()=>{
 const {evaluerProfil,profilActif,decrireProfil}=await import('../src/maladies.mjs');
 const mrc=registre.maladies.find(m=>m.id==='mrc');const causes=mrc.profil_patient.causes;
 const S=id=>mrc.substances.find(s=>s.id===id);
 // Diabète, DFG 35, albuminurie 500 mg/g : DAPA-CKD, FIDELIO, FLOW, EMPA-KIDNEY couvrent ce profil.
 const p={cause:'diabete',dfg:35,rac:500,bicarbonate:null};
 for(const id of ['dapagliflozine','empagliflozine_rein','finerenone','semaglutide_rein'])assert.equal(evaluerProfil(S(id),p,causes).statut,'etudie',id);
 // DFG 18 : hors de toutes ces plages (essais à partir de 20 ou 25).
 const bas={...p,dfg:18};
 for(const id of ['dapagliflozine','empagliflozine_rein','finerenone'])assert.equal(evaluerProfil(S(id),bas,causes).statut,'hors',id);
 assert.match(evaluerProfil(S('dapagliflozine'),bas,causes).raisons[0],/DFG 18 hors/);
 // Polykystose : la finérénone (diabète) est hors profil, le tolvaptan dépend du DFG.
 assert.equal(evaluerProfil(S('finerenone'),{cause:'polykystose',dfg:70,rac:null},causes).statut,'hors');
 assert.equal(evaluerProfil(S('tolvaptan'),{cause:'polykystose',dfg:70},causes).statut,'etudie');
 // Mesure manquante : à préciser, jamais « étudié » par défaut.
 assert.equal(evaluerProfil(S('dapagliflozine'),{cause:'diabete',dfg:40,rac:null},causes).statut,'a_preciser');
 assert.equal(evaluerProfil(S('bicarbonate'),{dfg:20,bicarbonate:18},causes).statut,'etudie');
 assert.equal(evaluerProfil(S('cordyceps'),p,causes).statut,'non_precise');
 assert.ok(!profilActif({cause:'',dfg:null}));
 assert.match(decrireProfil(S('empagliflozine_rein').profil,causes),/DFG 20 à 44/);
});

test('Trois rubriques : Guéris, Testés, Pistes',async()=>{
 const {pourGueris,pourTestes,pourPistes,substancesPour,evaluerProfil}=await import('../src/maladies.mjs');
 for(const m of registre.maladies){
  const l=substancesPour(m,'');const g=pourGueris(m,l),t=pourTestes(l),p=pourPistes(m,l,'');
  // chaque substance apparaît dans une seule rubrique
  assert.equal(g.cas.length+t.length+p.theoriques.length,l.length,m.id);
  assert.ok(g.obtenues.every(x=>x.type==='obtenue')&&p.combinaisons.every(x=>x.type!=='obtenue'),m.id);
  assert.ok(!t.some(s=>(s.force==='cas'&&s.gueri!==false)||s.force==='theorique'),m.id);
 }
 const mrc=registre.maladies.find(m=>m.id==='mrc');
 // les anciennes « hypothèses » déjà testées sur l'animal ou l'humain sont dans Testés
 for(const id of ['niclosamide_pkd','artesunate_fibrose','berberine_dn','cetogene_bhb_pkd','senolytiques_dkd','mebendazole_pkd'])assert.ok(pourTestes(mrc.substances).some(s=>s.id===id),id);
 assert.ok(!mrc.hypotheses);
 // les pistes : jamais testées, deux faits sourcés, formulation conditionnelle
 const ps=pourPistes(mrc,mrc.substances,'').pistes;assert.ok(ps.length>=2);
 for(const h of ps){
  for(const k of ['nom','situation','lesion','fait_molecule','fait_maladie','lien','formulation','recherche','a_verifier','prudence','source','source2'])assert.ok(h[k],h.id+' '+k);
  assert.match(h.formulation,/pourrait éventuellement/);assert.doesNotMatch(h.formulation,/guérit/);
  assert.match(h.recherche,/Aucune étude/);
  for(const s of [h.source,h.source2])assert.match(registre.sources[s].url,/^https:\/\/doi\.org\//);
  assert.ok(!mrc.substances.some(s=>s.id===h.id));
 }
 const causes=mrc.profil_patient.causes,P=id=>ps.find(h=>h.id===id);
 assert.equal(evaluerProfil(P('p_fenbendazole_pkd'),{cause:'polykystose'},causes).statut,'etudie');
 assert.equal(evaluerProfil(P('p_fenbendazole_pkd'),{cause:'diabete'},causes).statut,'hors');
});

test('Guéris : seules les guérisons ou rémissions rapportées',async()=>{
 const {pourGueris,pourTestes,substancesPour}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(pourGueris(m('cancer_sein'),m('cancer_sein').substances).cas.some(s=>s.id==='fenbendazole_sein_cas'));
 for(const [mid,sid] of [['alzheimer','mend_cas'],['polykystose','ceto_pkd_cas'],['myelome','curcumine_myelome_cas']]){
  const l=substancesPour(m(mid),'');
  assert.ok(!pourGueris(m(mid),l).cas.some(s=>s.id===sid),sid);
  assert.ok(pourTestes(l).some(s=>s.id===sid),sid);
 }
});

test('Maladies courantes : paludisme, typhoïde, dengue, grippe, infection urinaire, diarrhée',()=>{
 for(const [mot,id] of [['palu','paludisme'],['typhoïde','typhoide'],['dengue','dengue'],['grippe','grippe'],['cystite','infection_urinaire'],['gastro','diarrhee_aigue']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 const palu=registre.maladies.find(m=>m.id==='paludisme');
 assert.ok(palu.guerison.some(g=>g.type==='obtenue'));
 // l'essai Artemisia rétracté doit être signalé comme tel, jamais compté comme preuve
 const a=palu.substances.find(s=>s.id==='artemisia_tisane');
 assert.equal(a.force,'faible');assert.match(a.effet,/rétracté/);assert.ok(a.source2);
});

test('Guérisons rapportées et pistes : maladies incurables (lot 1)',async()=>{
 const {pourGueris,pourTestes,pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['cancer_sein','ama_sein_cas'],['myelome','ama_myelome_cas'],['cancer_poumon','ama_poumon_cas'],['cancer_colorectal','mebendazole_sorafenib_cas'],['sla','sla_inversions']])
  assert.ok(pourGueris(m(mid),m(mid).substances).cas.some(s=>s.id===sid),sid);
 assert.ok(pourTestes(m('glioblastome').substances).some(s=>s.id==='ama_gbm_cas'));
 assert.ok(pourTestes(m('htap').substances).some(s=>s.id==='mebendazole_htap'));
 assert.equal(pourPistes(m('fibrose_pulmonaire'),[],'').pistes[0].id,'p_mebendazole_fpi');
});

test('Lot molécules 1 : classes variées (SGLT2, antifongique, antagoniste minéralocorticoïde)',async()=>{
 const {pourTestes,pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['duchenne','empagliflozine_dmd'],['htap','dapagliflozine_htap'],['cancer_pancreas','itraconazole_pancreas'],['parkinson','dapagliflozine_parkinson'],['drepanocytose','sglt2_drepano']])
  assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
 assert.match(m('duchenne').substances.find(s=>s.id==='empagliflozine_dmd').prudence,/non relue/);
 assert.equal(pourPistes(m('rein_drepanocytaire'),[],'').pistes[0].id,'p_finerenone_drepano');
});

test('Lot molécules 2 : diabète, foie, cancers (positifs et négatifs)',async()=>{
 const {pourTestes,pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['dt2','harmine_glp1'],['dt1','gaba_dt1'],['hepatite_b','ciclopirox_vhb'],['cancer_sein','propranolol_sein'],['cirrhose','simva_rifaximine'],['cancer_colorectal','vitd_sunshine']])
  assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
 assert.match(m('cirrhose').substances.find(s=>s.id==='simva_rifaximine').resume,/Pas de bénéfice/);
 assert.equal(pourPistes(m('dt1'),[],'').pistes[0].id,'p_verapamil_harmine');
});

test('Lot molécules 3 : cerveau, nerfs et yeux (résultats positifs et négatifs)',async()=>{
 const {pourTestes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['sla','methylcobalamine_sla'],['parkinson','ambroxol_pdd'],['parkinson','deferiprone_parkinson'],['sep','clemastine_sep'],['alzheimer','valaciclovir_alz'],['huntington','pridopidine_hd'],['dmla','metformine_dmla']])
  assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
 assert.match(m('parkinson').substances.find(s=>s.id==='deferiprone_parkinson').resume,/Aggravation/);
});

test('Lot molécules 4 : auto-immunité et intestin',async()=>{
 const {pourTestes,pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['polyarthrite','abatacept_prevention'],['polyarthrite','vitd_autoimmun_pr'],['psoriasis','vitd_autoimmun_pso'],['crohn','ldn_crohn'],['arthrose','hcq_mains'],['lupus','metformine_lupus'],['coeliaque','larazotide']])
  assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
 assert.equal(pourPistes(m('vitiligo'),[],'').pistes[0].id,'p_ldn_vitiligo');
});

test('Lot molécules 5 : cancers (médicaments détournés et vitamine C)',async()=>{
 const {pourTestes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['glioblastome','cusp9_gbm'],['cancer_foie','statine_chc_vhb'],['cancer_foie','aspirine_chc_vhc'],['cancer_pancreas','vitc_iv_pancreas'],['cancer_ovaire','metformine_ovaire'],['lymphome','doxycycline_oaml']])
  assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
});

test('Lot molécules 6 : sang et maladies rares',async()=>{
 const {pourTestes,pourGueris}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(pourGueris(m('thalassemie'),m('thalassemie').substances).cas.some(s=>s.id==='thalidomide_thal_cas'));
 assert.ok(pourGueris(m('hemophilie'),m('hemophilie').substances).obtenues.some(g=>g.id==='hemo_b_genique'));
 for(const [mid,sid] of [['mucoviscidose','azithro_muco'],['duchenne','givinostat'],['drepanocytose','metformine_hbf']])assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
});

test('Lot molécules 7 : cœur, poumons, foie, yeux, os',async()=>{
 const {pourTestes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['insuffisance_cardiaque','fer_iv_ic'],['bpco','azithro_bpco'],['mash','tirzepatide_mash'],['glaucome','citicoline_combi'],['osteoporose','vitk2_osteo']])assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
});

test('Lot molécules 8 : femmes et neuropathie',async()=>{
 const {pourTestes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [mid,sid] of [['endometriose','melatonine_endo'],['endometriose','dca_endo'],['sopk','inositol_sopk'],['neuropathie_diabetique','benfotiamine_groupe'],['neuropathie_diabetique','clemastine_nerf_optique']])assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
});

test('Pistes 1 : DCA (fibrose pulmonaire), clémastine + nicotinamide (glaucome)',async()=>{
 const {pourPistes,pourTestes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(pourPistes(m('fibrose_pulmonaire'),[],'').pistes.some(p=>p.id==='p_dca_fpi'));
 assert.equal(pourPistes(m('glaucome'),[],'').pistes[0].id,'p_clemastine_nicotinamide');
 for(const [mid,sid] of [['alzheimer','clemastine_alz'],['glaucome','clemastine_glaucome'],['vitiligo','biotherapies_vitiligo'],['drepanocytose','inducteurs_hbf']])assert.ok(pourTestes(m(mid).substances).some(s=>s.id===sid),sid);
 assert.match(m('endometriose').substances.find(s=>s.id==='dca_endo').prudence,/neuropathie/);
});

test('Maladies courantes 2 : yeux, rhume, peau',()=>{
 for(const [mot,id] of [['myopie','myopie'],['hypermétropie','myopie'],['presbytie','presbytie'],['cataracte','cataracte'],['rhume','rhume'],['gale','gale'],['mycose','mycose_ongles'],['eczéma','eczema'],['acné','acne']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 assert.ok(registre.maladies.find(m=>m.id==='myopie').guerison.some(g=>g.type==='obtenue'));
});

test('Maladies courantes 3 : migraine, reflux, asthme, ORL, peau, sommeil, dos, goutte, ulcère…',async()=>{
 for(const [mot,id] of [['migraine','migraine'],['brûlures d\'estomac','reflux'],['hémorroïdes','hemorroides'],['anémie','anemie_fer'],['asthme','asthme'],['rhume des foins','rhinite_allergique'],['angine','angine'],['otite','otite'],['conjonctivite','conjonctivite'],['bouton de fièvre','herpes_labial'],['verrue','verrues'],['calvitie','alopecie'],['insomnie','insomnie'],['dépression','depression'],['lombalgie','lombalgie'],['goutte','goutte'],['varices','varices'],['ulcère','ulcere'],["pied d'athlète",'pied_athlete']])
  assert.ok(chercherMaladies(registre,mot).some(m=>m.id===id),mot);
 const {pourPistes,pourGueris}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 const p=pourPistes(m('cancer_pancreas'),[],'').pistes.find(h=>h.id==='p_vitc_itraconazole');
 assert.ok(p);assert.match(p.formulation,/pourrait éventuellement/);
 for(const id of ['ulcere','pied_athlete','insomnie','verrues'])assert.ok(pourGueris(m(id),m(id).substances).obtenues.length,id);
});

test('Solutions concrètes : romarin et plantes dans Alzheimer, plus de « guérit seul »',async()=>{
 const {pourPistes,pourGueris,pourTestes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 const alz=pourTestes(m('alzheimer').substances).map(s=>s.id);
 for(const id of ['romarin_aroma_alz','safran_alz','sauge_alz','melisse_alz'])assert.ok(alz.includes(id),id);
 assert.ok(pourPistes(m('alzheimer'),[],'').pistes.some(p=>p.id==='p_romarin_safran_alz'));
 for(const id of ['angine','conjonctivite']){
  for(const g of pourGueris(m(id),m(id).substances).obtenues)assert.doesNotMatch(g.titre,/spontan/i,id);
 }
 for(const id of ['rhume','grippe','angine'])assert.doesNotMatch(m(id).description,/guérit seule|guérie spontanément|guérit seul/i,id);
 for(const [mid,sid] of [['alopecie','romarin_cheveux'],['herpes_labial','propolis_miel_herpes'],['depression','safran_depression'],['migraine','gingembre_migraine'],['grippe','baloxavir'],['ulcere','vonoprazan_hp']])
  assert.ok(m(mid).substances.some(s=>s.id===sid),sid);
});

test('Rein approfondi : guérisons, essais et piste ajoutés (28/11/2026)',async()=>{
 const {pourGueris,pourTestes,pourPistes,substancesPour}=await import('../src/maladies.mjs');
 const mrc=registre.maladies.find(m=>m.id==='mrc');const l=substancesPour(mrc,'');
 const g=pourGueris(mrc,l);
 for(const id of ['regression_microalb','sortie_dialyse'])assert.ok(g.obtenues.some(x=>x.id===id),id);
 for(const id of ['pancreas_greffe_cas','lidocaine_iga_cas','aprt_allopurinol_cas','adalimumab_tinu_cas'])assert.ok(g.cas.some(s=>s.id===id),id);
 for(const id of ['canagliflozine','atrasentan','benazepril_avance','ramipril_rein','silymarine_dn','pirfenidone_dn','allopurinol_rein','bariatrique_rein','pyrvinium_rein'])assert.ok(pourTestes(l).some(s=>s.id===id),id);
 assert.ok(pourPistes(mrc,l,'').pistes.some(h=>h.id==='p_itraconazole_fibrose'));
 // l'allopurinol signale le grand essai négatif
 assert.match(mrc.substances.find(s=>s.id==='allopurinol_rein').effet,/CKD-FIX/);
});

test('Rein, recherche élargie : traditions, thérapies nouvelles et témoignages analysés',async()=>{
 const {pourGueris,pourTestes,pourPistes,substancesPour}=await import('../src/maladies.mjs');
 const mrc=registre.maladies.find(m=>m.id==='mrc');const l=substancesPour(mrc,'');
 for(const id of ['temoignage_fsgs_vegetal','temoignage_tirzepatide'])assert.ok(pourGueris(mrc,l).cas.some(s=>s.id===id),id);
 for(const id of ['chelation_edta','niaoduqing','rilparencel','xenogreffe_porc','ast120','hibiscus_bissap','microbiote_lave','cetogene_hypocalorique','renadyl','ayurveda_punarnava','temoignage_antioxydants'])assert.ok(pourTestes(l).some(s=>s.id===id),id);
 for(const id of ['h_mrc_toxines_intestin','h_mrc_antioxydants_temoignage'])assert.ok(pourPistes(mrc,l,'').combinaisons.some(h=>h.id===id),id);
 // chaque témoignage porte une analyse critique
 for(const s of mrc.substances.filter(s=>s.id.startsWith('temoignage_')))assert.match(s.prudence,/Analyse PRMR/,s.id);
});

test('Rein, autres disciplines : dentisterie, sommeil, génétique, acupuncture, cardiologie, infectiologie',async()=>{
 const {pourTestes,pourPistes,substancesPour}=await import('../src/maladies.mjs');
 const mrc=registre.maladies.find(m=>m.id==='mrc');const l=substancesPour(mrc,'');
 for(const id of ['soins_gencives','ppc_apnee','inaxaplin_apol1','acupuncture_rein','denervation_renale','baricitinib_dkd','tirzepatide_rein','antiretroviraux_hivan','perte_poids_rein','oxygene_hyperbare'])assert.ok(pourTestes(l).some(s=>s.id===id),id);
 assert.ok(pourPistes(mrc,l,'').combinaisons.some(h=>h.id==='h_mrc_foyers_caches'));
});

test('Approfondissement absolu, lot 1 : diabète de type 2, diabète de type 1, drépanocytose',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>m(id).guerison.some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(g('dt2','chirurgie_metabolique')&&g('dt2','diadem1')&&g('dt2','jeune_intermittent_cmnt'));
 assert.ok(s('dt2','tirzepatide_dt2')&&s('dt2','finerenone_dt2')&&s('dt2','curcuma_prevention'));
 assert.ok(g('dt1','greffe_ilots')&&g('dt1','autogreffe_cellules_souches')&&s('dt1','baricitinib_dt1')&&s('dt1','sans_gluten_dt1_cas'));
 assert.equal(m('dt1').substances.find(x=>x.id==='sans_gluten_dt1_cas').force,'cas');
 assert.ok(g('drepanocytose','lovocel')&&s('drepanocytose','transfusion_avc')&&s('drepanocytose','arginine_crise'));
 for(const id of ['dt2','dt1','drepanocytose'])for(const h of m(id).guerison.filter(x=>x.type==='hypothese'))for(const c of h.composants.filter(c=>c.ref))assert.ok(m(id).substances.some(x=>x.id===c.ref),id+' '+c.ref);
});

test('Approfondissement absolu, lot 2 : hypertension, Alzheimer, Parkinson',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>m(id).guerison.some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k), p=(id,k)=>(m(id).pistes||[]).some(x=>x.id===k);
 assert.ok(g('hta','gateway_bypass')&&g('hta','surrenale_aldosterone')&&s('hta','sprint_cible_120')&&s('hta','exercice_isometrique'));
 assert.ok(s('alzheimer','finger_multidomaine')&&s('alzheimer','vaccin_zona_demence')&&s('alzheimer','lithium_orotate_souris'));
 assert.ok(s('parkinson','stimulation_profonde')&&s('parkinson','terazosine_parkinson'));
 assert.equal(m('parkinson').substances.find(x=>x.id==='exenatide_parkinson').force,'faible');
});

test('Approfondissement absolu, lot 3 : insuffisance cardiaque, hépatite B, VIH',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(g('insuffisance_cardiaque','dav_recuperation')&&s('insuffisance_cardiaque','empagliflozine_ic_preservee')&&s('insuffisance_cardiaque','resynchronisation'));
 assert.ok(g('hepatite_b','arret_tenofovir_finite')&&s('hepatite_b','entecavir_fibrose'));
 assert.ok(g('vih','dusseldorf_ccr5')&&g('vih','visconti_controle')&&s('vih','lenacapavir_prep'));
});

test('Approfondissement absolu, lot 4 : cancers du sein, de la prostate et du foie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('cancer_sein','olaparib_brca')&&s('cancer_sein','anastrozole_prevention'));
 assert.equal(m('cancer_sein').substances.find(x=>x.id==='metformine_sein').force,'faible');
 assert.ok(g('cancer_prostate','prostatectomie_spcg4')&&s('cancer_prostate','darolutamide')&&s('cancer_prostate','radiotherapie_oligometastases'));
 assert.ok(s('cancer_foie','stride_himalaya')&&s('cancer_foie','antiviraux_vhc_chc'));
});

test('Approfondissement absolu, lot 5 : col de l’utérus, côlon-rectum, fibromes',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(g('cancer_col','col_interlace')&&s('cancer_col','depistage_hpv')&&s('cancer_col','depister_traiter_cryo'));
 assert.ok(s('cancer_colorectal','folfox_adjuvant')&&s('cancer_colorectal','coloscopie_depistage')&&s('fibromes','elagolix'));
});

test('Approfondissement absolu, lot 6 : stéatohépatite, cirrhose, hépatite C',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('mash','lanifibranor')&&s('mash','pioglitazone_mash')&&s('cirrhose','tips_precoce')&&s('cirrhose','enoxaparine_cirrhose'));
 assert.equal(m('hepatite_c').substances.find(x=>x.id==='silymarine_vhc').force,'faible');
});

test('Approfondissement absolu, lot 7 : glioblastome, pancréas, mélanome, poumon',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('glioblastome','stupp_tmz')&&s('glioblastome','ttfields')&&s('cancer_pancreas','mfolfirinox_adjuvant'));
 assert.ok(g('melanome','melanome_immuno_10ans')&&s('melanome','pembrolizumab_neoadjuvant'));
 assert.ok(ids(m('cancer_poumon'),'depistage').includes('scanner_faible_dose')&&!ids(m('cancer_poumon'),'avance').includes('scanner_faible_dose'));
 assert.ok(ids(m('cancer_poumon'),'opere').includes('osimertinib_adjuvant'));
});

test('Approfondissement absolu, lot 8 : polykystose, néphropathie à IgA, néphrite lupique',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('polykystose','tension_basse_pkd')&&s('polykystose','cetogene_pkd'));
 assert.ok(g('nephropathie_iga','iga_amygdalectomie')&&s('nephropathie_iga','atrasentan_iga')&&s('nephropathie_iga','iptacopan_iga'));
 assert.ok(g('nephrite_lupique','ln_obinutuzumab'));
});

test('Approfondissement absolu, lot 9 : myélome, leucémies, lymphomes',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('myelome','daratumumab_indolent')&&s('myelome','dara_vrd'));
 assert.ok(g('leucemies','lal_enfant_guerison')&&g('lymphome','hodgkin_nivolumab'));
 assert.ok(ids(m('lymphome'),'rechute').includes('axicel_rechute'));
});

test('Approfondissement absolu, lot 10 : lupus, polyarthrite, Crohn, rectocolite, psoriasis',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('lupus','hydroxychloroquine_lupus')&&g('polyarthrite','pr_controle_serre')&&g('crohn','crohn_sonic'));
 assert.ok(s('rch','tofacitinib_rch')&&s('psoriasis','methotrexate_pso'));
});

test('Approfondissement absolu, lot 11 : SEP, vitiligo, intestin irritable, constipation, diverticulite, épilepsie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const g=(id,k)=>(m(id).guerison||[]).some(x=>x.id===k), s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('sep','vitd_forte_dose_sep')&&s('vitiligo','uvb_domicile_vitiligo')&&s('intestin_irritable','amitriptyline_sii')&&s('constipation','sene_magnesium'));
 assert.ok(g('diverticulite','sigmoidectomie_direct')&&g('epilepsie','chirurgie_temporale')&&g('epilepsie','chirurgie_enfant'));
});

test('Approfondissement absolu, lot 12 : neuropathie diabétique, cholangite biliaire, fibrose pulmonaire, BPCO',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('neuropathie_diabetique','stimulation_medullaire')&&s('cbp','seladelpar')&&s('fibrose_pulmonaire','nerandomilast'));
 assert.ok(s('bpco','arret_tabac_bpco')&&s('bpco','dupilumab_bpco'));
});

test('Approfondissement absolu, lot 13 : endométriose, ostéoporose, arthrose',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('endometriose','elagolix_endo')&&s('osteoporose','denosumab_osteo')&&s('arthrose','glucosamine_prothese'));
});

test('Approfondissement absolu, lot 14 : paludisme, infection urinaire, diarrhée, tuberculose résistante',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('paludisme'),'prevention').includes('vaccin_r21')&&ids(m('diarrhee_aigue'),'prevention').includes('vaccin_rotavirus'));
 assert.ok(m('infection_urinaire').substances.some(x=>x.id==='eau_cystites')&&m('tuberculose_mr').guerison.some(x=>x.id==='endtb_guerison'));
});

test('Approfondissement absolu, lot 15 : lombalgie, goutte, reflux, asthme, dépression, migraine',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(m('lombalgie').guerison.some(x=>x.id==='retraitement_douleur'));
 assert.ok(s('goutte','goutte_suivi_cible')&&s('reflux','chirurgie_antireflux')&&ids(m('asthme'),'persistant').includes('azithromycine_asthme'));
 assert.ok(s('depression','activation_comportementale')&&s('migraine','acupuncture_migraine'));
});

test('Approfondissement absolu, lot 16 : eczéma, varices, alopécie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.equal(m('eczema').substances.find(x=>x.id==='emollient_prevention').force,'faible');
 assert.ok(ids(m('varices'),'ulcere').includes('ablation_endoveineuse_precoce')&&m('alopecie').substances.some(x=>x.id==='dutasteride_finasteride'));
});

test('Approfondissement absolu, lot 17 : ovaire, estomac',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('cancer_ovaire'),'prevention_brca').includes('annexectomie_preventive')&&ids(m('cancer_estomac'),'avance').includes('nivolumab_chimio_estomac'));
});

test('Approfondissement absolu, lot 18 : DMLA, grippe, rhinite allergique',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('dmla'),'atrophique').includes('pegcetacoplan')&&ids(m('grippe'),'prevention').includes('vaccin_forte_dose'));
 assert.ok(m('rhinite_allergique').substances.some(x=>x.id==='desensibilisation_sublinguale'));
});

test('Approfondissement absolu, lot 19 : HTAP, thalassémie, Duchenne',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('htap').substances.some(x=>x.id==='ambrisentan_tadalafil')&&m('thalassemie').guerison.some(x=>x.id==='exacel_thalassemie'));
 assert.equal(m('duchenne').substances.find(x=>x.id==='delandistrogene_embark').force,'faible');
});

test('Approfondissement absolu, lot 20 : glaucome, œsophage, tête et cou',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const s=(id,k)=>m(id).substances.some(x=>x.id===k);
 assert.ok(s('glaucome','baisse_pression_emgt')&&s('cancer_oesophage','flot_oesophage')&&s('cancer_orl','pembrolizumab_perioperatoire_orl'));
});

test('Approfondissement absolu, lot 21 : acné, hémorroïdes, otite',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('acne').substances.some(x=>x.id==='regime_faible_ig_acne')&&m('hemorroides').substances.some(x=>x.id==='fibres_hemorroides'));
 assert.ok(ids(m('otite'),'recidivante').includes('aerateurs_transtympaniques'));
});

test('Approfondissement absolu, lot 22 : HSF, SOPK',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('hsf').substances.some(x=>x.id==='dapagliflozine_hsf')&&m('sopk').substances.some(x=>x.id==='perte_poids_preconception'));
});

test('Approfondissement absolu, lot 23 : dengue, gale, maladie cœliaque',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('dengue'),'prevention').includes('wolbachia_dengue')&&m('gale').substances.some(x=>x.id==='ivermectine_masse')&&m('coeliaque').guerison.some(x=>x.id==='cicatrisation_sans_gluten'));
});

test('Approfondissement absolu, lot 24 : anémie de la grossesse, hémophilie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('anemie_fer'),'grossesse').includes('fer_iv_grossesse')&&m('hemophilie').substances.some(x=>x.id==='fitusiran'));
});

test('Approfondissement absolu, lot 25 : rhume, angine, myopie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('rhume'),'prevention').includes('vitd_infections_resp')&&m('angine').substances.some(x=>x.id==='penicilline_5_jours'));
 assert.equal(m('myopie').substances.find(x=>x.id==='atropine_001_premyopie').force,'faible');
});

test('Approfondissement absolu, lot 26 : insomnie, conjonctivite, cataracte, mucoviscidose, pied d\'athlète',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('insomnie').substances.some(x=>x.id==='tcc_numerique')&&m('conjonctivite').substances.some(x=>x.id==='antibio_differe_conj'));
 assert.ok(ids(m('cataracte'),'prevention').includes('vitamines_antiox_cataracte')&&m('mucoviscidose').substances.some(x=>x.id==='vanzacaftor')&&m('pied_athlete').substances.some(x=>x.id==='terbinafine_film'));
});

test('Approfondissement absolu, lot 27 : SLA, hépatite D',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('sla'),'debut').includes('phenylbutyrate_taurursodiol')&&m('hepatite_d').substances.some(x=>x.id==='lonafarnib_hdv'));
});

test('Approfondissement total, lot 28 : cancer du poumon',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 const p=m('cancer_poumon');
 assert.ok(ids(p,'stade3').includes('durvalumab_pacific')&&ids(p,'opere').includes('pembro_perioperatoire')&&p.guerison.some(g=>g.id==='pacific_5ans'));
 assert.ok(p.pistes.some(x=>x.id==='p_artesunate_osimertinib'));
});

test('Approfondissement total, lot 30 : polykystose (venglustat négatif, tolvaptan enfant, score PROPKD)',()=>{
 const m=registre.maladies.find(x=>x.id==='polykystose');
 assert.equal(m.substances.find(x=>x.id==='venglustat_pkd').force,'faible');
 assert.ok(m.substances.some(x=>x.id==='tolvaptan_selon_risque'));
});

test('Approfondissement total, lot 31 : guérisons obtenues (SEP, myélome, polykystose)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('sep').guerison.some(g=>g.id==='autogreffe_sep')&&m('myelome').guerison.some(g=>g.id==='ciltacel_5ans')&&m('polykystose').guerison.some(g=>g.id==='greffe_rein_pkd'));
});

test('Approfondissement total, lot 32 : guérisons et rémissions reprises des essais vérifiés',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [id,g] of [['hepatite_d','hdv_elimination_durable'],['eczema','eczema_peau_nette'],['depression','remission_esketamine'],['varices','ulcere_veineux_gueri'],['anemie_fer','anemie_corrigee_fer_iv'],['hemorroides','ligature_elastique_resultat']])
  assert.ok(m(id).guerison.some(x=>x.id===g&&x.type==='obtenue'),id);
});

test('Approfondissement total, lots 33-34 : études reprises de l’onglet Études',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [id,s] of [['presbytie','implant_trifocal'],['rein_obstrue','surveillance_nourrisson'],['mycose_ongles','terbinafine_orale_ongle'],['lombalgie','amoxicilline_modic'],['huntington','antidepresseurs_hd'],['diverticulite','mesalazine_diverticulite'],['typhoide','tcv_duree_protection'],['cataracte','chirurgie_cataracte']])
  assert.ok(m(id).substances.some(x=>x.id===s),id+' '+s);
 assert.ok(m('cataracte').guerison.some(g=>g.id==='operation_cataracte'));
});

test('Approfondissement total, lots 35-36 : constipation, asthme, goutte, insomnie, alopécie, fibrose, thalassémie, hémophilie, CBP',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('constipation'),'enfant').includes('peg_enfant'));
 assert.ok(ids(m('alopecie'),'pelade').includes('jak_pelade'));
 for(const [id,s] of [['asthme','ics_formoterol_secours'],['goutte','pegloticase_tophus'],['insomnie','yoga_insomnie'],['fibrose_pulmonaire','pirfenidone_survie'],['thalassemie','biphosphonates_thal'],['hemophilie','prophylaxie_sans_facteur'],['cbp','cbp_aucun_traitement_prouve']])
  assert.ok(m(id).substances.some(x=>x.id===s),id+' '+s);
});

test('Approfondissement total, lot 37 : repositionnements venus d’autres disciplines (preuve préclinique)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [id,s] of [['drepanocytose','dmf_drepanocytose'],['polykystose','deoxyglucose_pkd'],['fibrose_pulmonaire','metformine_fibrose'],['endometriose','dca_endometriose']]){
  const x=m(id).substances.find(y=>y.id===s);
  assert.ok(x,id+' '+s);assert.equal(x.force,'preclinique');assert.ok(x.prudence,id);
 }
 assert.ok(!registre.maladies.some(mm=>mm.substances.some(s=>s.source2==='')));
});

test('Lot 38 : presbytie, rein obstrué, cancer de l’œsophage (surveillance active SANO)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('presbytie').substances.some(s=>s.id==='implant_accommodatif')&&m('rein_obstrue').substances.some(s=>s.id==='cas_fecalome_greffe'));
 assert.ok(m('cancer_oesophage').guerison.some(g=>g.id==='sano_sans_chirurgie')&&ids(m('cancer_oesophage'),'prevention').includes('endoscopie_depistage'));
});

test('Lot 39 : cancers ORL, Huntington, hernie discale, dengue',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('cancer_orl').substances.some(s=>s.id==='nimorazole_orl')&&m('huntington').substances.some(s=>s.id==='valbenazine_hd'));
 assert.ok(m('hernie_discale').guerison.some(g=>g.id==='condoliase_10ans')&&ids(m('dengue'),'prevention').includes('butantan_dv'));
});

test('Lot 40 : diarrhée aiguë, reflux, rhinite allergique, cancer de l’ovaire',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('diarrhee_aigue').guerison.some(g=>g.id==='sro_guerison')&&ids(m('reflux'),'resistant').includes('arma_ablation'));
 assert.ok(ids(m('rhinite_allergique'),'refractaire').includes('neurectomie_nasale')&&ids(m('cancer_ovaire'),'resistant').includes('relacorilant_nab'));
});

test('Lot 41 : rectocolite, psoriasis, intestin irritable, constipation',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('rch'),'remission').includes('montelukast_rch')&&m('psoriasis').guerison.some(g=>g.id==='peau_blanchie_bimekizumab'));
 assert.ok(m('intestin_irritable').substances.some(s=>s.id==='melatonine_sii')&&m('constipation').guerison.some(g=>g.id==='h_constipation_flore'));
});

test('Lot 42 : CBP, mucoviscidose, SOPK, ostéoporose',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('cbp'),'debut').includes('fenofibrate_debut')&&m('mucoviscidose').substances.some(s=>s.id==='dha_mucoviscidose'));
 assert.ok(m('sopk').guerison.some(g=>g.id==='cycles_regulier_multimodal')&&m('osteoporose').substances.some(s=>s.id==='zol_10ans'));
});

test('Lot 43 : DMLA, infection urinaire, mycose des ongles, acné',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('dmla').substances.some(s=>s.id==='avacincaptad')&&m('infection_urinaire').substances.some(s=>s.id==='mannose_vs_antibio'));
 assert.ok(m('mycose_ongles').guerison.some(g=>g.id==='ongle_gueri_laser_pdt')&&m('acne').guerison.some(g=>g.id==='acne_80pct'));
});

test('Lot 44 : otite, goutte, rein drépanocytaire, cancer de l’estomac',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('otite'),'sereuse').includes('autoinflation')&&m('goutte').guerison.some(g=>g.id==='remission_goutte_cible'));
 assert.equal(m('rein_drepanocytaire').substances.find(s=>s.id==='hydroxyuree_albuminurie_ma').rr,0.42);
 assert.ok(ids(m('cancer_estomac'),'avance').includes('paclitaxel_intraperitoneal'));
});

test('Lot 45 : neuropathie diabétique, cœliaque, BPCO, HTAP',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('neuropathie_diabetique').guerison.some(g=>g.id==='scs_sensibilite')&&m('coeliaque').substances.some(s=>s.id==='budesonide_coeliaque'));
 assert.ok(ids(m('bpco'),'moderee').includes('aerobie_bpco')&&m('htap').substances.some(s=>s.id==='ralinepag'));
});

test('Lot 46 : Duchenne, tuberculose résistante, rhume, gale, asthme, alopécie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('duchenne').substances.some(s=>s.id==='eplerenone_dmd')&&m('tuberculose_mr').substances.some(s=>s.id==='stream2_oral'));
 assert.ok(m('gale').substances.some(s=>s.id==='permethrine_vs_ivermectine_bmj')&&m('asthme').guerison.some(g=>g.id==='remission_trilogie'));
 assert.ok(ids(m('alopecie'),'chimiotherapie').includes('casque_refrigerant')&&m('rhume').substances.some(s=>s.id==='bencycloquidium'));
});

test('Lot 47 : HSF, néphrite lupique, Crohn, diverticulite',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(ids(m('hsf'),'resistante').includes('coq10_srns')&&ids(m('nephrite_lupique'),'entretien').includes('dapagliflozine_ln'));
 assert.ok(m('crohn').guerison.some(g=>g.id==='remission_sans_medicament_enfant')&&m('diverticulite').substances.some(s=>s.id==='resection_sigmoide'));
});

test('Lot 48 : épilepsie, eczéma, hémorroïdes, hépatite D',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('epilepsie').substances.some(s=>s.id==='cenobamate')&&m('eczema').substances.some(s=>s.id==='rocatinlimab'));
 assert.ok(m('hemorroides').substances.some(s=>s.id==='polidocanol_mousse')&&m('hepatite_d').guerison.some(g=>g.id==='h_hdv_double'));
});

test('Lot 49 : anémie, angine, conjonctivite, herpès, verrues, varices, ulcère, pied d\'athlète',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['anemie_fer','fer_quotidien_enfant'],['angine','acupuncture_gorge'],['conjonctivite','dexamethasone_conj'],['herpes_labial','propolis_gh2002'],['verrues','ror_intralesionnel'],['varices','chiva'],['ulcere','tetracycline_semi_hp'],['pied_athlete','naftifine']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lot 50 : hépatite C, mélanome, leucémies, lymphome, polyarthrite, vitiligo, hémophilie, paludisme',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['hepatite_c','aad_aigu_8sem'],['melanome','mrna4157_pembro'],['leucemies','hma_entretien'],['lymphome','autogreffe_ptcl'],['polyarthrite','jak_mtx'],['vitiligo','vitd_uvb'],['hemophilie','kine_hemophilie'],['paludisme','ivermectine_masse']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lot 51 : typhoïde, grippe, myopie, migraine, fibromes, lupus, thalassémie, endométriose',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['typhoide','tcv_efficacite'],['grippe','vaccin_greffes'],['myopie','ortho_atropine'],['migraine','melatonine_migraine'],['fibromes','myomectomie_coelio'],['lupus','vitd_lupus'],['thalassemie','crispr_bcl11a'],['endometriose','selenium_endo']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lot 52 : glaucome, insomnie, dépression, lombalgie, col, pancréas, SEP, cataracte',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['glaucome','ahmed_clearpath'],['insomnie','melatonine_horaire'],['depression','musculation_depression'],['lombalgie','baduanjin'],['cancer_col','autoprelevement_hpv'],['cancer_pancreas','neoadjuvant_gs'],['sep','ahsct_vs_alemtuzumab'],['cataracte','ciclosporine_postop']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lot 53 : hépatite B, myélome, IgA, SLA, cancers rares, arthrose, foie, cirrhose',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['hepatite_b','na_pegifn'],['myelome','belantamab_bvd'],['nephropathie_iga','iga_nma_remission'],['sla','tdcs_sla'],['cancers_rares','mohs_dfsp'],['arthrose','ucmsc_genou'],['cancer_foie','vitk2_chc'],['cirrhose','probio_cirrhose']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lot 54 : insuffisance rénale chronique approfondie (dialyse, anémie, intestin, potassium)',()=>{
 const m=registre.maladies.find(x=>x.id==='mrc');
 for(const s of ['hemoadsorption','exercice_pendant_dialyse','daprodustat','amidon_resistant','szc_raasi','statines_mrc']) assert.ok(m.substances.some(x=>x.id===s),s);
 assert.ok(m.guerison.some(g=>g.id==='h_mrc_intestin_toxines'));
});

test('Lot 55 : fibrose, VIH, glioblastome, polykystose, DT1, insuffisance cardiaque, MASH, Parkinson',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['fibrose_pulmonaire','cyclophosphamide_exacerbation'],['vih','bnab_longue_duree'],['glioblastome','radio_ultra_hypo'],['polykystose','nephrectomie_simultanee'],['dt1','liraglutide_dt1'],['insuffisance_cardiaque','digoxine_faible'],['mash','hiit_foie'],['parkinson','corps_esprit_parkinson']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lot 56 : prostate, HTA, drépanocytose, Alzheimer, côlon, poumon, sein, DT2',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['cancer_prostate','darolutamide_docetaxel'],['hta','aerobie_muscu_ta'],['drepanocytose','greffe_moelle_drepano'],['alzheimer','exercice_alz'],['cancer_colorectal','probio_chirurgie_ccr'],['cancer_poumon','alectinib_alk'],['cancer_sein','exercice_sein_meta'],['dt2','insuline_intensive_met_pio']])
  assert.ok(m(d).substances.some(x=>x.id===s),d);
});

test('Lots 57-58 : deuxième passage — guérisons (CAR-T lupus, pancréas MSI-H) et pistes nouvelles (NLRP3, térazosine, chlorpromazine)',async()=>{
 const {pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('lupus').guerison.some(g=>g.id==='lupus_ccart_6ans'));
 assert.ok(m('cancer_pancreas').guerison.some(g=>g.id==='pancreas_msi_rc'));
 for(const [d,p] of [['lupus','p_dapansutrile_nephrite'],['sla','p_dapansutrile_sla'],['glioblastome','p_cpz_mebendazole_tmz'],['huntington','p_terazosine_hd'],['dmla','p_dapansutrile_dmla'],['psoriasis','p_dapansutrile_pso']]){
  const h=pourPistes(m(d),[],'').pistes.find(x=>x.id===p);assert.ok(h,p);
  assert.match(h.formulation,/pourrait éventuellement/);assert.match(h.recherche,/Aucune étude/);
  for(const s of [h.source,h.source2])assert.match(registre.sources[s].url,/^https:\/\/doi\.org\//);
 }
});

test('Lot 59 : guérisons rapportées (Crohn, rectocolite, pelade, HTAP) et pistes NLRP3 (HTAP, drépanocytose)',async()=>{
 const {pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,g] of [['crohn','crohn_hsct_4ans'],['alopecie','pelade_nutrition_gueri'],['htap','htap_portopulmonaire_gueri']]) assert.ok(m(d).guerison.some(x=>x.id===g),g);
 assert.ok(m('rch').substances.some(s=>s.id==='ceto_rch_cas'));
 for(const [d,p] of [['htap','p_dapansutrile_htap'],['drepanocytose','p_dapansutrile_drepano']]) assert.ok(pourPistes(m(d),[],'').pistes.some(x=>x.id===p),p);
});

test('Lot 60 : guérisons rapportées (mélanome, col, prostate, MALT, ORL, poumon, DT1, épilepsie, SOPK)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,g] of [['melanome','melanome_gui_5ans'],['cancer_col','col_tislelizumab_5ans'],['cancer_prostate','prostate_curie_gueri'],['lymphome','malt_hp_neg_gueri'],['cancer_orl','orl_pembro_rc'],['cancer_poumon','poumon_bev_iode_rc'],['dt1','dt1_sitagliptine_6ans'],['epilepsie','epilepsie_cbd_sans_crise'],['sopk','sopk_sleeve_resolu']]) assert.ok(m(d).guerison.some(x=>x.id===g),g);
});

test('Lot 61 : pistes nouvelles jamais testées (sulforaphane, spermidine, urolithine, losartan, dapansutrile, satralizumab, mirabégron)',async()=>{
 const {pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,p] of [['thalassemie','p_sulforaphane_thal'],['polykystose','p_spermidine_pkd'],['neuropathie_diabetique','p_urolithine_neuropathie'],['fibromes','p_losartan_fibromes'],['duchenne','p_dapansutrile_dmd'],['nephropathie_iga','p_satralizumab_iga'],['sopk','p_mirabegron_sopk']]){
  const h=pourPistes(m(d),[],'').pistes.find(x=>x.id===p);assert.ok(h,p);
  assert.match(h.formulation,/pourrait éventuellement/);assert.match(h.recherche,/Aucune étude/);
  for(const s of [h.source,h.source2])assert.match(registre.sources[s].url,/^https:\/\/doi\.org\//);
 }
});

test('Lot 62 : pistes NLRP3 jamais testées dans 9 maladies (acné, épilepsie, os, endométriose, mucoviscidose, disque, HTA, BPCO, dépression)',async()=>{
 const {pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,p] of [['acne','p_dapansutrile_acne'],['epilepsie','p_dapansutrile_epilepsie'],['osteoporose','p_dapansutrile_os'],['endometriose','p_dapansutrile_endo'],['mucoviscidose','p_dapansutrile_cf'],['hernie_discale','p_dapansutrile_disque'],['hta','p_dapansutrile_hta'],['bpco','p_dapansutrile_bpco'],['depression','p_dapansutrile_depression']]){
  const h=pourPistes(m(d),[],'').pistes.find(x=>x.id===p);assert.ok(h,p);assert.match(h.recherche,/Aucune étude/);
 }
});

test('Lot 63 : guérisons rapportées (ovaire, estomac) et études ajoutées (migraine, intestin irritable, vitiligo)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('cancer_ovaire').guerison.some(g=>g.id==='ovaire_olaparib_45mois'));
 assert.ok(m('cancer_estomac').guerison.some(g=>g.id==='estomac_nivo_6ans'));
 assert.ok(m('migraine').substances.some(s=>s.id==='fermeture_fop'));
});

test('Lot 64 : chaque maladie a au moins une proposition propre (combinaison ou piste)',()=>{
 for(const m of registre.maladies) assert.ok((m.pistes||[]).length||(m.guerison||[]).some(g=>g.type==='hypothese'),m.id);
});

test('Lot 66 : études humaines repérées par les matrices de repositionnement (22 fiches)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['bpco','nr_bpco'],['rch','niclosamide_lavement'],['hsf','pirfenidone_hsf'],['melanome','montelukast_uveal'],['cirrhose','bempedoique_cirrhose'],['cancer_orl','sartans_nasopharynx']]) assert.ok(m(d).substances.some(x=>x.id===s),s);
});

test('Lot 67 : 60 études de laboratoire (repositionnement) classées « préclinique » avec précaution',()=>{
 const pre=registre.maladies.flatMap(m=>m.substances.filter(s=>/^pm\d+$/.test(s.source)&&s.force==='preclinique'));
 assert.ok(pre.length>=60);
 for(const s of pre){assert.ok(s.prudence.length>40);}
});

test('Lot 68 : pistes baricitinib (cœliaque réfractaire), dapansutrile (myélodysplasie) ; fénofibrate défavorable dans la tuberculose',async()=>{
 const {pourPistes}=await import('../src/maladies.mjs');
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(pourPistes(m('coeliaque'),[],'').pistes.some(p=>p.id==='p_baricitinib_coeliaque_refractaire'));
 assert.ok(pourPistes(m('leucemies'),[],'').pistes.some(p=>p.id==='p_dapansutrile_smd'));
 assert.ok(m('tuberculose_mr').substances.some(s=>s.id==='fenofibrate_tb'));
});

test('Lot 69 : fénofibrate (rectocolite), glycine-tryptophane (goutte), clémastine (rhume), baricitinib (CBP) + 12 études de laboratoire',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['rch','fenofibrate_rch'],['goutte','glycine_tryptophane'],['rhume','clemastine_rhume'],['cbp','baricitinib_cbp_cas'],['sep','senolytique_myeline']]) assert.ok(m(d).substances.some(x=>x.id===s),s);
});

test('Lot 70 : fibromes approfondis (16 traitements testés, 3 guérisons, 2 combinaisons, 5 pistes)',()=>{
 const m=registre.maladies.find(x=>x.id==='fibromes');
 for(const s of ['linzagolix','ulipristal','asoprisnil','vitd_egcg_b6','radiofrequence_sonata','metformine_fibromes']) assert.ok(m.substances.some(x=>x.id===s),s);
 assert.match(m.substances.find(x=>x.id==='ulipristal').prudence,/suspendue/);
 assert.ok(m.guerison.filter(g=>g.type==='obtenue').length>=4);
 assert.ok(m.pistes.length>=6);
});

test('Lot 71 : foie approfondi (cirrhose et stéatohépatite)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const s of ['efruxifermin_cirrhose','cafe_cirrhose','bcaa_cirrhose','statines_cirrhose']) assert.ok(m('cirrhose').substances.some(x=>x.id===s),s);
 for(const s of ['efruxifermin_mash','survodutide','dapagliflozine_mash']) assert.ok(m('mash').substances.some(x=>x.id===s),s);
 assert.ok(m('cirrhose').pistes.some(p=>p.id==='p_bimagrumab_cirrhose'));
});

test('Lot 72 : insuffisance cardiaque approfondie (13 traitements testés, récupération, schéma pour patients noirs)',()=>{
 const m=registre.maladies.find(x=>x.id==='insuffisance_cardiaque');
 for(const s of ['betabloquant_ic','iec_ic','hydralazine_isosorbide','titration_rapide','tafamidis']) assert.ok(m.substances.some(x=>x.id===s),s);
 assert.ok(m.guerison.some(g=>g.id==='h_ic_afrique'));
});

test('Lot 73 : poumons (tréprostinil inhalé, mépolizumab, valves, ventilation à domicile)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('fibrose_pulmonaire').substances.some(x=>x.id==='treprostinil_fpi'));
 for(const s of ['mepolizumab_bpco','valves_bronchiques','vni_domicile']) assert.ok(m('bpco').substances.some(x=>x.id===s),s);
});

test('Lot 74 : café intégré dans les maladies (prévention, traitement et risques)',()=>{
 const avec=registre.maladies.filter(m=>m.substances.some(s=>s.id.startsWith('cafe')));
 assert.ok(avec.length>=40, String(avec.length));
 for(const d of ['mrc','dt2','parkinson','constipation','anemie_fer','insomnie']) assert.ok(registre.maladies.find(m=>m.id===d).substances.some(s=>s.id==='cafe_'+d),d);
});

test('Lot 75 : rein, diabète, hypertension (essais récents)',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 for(const [d,s] of [['mrc','hemodiafiltration'],['mrc','fer_iv_proactif'],['dt2','orforglipron_dt2'],['hta','baxdrostat'],['hta','prise_soir_hta']]) assert.ok(m(d).substances.some(x=>x.id===s),s);
 assert.ok(m('mrc').pistes.some(p=>p.id==='p_dapansutrile_mrc'));
});

test('Lots 76-77 : fibromes complétés et 28 essais majeurs en cancérologie',()=>{
 const m=id=>registre.maladies.find(x=>x.id===id);
 assert.ok(m('fibromes').substances.some(s=>s.id==='relugolix_2ans'));
 assert.ok(m('fibromes').guerison.some(g=>g.id==='fib_emmy_10ans'));
 for(const [d,s] of [['cancer_sein','sacituzumab_tnbc'],['cancer_colorectal','exercice_challenge'],['cancer_poumon','lorlatinib_crown'],['cancer_col','chimio_induction_col'],['leucemies','blinatumomab_lal']]) assert.ok(m(d).substances.some(x=>x.id===s),s);
});

test('Fiches nouvelles (série 1) : 19 infections fréquentes avec traitements classiques et naturels',()=>{
 const ids=['pneumonie','meningite','cholera','bilharziose','amibiase','giardiase','ascaridiose','teigne','mycose_vaginale','vaginose','chlamydia','gonorrhee','syphilis','rougeole','varicelle','zona','covid','sinusite','bronchite'];
 for(const id of ids){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);for(const s of m.substances)assert.ok(registre.sources[s.source]?.url.startsWith('https://doi.org/'),id+' '+s.id);}
});

test('Fiches nouvelles (série 2) : 15 affections courantes',()=>{
 for(const id of ['poux','impetigo','furoncle','cellulite_peau','pyelonephrite','coqueluche','laryngite','bronchiolite','otite_externe','carie','intoxication_alimentaire','deshydratation','carence_b12','hepatite_a','gingivite']){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);}
});

test('Fiches nouvelles (série 3) : cœur et vaisseaux',()=>{
 for(const id of ['infarctus','angor','avc','hemorragie_meningee','fibrillation','embolie','phlebite','arterite','hypotension','pericardite','raynaud','ulcere_jambe']){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);}
});

test('Fiches nouvelles (série 4) : nerfs, santé mentale, ménopause',()=>{
 for(const id of ['nevralgie_trijumeau','cephalee_tension','algie_vasculaire','canal_carpien','paralysie_faciale','vertige_positionnel','jambes_sans_repos','myasthenie','guillain_barre','anxiete','panique','bipolaire','schizophrenie','menopause','meniere']){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);}
});

test('Fiches nouvelles (série 5) : thyroïde et digestif',()=>{
 for(const id of ['hypothyroidie','hyperthyroidie','gastrite','calculs_biliaires','pancreatite','fissure_anale','hernie_inguinale','appendicite']){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);}
});

test('Fiches nouvelles (série 6) : urinaire, gynécologie, articulations',()=>{
 for(const id of ['calculs_renaux','hbp','incontinence','ira','spm','kyste_ovaire','apnee_sommeil','pneumothorax','prostatite','herpes_genital','tendinite_epaule','epicondylite','fibromyalgie','spondylarthrite','fasciite_plantaire']){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);}
});

test('Fiches nouvelles (série 7) : peau, yeux, bouche, avec substances naturelles',()=>{
 const nat=['tea_tree_shampooing','miel_seb','tea_tree_pied','vitamine_d_urticaire','vitamine_b12_aphtes','curcumine_gel_aphtes','probiotiques_bouche','lactobacilles_mastite','acide_azelaique_rosacee'];
 for(const id of ['rosacee','dermite_seborrheique','pityriasis_versicolor','mycose_peau','hyperhidrose','urticaire_chronique','secheresse_oculaire','retinopathie','aphtose','muguet','coup_chaleur','mastite']){const m=registre.maladies.find(x=>x.id===id);assert.ok(m&&m.substances.length,id);}
 const tout=registre.maladies.flatMap(m=>m.substances.map(s=>s.id));for(const n of nat)assert.ok(tout.includes(n),n);
});
