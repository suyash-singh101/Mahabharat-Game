// The dorsum is already carried by the mandibular hinge. Build four
// clearance maps of the placed crowns from their triangles, in each arch's
// rest frame. Project the tongue only where it would cross an inner wall.
// Back teeth are outside the lip contact chart.
import {ease,mix,bell} from '../math.mjs'
const {abs,floor,ceil,min,max}=Math
const rate=4,Z=21,Y=37,W=212,H=176,far=28
const cache=new WeakMap()

function clearance(tooth){
 const g=tooth.geometry,origin=tooth.position
 const p=g.userData.bindPosition
 let group=cache.get(p)
 if(!group){group=new Map();cache.set(p,group)}
 const key=origin.toArray().join(',')
 if(group.has(key))return group.get(key)
 const cells=Array.from({length:4},()=>new Float32Array(W*H).fill(far))
 const tris=g.index.array,cry=g.morphAttributes.position[tooth.morphTargetDictionary.Cry]
 const P=p.array,ox=origin.x*1000,oy=1655.71-origin.y*1000,oz=origin.z*1000
 for(let j=0;j<tris.length;j+=3){
   const i=tris[j],a=3*i,b=3*tris[j+1],c=3*tris[j+2]
   const x0=ox+P[a]*1000,x1=ox+P[b]*1000,x2=ox+P[c]*1000
   if(max(abs(x0),abs(x1),abs(x2))<8.25)continue
   const y=(oy-P[a+1]*1000-Y)*rate,z=(oz+P[a+2]*1000-Z)*rate
   const u=(P[a+1]-P[b+1])*1000*rate,v=(P[b+2]-P[a+2])*1000*rate
   const h=(P[a+1]-P[c+1])*1000*rate,w=(P[c+2]-P[a+2])*1000*rate
   const area=u*w-v*h
   if(abs(area)<1.e-6)continue
   const yi=max(0,ceil(y+min(0,u,h))),yf=min(H-1,floor(y+max(0,u,h)))
   const zi=max(0,ceil(z+min(0,v,w))),zf=min(W-1,floor(z+max(0,v,w)))
   const t=cells[(x0<0?0:1)+(cry.getY(i)<-.00001?2:0)]
   for(let k=yi;k<=yf;k++)for(let l=zi;l<=zf;l++){
     const d=(k-y),s=(l-z)
     const q=(d*w-s*h)/area,r=(s*u-d*v)/area
     if(min(q,r,1-q-r)<-.00001)continue
     const index=k*W+l
     t[index]=min(t[index],abs(x0+(x1-x0)*q+(x2-x0)*r))
   }
 }
 // A Lipschitz extension around the rim makes the contact release
 // continuously as the jaw drops below a cusp. Two directed sweeps.
 for(const row of cells){
   for(let k=1;k<H;k++)for(let l=1;l<W;l++){
     const a=k*W+l
     row[a]=min(row[a],min(row[a-1],row[a-W])+.314,row[a-W-1]+.444)
   }
   for(let k=H-2;k>=0;k--)for(let l=W-2;l>=0;l--){
     const a=k*W+l
     row[a]=min(row[a],min(row[a+1],row[a+W])+.314,row[a+W+1]+.444)
   }
 }
 group.set(key,cells)
 return cells
}
function sample(data,y,z){
 const r=(y-Y)*rate,s=(z-Z)*rate
 if(r<0||r>=H-1||s<0||s>=W-1)return far
 const i=floor(r),j=floor(s),k=i*W+j
 return mix(mix(data[k],data[k+1],s-j),mix(data[k+W],data[k+W+1],s-j),r-i)
}
function band(tongue){
 const g=tongue.geometry
 const p=g.userData.bindPosition,side=[],pad=[],area=[]
 for(let i=0;i<p.count;i++){
   const x=p.getX(i)*1000,y=1655.71-p.getY(i)*1000,z=p.getZ(i)*1000
   if(z<Z-2||y<39||y>79)continue
   if(abs(x)>7.4)side.push(3*i)
   const w=bell(abs(x)-6.2,6.28)*bell(z-44,12.5)*(1-ease(y,53,62))
   if(w>.005){pad.push(3*i+1);area.push(w)}
 }
 return {side:new Uint32Array(side),pad:new Uint32Array(pad),area:new Float32Array(area),
   src:g.morphAttributes.position.map(b=>b.array)}
}

export function dental(actor){
 const oral=actor.parts.filter(o=>o.userData.portraitPiece==='oral')
 const tooth=oral.find(o=>/teeth/i.test(o.name)),tongue=oral.find(o=>/tongue/i.test(o.name))
 if(!tooth||!tongue)return null
 const fits=new WeakMap()
 return function project(p){
   const g=tongue.geometry
   if(!g.userData.bindPosition||!tooth.geometry.userData.bindPosition)return
   const cells=clearance(tooth)
   if(!fits.has(g))fits.set(g,band(tongue))
   const {side,pad,area,src}=fits.get(g),W=tongue.morphTargetInfluences
   const a=g.attributes.position,pos=a.array,o=tongue.position
   const sn=p.hingeSin,cs=1+p.hingeCos
   let contacts=0,peak=0,sum=0
   for(let j=0;j<side.length;j++){
     const i=side[j]
     let x=pos[i]+o.x,y=pos[i+1]+o.y,z=pos[i+2]+o.z
     for(let h=0;h<W.length;h++)if(W[h]){
       const m=src[h],w=W[h]
       x+=w*m[i];y+=w*m[i+1];z+=w*m[i+2]
     }
     x*=1000;y=1655.71-y*1000;z*=1000
     const k=x<0?0:1
     const dy=y-46.86,dz=z-13.8
     const upper=sample(cells[k],y,z)
     const lower=sample(cells[2+k],46.86+cs*dy-sn*dz,13.8+sn*dy+cs*dz)
     const gap=abs(x)-min(upper,lower)+.131
     if(gap<=-.24)continue
     const push=min(2.32,gap>.24?gap:(gap+.24)*(gap+.24)/.96)
     pos[i]+=x>0?push*.001:-push*.001
     sum+=push
     peak=max(peak,push)
     if(gap>0)contacts++
   }
   // Redistribute a small share of the squeeze over the mobile pad.
   const lift=min(.28,1.6*sum/max(side.length,1))
   if(peak>0){
     for(let i=0;i<pad.length;i++)pos[pad[i]]+=.001*area[i]*lift
     a.needsUpdate=true
   }
   p.occlusion={contacts,peak,lift}
 }
}
