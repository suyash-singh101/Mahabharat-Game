// A low-order contact solve on two pairs of deforming surfaces. Work in
// material coordinates so individual verts cannot switch lips or lids.
import {clamp,ease,bell} from './math.mjs'
const {abs,max,min,exp}=Math
const knots=[-15,-8,0,8,15]
const width=6.5
const slope=.405
export function pads(point,emit){
 const {x,y,z,shout}=point
 const u=abs(x)
 if(y>42&&y<81&&u<26&&z>53){
   const w=(1-ease(u,15,25))*ease(z,61,83)
   const low=ease(shout,.46,5.92)
   const profile=low*.605*bell(y-61.35,8.35)-(1-low)*.395*bell(y-60.3,7.95)
   let sum=0
   for(const t of knots)sum+=bell(x-t,width)
   for(let i=0;i<knots.length;i++){
     const part=w*bell(x-knots[i],width)/sum
     emit('rim'+i,0,part*profile,part*.115*abs(profile))
   }
 }
}
export function contactSolve(geometry,mesh,native){
 const g=geometry,base=g.attributes.position,targets=g.morphAttributes.position
 const cry=targets[mesh.morphTargetDictionary.Cry]
 const sy=native?.001085:.001,sz=native?-sy:sy
 const py=native?.111765703:0,pz=native?-.010651681:0
 const bins=knots.map(()=>[])
 for(let i=0;i<base.count;i++){
   const x=base.getX(i)/sz-2,y=1570.71-(base.getY(i)-py)/sy,z=(base.getZ(i)-pz)/sz-9
   if(abs(x)>17||abs(y-60.5)>5||z<80)continue
   const dy=-cry.getY(i)/sy
   if(dy>1.78&&dy<5.2)continue
   for(let j=0;j<bins.length;j++){
     if(abs(x-knots[j])>1.4)continue
     const F=y-slope*(z-90)
     const d=targets.map(t=>-t.getY(i)/sy-slope*t.getZ(i)/sz)
     bins[j].push({i,F,d,y:base.getY(i),z:base.getZ(i),lower:dy>2})
   }
 }
 function gap(bin,pos,W){
   let top=-Infinity,bottom=Infinity
   for(const v of bin){
     let q=v.F
     if(pos){
       q-=(pos[v.i*3+1]-v.y)/sy+slope*(pos[v.i*3+2]-v.z)/sz
       for(let j=0;j<W.length;j++)q+=W[j]*v.d[j]
     }
     if(v.lower)bottom=min(bottom,q)
     else top=max(top,q)
   }
   return bottom-top
 }
 const rest=bins.map(bin=>gap(bin))
 // A hinge can keep moving while soft lip tissue is in contact. Match the
 // fitted rest overlap along the oblique parting plane. Beyond that, divert
 // the extra excursion into pad thickness instead of deeper penetration.
 return (p,pos,W)=>{
   const near=p.contact??0
   const out=[]
   for(let k=0;k<knots.length;k++){
     const delta=gap(bins[k],pos,W)-rest[k]
     if(!Number.isFinite(delta)){out.push(0);continue}
     const limit=-.092-.254*(p.pressure||0)
     const rebound=max(0,limit-delta)
     const settle=clamp((near-.66)/.34)*min(0,limit-delta)
     out.push(clamp(rebound+settle,-1.08,4.15))
   }
   const center=out[2]
   // A mild spatial solve deconvolves the overlapping Gaussian pads.
   for(let k=0;k<knots.length;k++){
     const a=out[max(0,k-1)],b=out[min(knots.length-1,k+1)]
     out[k]=clamp(1.112*out[k]+.228*(2*out[k]-a-b),-1.34,4.27)
   }
   p.contactLoad=clamp(center*.32)
   return out
 }
}
