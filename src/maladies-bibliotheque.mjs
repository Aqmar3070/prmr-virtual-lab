// Onglet « Bibliothèque » de la vue Maladies : toutes les études collectées automatiquement
// (PubMed et ClinicalTrials.gov) par scripts/collecte_essais.py, fichier research-data/essais/<id>.json.gz.
// Titres et conclusions sont affichés tels que publiés (anglais le plus souvent), sans reformulation.
const el=(tag,cls,texte)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(texte!==undefined)n.textContent=texte;return n;};
const cache=new Map();
export const TYPES_BIBLIO={m:"Méta-analyse ou revue systématique",r:"Essai randomisé",e:"Essai clinique",c:"Cas de rémission ou de guérison",ct:"Essai enregistré (ClinicalTrials.gov)"};
const COURT_B={m:"Méta-analyse",r:"Randomisé",e:"Essai",c:"Cas",ct:"Enregistré"};
const STATUT_CT={COMPLETED:"terminé",RECRUITING:"recrute",NOT_YET_RECRUITING:"pas encore ouvert",ACTIVE_NOT_RECRUITING:"en cours, ne recrute plus",TERMINATED:"arrêté",WITHDRAWN:"retiré",SUSPENDED:"suspendu",ENROLLING_BY_INVITATION:"sur invitation",UNKNOWN:"statut inconnu"};

export async function chargerBibliotheque(id){
 if(cache.has(id))return cache.get(id);
 const p=(async()=>{
  const res=await fetch("./research-data/essais/"+id+".json.gz");
  if(!res.ok)return null;
  const octets=new Uint8Array(await res.arrayBuffer());
  const texte=octets[0]===31?await new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream("gzip"))).text():new TextDecoder().decode(octets);
  return JSON.parse(texte);
 })().catch(()=>null);
 cache.set(id,p);return p;
}

// Normalise PubMed et ClinicalTrials.gov en une seule liste.
export function entreesBibliotheque(d){
 if(!d)return [];
 const pub=d.pubmed.map(([pmid,doi,annee,type,revue,titre,conclusion,retire])=>({cle:"pm"+pmid,type,annee,titre,conclusion,revue,retire:!!retire,pmid,doi}));
 const ct=d.ct.map(([nct,titre,statut,phase,annee,interventions,resultats,effectif])=>({cle:nct,type:"ct",annee,titre,statut,phase,interventions,resultats:!!resultats,effectif,nct}));
 return [...pub,...ct];
}
export function filtrerBibliotheque(liste,{type="",texte="",resultats=false}={}){
 const mots=texte.toLowerCase().split(/\s+/).filter(Boolean);
 return liste.filter(e=>(!type||e.type===type)&&(!resultats||e.type!=="ct"||e.resultats)&&mots.every(m=>((e.titre||"")+" "+(e.conclusion||"")+" "+(e.interventions||"")).toLowerCase().includes(m)));
}

const etat={type:"",texte:"",resultats:false,n:60};
export async function rendreBibliotheque(zone,maladie){
 zone.append(el("p","mx-etiq","Chargement de toutes les études collectées…"));
 const d=await chargerBibliotheque(maladie.id);
 zone.replaceChildren();
 if(!d){zone.append(el("p","mx-etiq","Bibliothèque pas encore collectée pour cette maladie."));return;}
 const tout=entreesBibliotheque(d);
 const compte={};for(const e of tout)compte[e.type]=(compte[e.type]||0)+1;
 const tete=el("div","mx-biblio-tete");
 tete.append(el("p","mx-etiq","Collecte automatique du "+d.date.split("-").reverse().join("/")+" · "+tout.length.toLocaleString("fr-FR")+" études : PubMed (essais, méta-analyses, cas de rémission) et ClinicalTrials.gov. Titres et conclusions des auteurs reproduits tels que publiés, non relus un par un : ce ne sont pas des fiches vérifiées."));
 const recherche=el("input");recherche.type="search";recherche.placeholder="Chercher (ex. : curcumin, metformin, diet)";recherche.value=etat.texte;recherche.setAttribute("aria-label","Chercher dans la bibliothèque");
 const choix=el("select");choix.setAttribute("aria-label","Type d’étude");
 choix.append(new Option("Tous les types · "+tout.length.toLocaleString("fr-FR"),""));
 for(const [k,v] of Object.entries(TYPES_BIBLIO))if(compte[k])choix.append(new Option(v+" · "+compte[k].toLocaleString("fr-FR"),k));
 choix.value=etat.type;
 const res=el("label","mx-biblio-res");const cb=el("input");cb.type="checkbox";cb.checked=etat.resultats;res.append(cb," Essais enregistrés avec résultats");
 tete.append(recherche,choix,res);zone.append(tete);
 const pa=await chargerPistesAuto(maladie.id);
 if(pa?.deja_testes?.length){
  const STADE={APPROVAL:"autorisé dans cette maladie",PHASE_4:"phase 4",PHASE_3:"phase 3",PHASE_2_3:"phase 2-3",PHASE_2:"phase 2",PHASE_1_2:"phase 1-2",PHASE_1:"phase 1",EARLY_PHASE_1:"phase 1 précoce"};
  const dt=el("details","mx-statut mx-deja");dt.append(el("summary","","Médicaments déjà essayés chez l’humain dans cette maladie · "+pa.deja_testes.length));
  dt.append(el("p","mx-etiq","Open Targets (essais cliniques et autorisations), stade le plus avancé atteint. Mécanisme : texte ChEMBL d’origine."));
  const ul=el("ul","mx-deja-liste");
  for(const x of pa.deja_testes){const li=el("li");const a=el("a","",x.nom.charAt(0)+x.nom.slice(1).toLowerCase());a.href="https://www.ebi.ac.uk/chembl/explore/compound/"+x.chembl;a.target="_blank";a.rel="noopener";li.append(a," · "+(STADE[x.stade]||x.stade.toLowerCase())+(x.mecanisme?" · "+x.mecanisme:""));ul.append(li);}
  dt.append(ul);zone.append(dt);
 }
 const liste=el("div","mx-biblio-liste");zone.append(liste);
 const dessiner=()=>{
  liste.replaceChildren();
  const f=filtrerBibliotheque(tout,etat);
  liste.append(el("p","mx-etiq",f.length.toLocaleString("fr-FR")+" étude"+(f.length>1?"s":"")+" · de la plus récente à la plus ancienne"));
  for(const e of f.slice(0,etat.n))liste.append(ligneBiblio(e));
  if(f.length>etat.n){const b=el("button","mx-biblio-plus","Afficher 100 de plus ("+(f.length-etat.n).toLocaleString("fr-FR")+" restantes)");b.type="button";b.onclick=()=>{etat.n+=100;dessiner();};liste.append(b);}
 };
 let minuterie;recherche.oninput=()=>{clearTimeout(minuterie);minuterie=setTimeout(()=>{etat.texte=recherche.value;etat.n=60;dessiner();},200);};
 choix.onchange=()=>{etat.type=choix.value;etat.n=60;dessiner();};
 cb.onchange=()=>{etat.resultats=cb.checked;etat.n=60;dessiner();};
 dessiner();
}

function lienExterne(texte,url){const a=el("a","",texte);a.href=url;a.target="_blank";a.rel="noopener";return a;}
function ligneBiblio(e){
 const d=el("details","mx-ligne-d mx-biblio");d.dataset.type=e.type;
 const s=el("summary","");s.append(el("span","",(e.annee?e.annee+" · ":"")+e.titre),el("b","",e.retire?"Rétracté":COURT_B[e.type]));d.append(s);
 if(e.retire)d.append(el("p","mx-avis","Publication rétractée : ne pas utiliser ses résultats."));
 if(e.type==="ct"){
  d.append(el("p","mx-resume","Statut : "+(STATUT_CT[e.statut]||e.statut.toLowerCase())+(e.phase&&e.phase!=="NA"?" · "+e.phase.replace(/PHASE/g,"phase ").replace("/"," / ").toLowerCase():"")+(e.effectif?" · "+e.effectif.toLocaleString("fr-FR")+" participants prévus ou inclus":"")+(e.resultats?" · résultats déposés":"")));
  if(e.interventions)d.append(el("p","mx-etiq","Interventions : "+e.interventions));
  const p=el("p","mx-sources");p.append(lienExterne("ClinicalTrials.gov "+e.nct,"https://clinicaltrials.gov/study/"+e.nct));d.append(p);
 }else{
  if(e.conclusion){d.append(el("p","mx-etiq","Conclusion des auteurs (texte original) :"));const q=el("blockquote","mx-biblio-conclusion",e.conclusion);q.lang="en";d.append(q);}
  const p=el("p","mx-sources");p.append(el("span","",e.revue+" · "));
  p.append(lienExterne("PubMed "+e.pmid,"https://pubmed.ncbi.nlm.nih.gov/"+e.pmid+"/"));
  if(e.doi){p.append(" · ");p.append(lienExterne("DOI","https://doi.org/"+e.doi));}
  d.append(p);
 }
 return d;
}

// ---- Pistes automatiques : médicaments autorisés agissant sur une cible de la maladie, jamais étudiés pour elle ----
// Fichier produit par scripts/pistes_auto.py (Open Targets, ChEMBL, Europe PMC).
const cacheP=new Map();
async function chargerGz(url){
 const res=await fetch(url);if(!res.ok)return null;
 const octets=new Uint8Array(await res.arrayBuffer());
 const t=octets[0]===31?await new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream("gzip"))).text():new TextDecoder().decode(octets);
 return JSON.parse(t);
}
export function chargerPistesAuto(id){if(!cacheP.has(id))cacheP.set(id,chargerGz("./research-data/pistes-auto/"+id+".json.gz").catch(()=>null));return cacheP.get(id);}
const ACTION={INHIBITOR:"inhibiteur",ANTAGONIST:"antagoniste",AGONIST:"agoniste",ACTIVATOR:"activateur",BLOCKER:"bloqueur",MODULATOR:"modulateur","POSITIVE ALLOSTERIC MODULATOR":"modulateur positif","NEGATIVE ALLOSTERIC MODULATOR":"modulateur négatif","PARTIAL AGONIST":"agoniste partiel","INVERSE AGONIST":"agoniste inverse",OPENER:"ouvreur",RELEASING_AGENT:"libérateur","RELEASING AGENT":"libérateur",BINDING_AGENT:"se lie à","BINDING AGENT":"se lie à",STABILISER:"stabilisant",DEGRADER:"dégradeur","CROSS-LINKING AGENT":"agent de liaison",HYDROLYTIC_ENZYME:"enzyme",SUBSTRATE:"substrat",OTHER:"autre",EXOGENOUS_PROTEIN:"protéine apportée","EXOGENOUS PROTEIN":"protéine apportée",VACCINE_ANTIGEN:"antigène vaccinal"};
export async function rendrePistesAuto(zone,maladie){
 const bloc=el("div","mx-pistes-auto");zone.append(bloc);
 const d=await chargerPistesAuto(maladie.id);
 if(!d||!d.pistes.length)return;
 const jamais=d.pistes.filter(p=>p.publications===0),peu=d.pistes.filter(p=>p.publications>0);
 const nouveaux=jamais.filter(p=>!p.classe_essayee),memeClasse=jamais.filter(p=>p.classe_essayee);
 bloc.append(el("h3","mx-niveau","Pistes générées automatiquement · médicaments déjà autorisés"));
 bloc.append(el("p","mx-etiq","Moteur PRMR du "+d.date.split("-").reverse().join("/")+" : "+d.medicaments_examines+" médicaments autorisés agissent sur les "+"cibles biologiques les plus associées à « "+d.maladie_ot.nom+" » (Open Targets, ChEMBL). "+jamais.length+" n’ont jamais été étudiés dans cette maladie, "+peu.length+" l’ont été au plus 5 fois (PubMed). "+d.limites));
 for(const [titre,liste] of [["Jamais étudiés · mécanisme jamais essayé dans cette maladie",nouveaux],["Jamais étudiés · même mécanisme qu’un médicament déjà essayé",memeClasse],["À peine explorés (1 à 5 publications)",peu]]){
  if(!liste.length)continue;
  const g=el("details","mx-statut");g.open=liste===nouveaux;g.append(el("summary","",titre+" · "+liste.length));bloc.append(g);
  let n=40;const corps=el("div");g.append(corps);
  const dessiner=()=>{corps.replaceChildren();for(const p of liste.slice(0,n))corps.append(cartePisteAuto(p,d));
   if(liste.length>n){const b=el("button","mx-biblio-plus","Afficher 100 de plus ("+(liste.length-n)+" restantes)");b.type="button";b.onclick=()=>{n+=100;dessiner();};corps.append(b);}};
  dessiner();
 }
}
function cartePisteAuto(p,d){
 const x=el("details","mx-ligne-d mx-hypothese mx-piste-auto");
 const s=el("summary","");const nom=p.nom.charAt(0)+p.nom.slice(1).toLowerCase();
 s.append(el("span","",nom+" → "+p.cibles.map(c=>c.symbole).join(", ")),el("b","",p.publications?p.publications+" publ.":"Jamais"));x.append(s);
 x.append(el("p","mx-formulation",nom+" agit sur "+p.cibles.map(c=>c.symbole).join(", ")+", cible"+(p.cibles.length>1?"s":"")+" associée"+(p.cibles.length>1?"s":"")+" à la maladie : il pourrait éventuellement y avoir un effet, dans un sens à déterminer."));
 for(const c of p.cibles){
  x.append(el("p","mx-etiq","Cible "+c.symbole+" ("+c.nom+") · score d’association Open Targets "+String(c.score).replace(".",",")+" · preuves : "+(c.preuves.join(", ")||"non détaillées")));
  x.append(el("p","mx-etiq","Mécanisme ChEMBL (texte original) : "+c.mecanisme+" · "+(ACTION[c.action]||c.action?.toLowerCase()||"")+(c.sens_connu?" · "+c.sens_connu:"")));
 }
 if(p.encadre_noir)x.append(el("p","mx-avis","Avertissement encadré (boîte noire) de la FDA : "+p.encadre_noir.join(", ")+"."));
 if(p.classe_essayee)x.append(el("p","mx-etiq","Même mécanisme que "+p.classe_essayee.map(n=>n.charAt(0)+n.slice(1).toLowerCase()).join(", ")+", déjà essayé"+(p.classe_essayee.length>1?"s":"")+" dans cette maladie."));
 x.append(el("p","mx-etiq",(p.publications?p.publications+" publication(s)":"Aucune publication")+" trouvée(s) dans PubMed associant le médicament et la maladie · piste non relue, pas une preuve d’efficacité ni de sécurité"));
 const l=el("p","mx-sources");
 const a=(t,u)=>{const e=el("a","",t);e.href=u;e.target="_blank";e.rel="noopener";return e;};
 l.append(a("ChEMBL "+p.chembl,"https://www.ebi.ac.uk/chembl/explore/compound/"+p.chembl)," · ",a("Association Open Targets","https://platform.opentargets.org/evidence/"+p.cibles[0].ensembl+"/"+d.maladie_ot.id)," · ",a("Vérifier dans PubMed","https://pubmed.ncbi.nlm.nih.gov/?term="+encodeURIComponent(p.requete)));
 x.append(l);
 return x;
}
