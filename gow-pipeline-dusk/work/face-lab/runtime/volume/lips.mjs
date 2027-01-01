import {stressRegion} from './upload.mjs'
// Narrow phase at render resolution. The coarse material samples carry
// volume and drag. The wet inner vermilion still needs to flatten against
// its opposite surface. A front-view min/max is wrong here because the
// upper lip overhangs the lower one by several millimetres.
import {bell,clamp,ease,mix} from '../math.mjs'
const {abs,max,min,floor,sqrt}=Math
const count=21,step=2,half=20
const slope=x=>.319+.309*bell(x,10.7)
const soften=(d,h)=>d>=h?d:d<=-h?0:(h+d)*(h+d)/(4*h)
export function labialContact(mesh){
 const g=mesh.geometry,p=g.attributes.position,targets=g.morphAttributes.position
 const cry=targets[mesh.morphTargetDictionary.Cry]
 const native=mesh.isSkinnedMesh&&mesh.skeleton.bones.some(b=>b.name==='JoHead1')
 const sy=native?.001085:.001,sx=native?-sy:sy
 const py=native?.111765703:0,pz=native?-.010651681:0
 const samples=[]
 for(let i=0;i<p.count;i++){
   const x=p.getX(i)/sx-2,y=1570.71-(p.getY(i)-py)/sy,z=(p.getZ(i)-pz)/sx-9
   if(abs(x)>23||abs(y-61)>10.5||z<74.1)continue
   // Cry is also a material label and separates the opposing surfaces
   // through the fold even at complete closure.
   const d=-cry.getY(i)/sy
   const upper=d<2.38
   const w=upper?1-ease(d,1.42,2.56):ease(d,2.58,4.85)
   const strength=w*(1-ease(abs(x),14.,19.37))*ease(z,74,82)
   const band=w>.88&&abs(y-61)<6.28&&z>78.
   samples.push({i:i*3,x,y,z,upper,w,strength,band,X:0,Y:0,Z:0})
 }
 stressRegion(mesh,mask=>{for(const v of samples)mask[v.i/3]=1})
 const channels=targets.map(t=>t.array)
 const top=new Float32Array(count),bottom=top.slice(),seam=top.slice(),push=top.slice()
 const tangent=Array.from({length:count},(_,j)=>slope(j*step-half))
 const support=new Float32Array(4*count)
 function gather(pos,W){
   top.fill(-200);bottom.fill(200)
   for(let j=0;j<count;j++){
     support[4*j]=-200;support[4*j+1]=200
     support[4*j+2]=support[4*j+3]=90
   }
   for(const a of samples){
     const k=a.i
     let x=pos[k],y=pos[k+1],z=pos[k+2]
     for(let m=0;m<channels.length;m++){
       const w=W[m]
       if(w===0)continue
       const v=channels[m]
       x+=v[k]*w;y+=v[k+1]*w;z+=v[k+2]*w
     }
     a.X=x/sx-2;a.Y=1570.71-(y-py)/sy;a.Z=(z-pz)/sx-9
     if(!a.band)continue
     const u=(a.X+half)/step
     const j0=floor(u)
     for(let j=max(0,j0-1);j<=min(count-1,j0+2);j++){
       const dist=(j-u)*step
       if(abs(dist)>2.49)continue
       const value=a.Y-tangent[j]*(a.Z-90)
       const penalty=.185*dist*dist
       const t=j*4
       if(a.upper){
         top[j]=max(top[j],value-penalty)
         if(a.Y-penalty>support[t]){support[t]=a.Y-penalty;support[t+2]=a.Z}
       }else{
         bottom[j]=min(bottom[j],value+penalty)
         if(a.Y+penalty<support[t+1]){support[t+1]=a.Y+penalty;support[t+3]=a.Z}
       }
     }
   }
   for(let i=0;i<count;i++){
     const o=i*4
     if(support[o]<0||support[o+1]>144){
       top[i]=bottom[i]=61;support[o]=support[o+1]=61
     }
   }
 }
 function resolve(pose,{project=true}={}){
   const a=mesh.geometry.attributes,xyz=a.position.array
   const W=mesh.morphTargetInfluences
   gather(xyz,W)
   const gap=bottom[10]-top[10]
   let largest=0
   if(project){
     for(let i=0;i<count;i++){
       // Let the more mobile lower labial pad take 57 percent of the
       // flattening. Leave a hairline overlap for a watertight inner seam.
       const d=top[i]-bottom[i]
       push[i]=clamp(soften(d-.096,.116),0.,1.72)
       seam[i]=mix(top[i],bottom[i],.43)
       if(i>=4&&i<=16)largest=max(largest,push[i])
     }
     if(largest>0){
       const n=a.normal.array,stress=a.faceStress?.array
       for(const v of samples){
         if(v.strength<.0001)continue
         const r=clamp((v.X+half)/step,0,count-1.001),j=floor(r),u=r-j
         const span=mix(push[j],push[j+1],u)
         if(span<=.00001)continue
         const slip=slope(v.X),direction=v.upper?-1:1
         const F=v.Y-slip*(v.Z-90)
         const line=mix(seam[j],seam[j+1],u)
         const distance=direction*(F-line)
         const pressure=ease(span,0,.41)
         const d=soften(-distance-.049,.18)*pressure*v.strength
         const h=(1-ease(abs(v.y-61),4.15,9.9))
         const cushion=.19*pressure*span*v.strength*h*bell(distance-2.09,1.57)*ease(v.Z,84,95)
         const correction=min(d,.83*span)/(1+slip*slip)
         const k=v.i
         xyz[k+1]-=sy*direction*correction
         xyz[k+2]+=sx*(cushion-slip*direction*correction)
         // Flatten normals on the actual contact patch. The displaced
         // shoulder of the lip retains the original fine detail.
         const w=.53*ease(correction,.01,.18)
         n[k]*=1-w
         n[k+1]=mix(n[k+1],direction/sqrt(1+slip*slip),w)
         n[k+2]=mix(n[k+2],Math.sign(sx)*direction*slip/sqrt(1+slip*slip),w)
         if(stress)stress[k]+=min(.18,.41*correction+.19*cushion)
       }
       gather(xyz,W)
       a.position.needsUpdate=true;a.normal.needsUpdate=true
       if(a.faceStress)a.faceStress.needsUpdate=true
     }
     pose.contactLoad=clamp((pose.contactLoad||0)+.54*largest)
     pose.compression={initial:gap,final:bottom[10]-top[10],peak:largest}
   }
   pose.lipContour=support
 }
 return {resolve,support}
}
