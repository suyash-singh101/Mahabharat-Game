// Attach each root to a point in the material coordinates of the upper
// lid, a little above the wet margin. Keep the native fan, wind, taper
// and tip curl by translating the entire strand by the root residual.
import {positions} from '../filament-data.mjs'
import {clamp,ease,bell} from '../math.mjs'
const {abs,min,max}=Math
// Every lash root samples the same static lid chart. Index the first
// vertex by side and horizontal reach, preserving the authored triangle
// order for roots exactly on a shared edge.
const charts=new WeakMap()
const cell=x=>Math.floor(x*.5)
function candidates(rows,I,x,s){
 let sides=charts.get(I)
 if(!sides){
   sides=new Map()
   for(let i=0;i<I.length;i+=3){
     const a=rows[I[i]/3]
     let strip=sides.get(a.s)
     if(!strip){strip=new Map();sides.set(a.s,strip)}
     const end=cell(a.x+3.8)
     for(let j=cell(a.x-3.8);j<=end;j++){
       let list=strip.get(j)
       if(!list){list=[];strip.set(j,list)}
       list.push(i)
     }
   }
   charts.set(I,sides)
 }
 return sides.get(s)?.get(cell(x))??[]
}
export function locate(rows,I,x,d,s,top=true){
 // The chart has no seam at the supratarsal crease.
 let answer,score=-1e9
 const possible=candidates(rows,I,x,s)
 for(let j=0;j<possible.length;j++){
   const i=possible[j],a=rows[I[i]/3]
   const ad=top?a.arc:a.radial
   if(a.s!==s||abs(a.x-x)>3.8||(top?a.b<=0:a.b>=-.067)||abs(ad-d)>3.1)continue
   const b=rows[I[i+1]/3],c=rows[I[i+2]/3]
   if(!top&&(b.b>0||c.b>0))continue
   const u=b.x-a.x,v=(top?b.arc:b.radial)-ad,h=c.x-a.x,k=(top?c.arc:c.radial)-ad
   const det=u*k-v*h
   if(abs(det)<1e-6)continue
   let w=((x-a.x)*k-(d-ad)*h)/det
   let t=((d-ad)*u-(x-a.x)*v)/det
   let q=1-t-w
   const r=min(w,t,q)
   if(r<score)continue
   score=r
   w=max(0,w);t=max(0,t);q=max(0,q)
   const sum=1/(w+t+q)
   answer={a:a.index,b:b.index,c:c.index,w:w*sum,t:t*sum,q:q*sum}
   if(score>=-.0001)break
 }
 return score>-.64?answer:null
}

export function lashLine(mesh,rows,I,unpack){
 const g=mesh.geometry,{fibre,position:p}=g.attributes
 const morph=positions(mesh)
 const blink=morph[mesh.morphTargetDictionary.Blink]
 const live=[]
 for(let i=0,end;i<p.count;i=end){
   end=i+2
   while(end<p.count&&fibre.getW(end)>.0001)end+=2
   if(blink.getY(i)>-.00024)continue
   const x=p.getX(i)*1000,h=abs(x)-31.62
   const d=.747+.31*fibre.getZ(i)+.069*Math.sin(h*5.3)
   const link=locate(rows,I,h,d,Math.sign(x))
   if(link)live.push({...link,i:i*3,end:end*3,side:h})
 }
 const blend=(x,k,j)=>k.q*x[k.a+j]+k.w*x[k.b+j]+k.t*x[k.c+j]
 const goal=new Float64Array(3)
 return (xyz,blink,amount,bury,report)=>{
   const pos=mesh.geometry.attributes.position
   const out=pos.array,W=mesh.morphTargetInfluences
   let maxBefore=0,maxAfter=0
   for(const k of live){
     unpack(goal,blend(xyz,k,0),blend(xyz,k,1),blend(xyz,k,2))
     const weight=clamp(amount*ease(blink,.032,.735))
     const i=k.i
     const lateral=1-ease(abs(k.side),9.8,12.8)
     let residual=0
     for(let j=0;j<3;j++){
       let current=out[i+j]
       for(let b=0;b<W.length;b++)if(W[b])current+=morph[b].array[i+j]*W[b]
       const root=goal[j]+(j===2?-.001*bury*(.68+.32*lateral):j===1?.000032:0)
       const delta=root-current
       residual+=delta*delta
       for(let u=i+j;u<k.end;u+=3)out[u]+=weight*delta
     }
     const error=1000*Math.sqrt(residual)
     maxBefore=max(maxBefore,error);maxAfter=max(maxAfter,(1-weight)*error)
   }
   report.lashes=live.length;report.rootBefore=maxBefore;report.rootAfter=maxAfter
   pos.needsUpdate=true
 }
}
