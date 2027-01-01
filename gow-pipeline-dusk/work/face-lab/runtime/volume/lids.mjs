import {finishSteps} from '../../../../akasha/loading.mjs'
import {stressRegion} from './upload.mjs'
// Tarsal glide. The source Blink is well timed, but at closure its deep
// upper sulcus and free edge have nearly identical screen heights. Carry
// the contact edge over the cornea and let the skin unfold above it.
// This changes neither globe rotations nor the native blink weight.
import {fringe} from './fringe.mjs'
import {membrane} from './tension.mjs'
import {corners} from './canthus.mjs'
import {eyeline} from './eyeline.mjs'
import {lashLine} from './lashline.mjs'
import {lidPigment} from './lidcolor.mjs'
import {chart} from './lidchart.mjs'
import {clamp,ease,bell,mix} from '../math.mjs'
const {abs,sqrt,min,max,sign}=Math
const soft=(v,r)=>v>=r?v:v<=-r?0:(v+r)*(v+r)/(4*r)
const centre=31.62,depth=63.85
const drape=x=>.87*bell(x+.65,7.92)-.169*bell(x-9,3.91)
function furnishings(mesh){
 const g=mesh.geometry,p=g.attributes.position,fibre=g.attributes.fibre
 const marks=[]
 for(let i=0,end;i<p.count;i=end){
   end=i+1
   if(fibre)while(end<p.count&&(end%2===1||fibre.getW(end)>.00001))end++
   const x=abs(p.getX(i)*1000)-centre,h=drape(x)
   const y=1655.71-p.getY(i)*1000
   const upper=y<1.48-.03*x
   const fall=1-ease(abs(x),10.8,14.6)
   marks.push([i*3,end*3,fall*h,upper?0:fall*.46,fall*(upper?.062:.104)])
 }
 return (k,shape,contact)=>{
   const a=mesh.geometry.attributes.position
   const t=a.array
   for(const [i,end,dy,pad,z] of marks){
     const d=.001*k*(dy*shape+pad*contact)
     for(let j=i;j<end;j+=3){t[j+1]-=d;t[j+2]+=.001*k*z}
   }
   a.needsUpdate=true
 }
}
export const tarsus=actor=>finishSteps(fitLids(actor))
export function* fitLids(actor,include){
 const {face}=actor,g=face.geometry
 const p=g.attributes.position
 const native=face.isSkinnedMesh&&face.skeleton.bones.some(b=>b.name==='JoHead1')
 const sy=native?.001085:.001,sx=native?-sy:sy
 const py=native?.111765703:0,pz=native?-.010651681:0
 const targets=g.morphAttributes.position.map(a=>a.array)
 const normals=g.morphAttributes.normal?.map(a=>a.array)
 const blink=targets[face.morphTargetDictionary.Blink]
 const ids=new Int32Array(p.count).fill(-1),rows=[]
 for(let i=0;i<p.count;i++){
   const X=p.getX(i)/sx-2,s=sign(X),x=abs(X)-centre,y=1570.71-(p.getY(i)-py)/sy,z=(p.getZ(i)-pz)/sx-9
   if(abs(x)>21.5||y< -17.7||y>14.7||z<55.5)continue
   const j=3*i,b=-blink[j+1]/sy
   const active=(1-ease(abs(x),11.78,15.2))*ease(y,-12.5,-7.64)*(1-ease(y,7.24,11.9))
   const cap=1-(.098*bell(x+.38,12.1)+.018)*ease(z,54,72)
   const before=y+b*cap*ease(y,-10.53,-5.23)
   const side=clamp((sqrt((z-depth)**2+y*y+x*x)-15.7)/1.18)
   const upper=ease(b,.018,.87)*active*side
   const lower=ease(-b,.023,.46)*active*side
   const row={before,arc:0,X:0,Y:0,Z:0,j,index:3*rows.length,s,x,y,z,b,upper,lower}
   ids[i]=row.index
   rows.push(row)
 }
 const triangles=[]
 for(let i=0;i<g.index.count;i+=3){
   const a=ids[g.index.getX(i)],b=ids[g.index.getX(i+1)],c=ids[g.index.getX(i+2)]
   if(min(a,b,c)>=0)triangles.push(a,b,c)
 }
 const I=new Uint32Array(triangles)
 yield
 chart(rows,I)
 yield
 // Only the moving lid writes normals. Its blur reads adjacent area
 // vectors, so the first ring must itself receive complete area sums.
 // Preserve the original triangle order for both floating-point passes.
 const mobile=rows.filter(v=>v.upper+v.lower>0)
 stressRegion(face,mask=>{for(const v of rows)mask[v.j/3]=1})
 const selected=new Uint8Array(3*rows.length)
 for(const v of mobile)selected[v.index]=1
 function fan(corners,adjacent){
   const out=[]
   for(let i=0;i<I.length;i+=3){
     const a=I[i],b=I[i+1],c=I[i+2]
     if(!corners[a]&&!corners[b]&&!corners[c])continue
     out.push(a,b,c)
     if(adjacent)adjacent[a]=adjacent[b]=adjacent[c]=1
   }
   return Uint32Array.from(out)
 }
 const adjacent=selected.slice()
 const blurFan=fan(selected,adjacent)
 const areaFan=fan(adjacent)
 yield
 const pigment=lidPigment(rows,g,face.material.map)
 yield
 const xyz=new Float32Array(rows.length*3),norm=xyz.slice(),blur=xyz.slice()
 const groom=actor.parts.filter(o=>['cilia','contact'].includes(o.userData.portraitPiece)).map(furnishings)
 const unpack=(goal,x,y,z)=>{
   goal[0]=.001*(x/sx-2)
   goal[1]=.001*((y-py)/sy+85)
   goal[2]=.001*((z-pz)/sx-9)
 }
 const trim=fringe(actor,rows,I,unpack)
 yield
 const hairs=actor.parts.filter(o=>o.userData.portraitPiece==='cilia'&&o.geometry.attributes.fibre).map(o=>lashLine(o,rows,I,unpack))
 yield
 const tension=membrane(rows,I,sx,sy)
 const relax=corners(rows,I,sy,py)
 const meet=eyeline(rows,I,{sx,sy,py,pz})
 const activeP=[],activeN=[],activeW=new Float64Array(targets.length)
 // The fitted arc lengths are constant across blinks. Store their
 // responses in double precision, in the same order as the moving rows.
 // Keep the live rolloff calculation for custom performance settings.
 const arcTable=new Float64Array(8*mobile.length)
 for(let i=0,k=0;i<mobile.length;i++,k+=8){
   const d=mobile[i].arc
   arcTable[k]=soft(d-.86,.69)
   arcTable[k+1]=soft(d-3.75,1.7)
   arcTable[k+2]=1-ease(d,7.58,13.18)
   arcTable[k+3]=ease(d,2.03,6.92)
   arcTable[k+4]=1.04*bell(d,.97)
   arcTable[k+5]=bell(d-1.12,1.48)
   arcTable[k+6]=1-ease(d,5.23,11.86)
   arcTable[k+7]=ease(d,.38,1.73)
 }
 include?.(arcTable,blurFan,areaFan,xyz,norm,blur)
 const ray=[{x:0,y:0},{x:0,y:0}]
 function pose(p,config={}){
   const {off=false,glide=.962,shell=1,shape=.93,contact=.78,normal=1,
     rate=1.14,rolloff=.86,rad=18.46,shadow=.984,soften=.11,hood=0,bend=.127,
     smooth=.69,duct=.48,leading=1,lashes=1,bury=.208,canthus=.348,
     seal=.969,roll=.64,over=.29,second=.81,join=.88,rings=11,punctum=.94}=config
   if(pigment&&face.geometry.attributes.faceLid!==pigment)face.geometry.setAttribute('faceLid',pigment)
   const blink=clamp(p.blink)
   if(off)return
   if(blink<.001){
     if(config.fringe!==false)trim(p,config)
     return
   }
   const gate=ease(blink,.008,.999)
   const ramp=blink*.43+gate*.57
   const advance=mix(ramp,ease(blink,.01,.72),leading)
   const skin=face.geometry.attributes,pos=skin.position.array,N=skin.normal.array
   const W=face.morphTargetInfluences
   // Keep the original slot order and full-precision animation weights.
   let count=0
   for(let i=0;i<W.length;i++)if(W[i]!==0){
     activeP[count]=targets[i]
     if(normals)activeN[count]=normals[i]
     activeW[count++]=W[i]
   }
   for(const e of actor.eyes){
     const {x,y,z,w}=e.quaternion,f=ray[+(e.position.x>0)]
     f.x=sign(e.position.x)*31.32*(x*z+w*y);f.y=-31.32*(y*z-w*x)
   }
   let deepest=0,peak=0,index=0
   for(const v of rows){
     const {j,index:t,s,upper,lower}=v
     let x=pos[j],y=pos[j+1],z=pos[j+2]
     for(let i=0;i<count;i++){
       const a=activeP[i],w=activeW[i]
       x+=w*a[j];y+=w*a[j+1];z+=w*a[j+2]
     }
     if(upper+lower>0){
       const X=s*(x/sx-2)-centre,Y=1570.71-(y-py)/sy,Z=(z-pz)/sx-9
       const h=shape*drape(X)
       const fall=bell(Y-2.,5.1)
       const d=v.arc,b=index
       index+=8
       const edge=2.765-.041*X-.0064*X*X-.024*max(0,abs(X)-8)**2
       const lift=upper?clamp(edge-v.before-.034*d-rate*(rolloff===.86?arcTable[b]:soft(d-rolloff,.69))+soften*arcTable[b+1],-7.9,.48):0
       const unfold=upper?arcTable[b+2]*(1-canthus*ease(-X,8.74,12.81)*arcTable[b+3]):0
       const pad=lower?contact*.533*(1-ease(abs(X),8.74,12.75)):0
       const ductPin=duct*bell(X+12.6,2.12)*bell(Y-1.,2.55)
       const dy=ramp*((lift*unfold*glide+h*fall+ductPin)*upper+lower*((h+pad)*fall-.36*ductPin))
       const ey=Y+dy
       const look=ray[+(s>0)]
       const cornea=.286*bell(X-look.x,5.6)*bell(ey-look.y,5.1)
       const medial=1.02*bell(X+10.5,6.8)
       const ball=depth+sqrt(max(28.,rad*rad-X*X*.82-ey*ey*.985))
       const seam=ey+3.61-.010*X*X+.063*X
       const recess=upper?bend*bell(seam,1.57)*bell(X-2.,10.8):0
       const orbit=ball+medial+cornea
       const dome=orbit-arcTable[b+4]-recess+over*arcTable[b+5]
       const surround=upper?mix(ease(ey,-10.54,-2.97),arcTable[b+6],hood)*(1-ease(abs(X),9.9,14.7)):0
       // The anterior lip of the upper tarsus sits outside the lower
       // waterline. Soften the lower roll where it meets the lash fan.
       const rim=lower?roll*lower*bell(ey-1.76,3.7)*ease(Z,73.,78.):0
       const under=soft(Z-orbit+.89,.46)
       const ductFit=punctum*gate*bell(X+11.26,2.32)*ease(ey,-1.26,2.35)*(1-ease(ey,2.42,4.8))
       const dz=advance*shell*upper*surround*(dome-Z)-gate*rim*min(1.78,under)
         +ductFit*(.76*lower-upper)
       const tuck=-sy*dy,shift=sx*dz
       pos[j+1]+=tuck;pos[j+2]+=shift
       y+=tuck;z+=shift
       deepest=max(deepest,-dz);peak=max(peak,-dy)
     }
     xyz[t]=x;xyz[t+1]=y;xyz[t+2]=z
   }
   tension(xyz,pos,blink,config.limit??.122)
   relax(xyz,pos,join*gate,rings)
   const report=p.lidReport={peak,deepest,unfold:shadow*ease(blink,.083,.772)}
   meet(xyz,skin,blink,seal,report,config.inspect,second)
   // Re-evaluate normals of the actual surface at render resolution. The
   // old normal of the unfolded skin can be tens of degrees off at closure.
   norm.fill(0)
   const triangles=smooth>0?areaFan:blurFan
   for(let i=0;i<triangles.length;i+=3){
     const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
     const x=xyz[b]-xyz[a],y=xyz[b+1]-xyz[a+1],z=xyz[b+2]-xyz[a+2]
     const u=xyz[c]-xyz[a],v=xyz[c+1]-xyz[a+1],w=xyz[c+2]-xyz[a+2]
     const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u
     norm[a]+=X;norm[b]+=X;norm[c]+=X
     norm[a+1]+=Y;norm[b+1]+=Y;norm[c+1]+=Y
     norm[a+2]+=Z;norm[b+2]+=Z;norm[c+2]+=Z
   }
   // Filter area vectors over one ring while the scan's crease turns
   // outward. A few almost edge-on triangles otherwise produce a second,
   // hard specular streak before the waterlines have actually met.
   if(smooth>0){
     blur.fill(0)
     for(let i=0;i<blurFan.length;i+=3){
       const a=blurFan[i],b=blurFan[i+1],c=blurFan[i+2]
       for(let k=0;k<3;k++){
         const x=norm[a+k],y=norm[b+k],z=norm[c+k]
         blur[a+k]+=y+z;blur[b+k]+=x+z;blur[c+k]+=x+y
       }
     }
   }
   for(let i=0,at=0;i<mobile.length;i++,at+=8){
     const {index:t,j,upper,lower}=mobile[i]
     const w=normal*(advance*upper+.49*ramp*lower)
     if(w<.001)continue
     const x=norm[t],y=norm[t+1],z=norm[t+2],d=sqrt(x*x+y*y+z*z)
     if(d<1e-13)continue
     let u=x/d,v=y/d,q=z/d
     if(smooth>0){
       const a=blur[t],b=blur[t+1],c=blur[t+2]
       const k=smooth*arcTable[at+7]
       const q0=sqrt(a*a+b*b+c*c)
       if(q0>1e-13){
         u=mix(u,a/q0,k);v=mix(v,b/q0,k);q=mix(q,c/q0,k)
       }
     }
     if(normals)for(let i=0;i<count;i++){
       const f=activeN[i];if(!f)continue
       u-=activeW[i]*f[j];v-=activeW[i]*f[j+1];q-=activeW[i]*f[j+2]
     }
     N[j]=mix(N[j],u,w);N[j+1]=mix(N[j+1],v,w);N[j+2]=mix(N[j+2],q,w)
   }
   skin.position.needsUpdate=true;skin.normal.needsUpdate=true
   if(config.fringe!==false){trim(p,config);return}
   for(const apply of groom)apply(ramp,shape,contact)
   for(const apply of hairs)apply(xyz,blink,lashes,bury,p.lidReport)
 }
 return {pose}
}
