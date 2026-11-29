import {peindre} from "./atlas-rendu.mjs?v=4adf68de8a";

const byId = id => document.getElementById(id);
const node = (tag,text) => Object.assign(document.createElement(tag),{textContent:text ?? ""});
const norm = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const sources = new Map();
let request, renderer;
const base = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/";
const aliases = {
 "bicarbonate de sodium":"sodium bicarbonate", "aspirine":"aspirin", "aspirine a faible dose":"aspirin",
 "metformine":"metformin","finerenone":"finerenone","mebendazole":"mebendazole","sitagliptine":"sitagliptin",
 "artesunate":"artesunate","hydroxyuree":"hydroxyurea","vitamine c":"ascorbic acid","vitamine d3":"cholecalciferol",
 "berberine":"berberine","curcumine":"curcumin","melatonine":"melatonin","verapamil":"verapamil",
 "cholecalciferol":"cholecalciferol","levamisole":"levamisole","empagliflozine":"empagliflozin","canagliflozine":"canagliflozin",
 "spironolactone":"spironolactone","deferiprone":"deferiprone","nicotinamide":"nicotinamide",
 "fenbendazole":"fenbendazole","coenzyme q10":"ubiquinone-10","l-glutamine":"L-glutamine","d-mannose":"D-mannose",
 "acide alpha-lipoique":"alpha-lipoic acid","n-acetylcysteine":"acetylcysteine","resveratrol":"resveratrol",
 "capsaicine":"capsaicin","cimetidine":"cimetidine","donepezil":"donepezil","clemastine":"clemastine","valaciclovir":"valacyclovir"
};
const symbols = "X H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split(" ");

async function json(url,signal) {
 const response=await fetch(url,{signal});
 if(!response.ok) throw Error(String(response.status));
 return response.json();
}
function external(url,label) {
 const a=node("a",label); a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;
}
function control(label,action) {
 const b=node("button",label);b.type="button";b.onclick=action;byId("mo-outils").append(b);return b;
}
function fieldList(rows) {
 const dl=node("dl");
 for(const [key,value] of rows) if(value!=null && value!=="") dl.append(node("dt",key),node("dd",value));
 return dl;
}
function conformer(compound) {
 const coords=compound.coords?.find(item=>item.conformers?.some(c=>Array.isArray(c.z)));
 const shape=coords?.conformers.find(c=>Array.isArray(c.z));
 if(!shape) return null;
 const atomIDs=compound.atoms.aid, coordIndex=new Map(coords.aid.map((id,i)=>[id,i]));
 const index=new Map(atomIDs.map((id,i)=>[id,i]));
 const p=atomIDs.map(id=>{const i=coordIndex.get(id);return [shape.x[i],shape.y[i],shape.z[i]]});
 if(!p.every(x=>x.every(Number.isFinite))) return null;
 return {a:compound.atoms.element.map(z=>symbols[z]),p,b:(compound.bonds?.aid1||[]).map((id,i)=>[index.get(id),index.get(compound.bonds.aid2[i]),compound.bonds.order[i]])};
}
function moleculeView(model) {
 const canvas=node("canvas");canvas.tabIndex=0;canvas.setAttribute("aria-label","Structure moléculaire. Glisser pour tourner, flèches pour orienter.");
 byId("mo-scene").replaceChildren(canvas);
 let spin=!matchMedia("(prefers-reduced-motion:reduce)").matches,zoom=1;
 let angle=.3,pitch=-.2,surface=false,raf,last=0,drag=null;
 function paint(time){
  const dpr=Math.min(devicePixelRatio,2),w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  if(spin && !drag)angle+=Math.min(60,time-last)*.00032;
  last=time;peindre(canvas,model,angle,pitch,surface);
 }
 function loop(t){if(t-last>=32 && canvas.offsetWidth)paint(t);raf=requestAnimationFrame(loop)}
 raf=requestAnimationFrame(loop);
 renderer={setAutoRotate(value){spin=value},reset(){angle=.3;pitch=-.2},rotate(x,y){angle+=x;pitch+=y},destroy(){cancelAnimationFrame(raf)}};
 canvas.style.touchAction="none";
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(drag){renderer.rotate((e.clientX-drag[0])*.01,(e.clientY-drag[1])*.01);drag=[e.clientX,e.clientY]}};
 canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
 const rotate=control("Rotation",()=>{spin=!spin;renderer.setAutoRotate(spin);rotate.setAttribute("aria-pressed",String(spin))});
 rotate.setAttribute("aria-pressed",String(spin));
 function scale(k){zoom=Math.min(2.5,Math.max(.6,k));canvas.style.transform="scale("+zoom+")"}
 control("Zoom −",()=>scale(zoom/1.2));control("Zoom +",()=>scale(zoom*1.2));control("Centrer",()=>{scale(1);renderer.reset()});
 const mode=control("Surface CPK",()=>{surface=!surface;mode.setAttribute("aria-pressed",String(surface));mode.textContent=surface?"Boules et bâtons":"Surface CPK"});
 canvas.onkeydown=e=>{const turns={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]};if(turns[e.key]){e.preventDefault();renderer.rotate(...turns[e.key])}};
}
function moleculeFacts(item) {
 const host=byId("mo-identite");
 host.replaceChildren(fieldList([["Formule brute",item.formula],["Masse molaire",item.mass && String(item.mass).replace(".",",")+" g/mol"],["Famille",item.family],["PubChem CID",item.cid],["Nom IUPAC",item.iupac],["Clé InChI",item.key]]));
 if(item.cid)host.append(external("https://pubchem.ncbi.nlm.nih.gov/compound/"+item.cid,"Notice PubChem ↗"));
}
function draw(item) {
 moleculeFacts(item);
 if(item.model) {
  moleculeView(item.model);
  byId("mo-legende").textContent=item.provenance+" · "+item.model.a.length+" atomes représentés.";
 } else {
  byId("mo-scene").replaceChildren(node("p","Aucun conformère 3D fourni pour cette substance."));
  byId("mo-legende").textContent="";
 }
}
async function chemical(entry,local,signal) {
 const key=norm(entry.nom), saved=local[key]||sources.get(key);
 if(saved?.model) {draw(saved);return;}
 const name=aliases[key]||entry.nom;
 if(!aliases[key] && (entry.classe==="plantes" || !/^[\p{L}\d-]+$/u.test(name))) {
  byId("mo-scene").replaceChildren(node("p","Cette entrée du registre ne désigne pas une structure moléculaire unique identifiée."));return;
 }
 const props=await json(base+"name/"+encodeURIComponent(name)+"/property/MolecularFormula,MolecularWeight,IUPACName,InChIKey/JSON",signal);
 const values=props.PropertyTable.Properties;
 if(values.length!==1)throw Error("Identité ambiguë");
 const p=values[0], item={cid:p.CID,formula:p.MolecularFormula,mass:p.MolecularWeight,iupac:p.IUPACName,key:p.InChIKey,provenance:"Conformère PubChem3D"};
 moleculeFacts(item);
 try {
  const record=await json(base+"cid/"+p.CID+"/record/JSON?record_type=3d",signal);
  item.model=conformer(record.PC_Compounds[0]);
 }catch(e){if(e.message!=="404")throw e;}
 if(signal.aborted)return;
 sources.set(key,item);draw(item);
}
function botanical(profile,signal) {
 const host=byId("mo-identite"),scene=byId("mo-scene"),note=byId("mo-legende");
 host.append(fieldList([["Espèce de référence",profile.taxon],["Famille",profile.famille],["Partie ou préparation",profile.partie]]));
 if(profile.description)host.append(node("p",profile.description));
 host.append(external("https://powo.science.kew.org/results?q="+encodeURIComponent(profile.taxon),"Référence taxonomique · Kew ↗"));
 function embed(m) {
  const frame=node("iframe");frame.title=m[0];frame.allow="fullscreen";frame.allowFullscreen=true;
  frame.src="https://sketchfab.com/models/"+m[1]+"/embed?autostart=1&ui_infos=0&autospin="+(matchMedia("(prefers-reduced-motion:reduce)").matches?"0":"0.18");
  scene.replaceChildren(frame);note.replaceChildren(external("https://sketchfab.com/models/"+m[1],m[0]+" · "+m[2]+" ↗"));
 }
 if(profile.modeles?.length) {
  embed(profile.modeles[0]);
  if(profile.modeles.length>1)for(const m of profile.modeles)control(m[0].split(" · ")[0],()=>embed(m));
 }else {
  scene.replaceChildren(node("p","Recherche de l’illustration botanique…"));
  // Only offer a third-party model whose title explicitly names the specimen's taxon.
  const taxon=norm(profile.taxon);
  json("https://api.sketchfab.com/v3/search?type=models&count=12&q="+encodeURIComponent(profile.taxon),signal).then(data=>{
   if(signal.aborted)return;
   const match=data.results?.find(m=>norm(m.name||"")===taxon && /^[a-f0-9]{32}$/.test(m.uid));
   if(match)control("Examiner le modèle 3D",()=>embed([match.name,match.uid,match.user.displayName]));
  }).catch(()=>{});
  const url="https://en.wikipedia.org/api/rest_v1/page/summary/"+encodeURIComponent(profile.taxon.replaceAll(" ","_"));
  json(url,signal).then(page=>{
   if(signal.aborted || scene.querySelector("iframe"))return;
   if(!page.thumbnail?.source)throw Error("image");
   const photo=node("img");photo.src=page.thumbnail.source;photo.alt=profile.taxon;
   scene.replaceChildren(photo);note.replaceChildren(external(page.content_urls.desktop.page,"Photographie de référence · crédits sur la page source ↗"));
  }).catch(()=>{if(!signal.aborted && !scene.querySelector("iframe"))scene.replaceChildren(node("p","Illustration indisponible. Consulter la référence botanique."))});
 }
}
export function fermerSpecimen(){request?.abort();renderer?.destroy();renderer=null;byId("mo-scene").replaceChildren()}
export function selectSpecimen(entry,profile,local) {
 request?.abort();request=new AbortController();const signal=request.signal;
 renderer?.destroy();renderer=null;
 for(const id of ["mo-scene","mo-legende","mo-outils","mo-identite"])byId(id).replaceChildren();
 byId("mo-nom").textContent=entry.nom;byId("mo-sous-titre").textContent=profile?.taxon||"";
 byId("mo-titre-fiche").textContent=profile?"Fiche botanique":entry.classe==="plantes"?"Fiche de la substance naturelle":"Fiche moléculaire";
 if(profile){botanical(profile,signal);return}
 byId("mo-scene").append(node("p","Recherche de la structure…"));
 chemical(entry,local,signal).catch(e=>{
  if(signal.aborted)return;
  byId("mo-scene").replaceChildren(node("p",e.message==="404"?"Identité ou structure introuvable dans PubChem.":"La structure 3D n’a pas pu être chargée."));
  if(e.message!=="404")control("Réessayer",()=>selectSpecimen(entry,profile,local));
 });
}
