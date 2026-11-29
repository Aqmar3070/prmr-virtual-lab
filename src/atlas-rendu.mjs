// Projection orthographique des coordonnées du conformère. Les rayons CPK sont en ångströms.
const couleurs={C:"#58636b",H:"#f1f4f4",N:"#3664ef",O:"#ee4d45",Cl:"#66c54a",F:"#8edc7a",S:"#efd358",P:"#ef9b50"};
const rayons={C:1.70,H:1.20,N:1.55,O:1.52,Cl:1.75,F:1.47,S:1.80,P:1.80};
export function peindre(canvas,model,angle=.3,inclinaison=-.2,surface=false) {
 const ctx=canvas.getContext("2d");if(!ctx)return;
 const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);
 const centre=[0,1,2].map(k=>model.p.reduce((s,p)=>s+p[k],0)/model.p.length);
 const p=model.p.map(v=>v.map((x,i)=>x-centre[i]));
 const flat=p.map(([x,y,z])=>{const v=z*Math.cos(angle)-x*Math.sin(angle);return [x*Math.cos(angle)+z*Math.sin(angle),y*Math.cos(inclinaison)-v*Math.sin(inclinaison)]});
 const extent=axis=>Math.max(...flat.map((v,i)=>Math.abs(v[axis])+(surface?(rayons[model.a[i]]||1.7):.42)));
 const echelle=.46*Math.min(w/extent(0),h/extent(1));
 const pts=p.map(([x,y,z],i)=>{
   const u=x*Math.cos(angle)+z*Math.sin(angle),v=z*Math.cos(angle)-x*Math.sin(angle);
   return {x:w/2+u*echelle,y:h/2-(y*Math.cos(inclinaison)-v*Math.sin(inclinaison))*echelle,z:y*Math.sin(inclinaison)+v*Math.cos(inclinaison),i};
 });
 const items=pts.map(p=>({z:p.z,p}));
 if(!surface)for(const [i,j,ordre] of model.b)items.push({z:(pts[i].z+pts[j].z)/2-.02,a:pts[i],b:pts[j],ordre});
 ctx.lineCap="round";
 for(const o of items.sort((a,b)=>a.z-b.z)){
  if(o.p){
   const {x,y,i}=o.p,atom=model.a[i],r=echelle*(surface?(rayons[atom]||1.7):atom==="H"?.24:.39);
   const g=ctx.createRadialGradient(x-r*.35,y-r*.45,0,x,y,r);
   g.addColorStop(0,"#fcffff");g.addColorStop(.23,couleurs[atom]||"#75b5be");g.addColorStop(.72,couleurs[atom]||"#75b5be");g.addColorStop(1,"#283741");
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }else{
   const {a,b,ordre}=o,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1;
   const n=ordre===3?3:ordre>=1.5?2:1;
   for(let j=0;j<n;j++){
    const off=(j-(n-1)/2)*echelle*.17,nx=-dy*off/length,ny=dx*off/length;
    ctx.beginPath();ctx.moveTo(a.x+nx,a.y+ny);ctx.lineTo(b.x+nx,b.y+ny);
    ctx.strokeStyle="#7f9ca7";ctx.lineWidth=Math.max(1,echelle*(n===1?.15:.085));ctx.stroke();
   }
  }
 }
}
