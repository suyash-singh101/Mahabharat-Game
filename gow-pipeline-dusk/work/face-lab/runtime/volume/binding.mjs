import {stressRegion} from './upload.mjs'
// Residual embedding. The current performance is the high-frequency skin
// constraint, so the volume displaces only the difference from that target.
// Use separate charts above/below both slits and project the near corners
// onto the nearest free edge. UV duplicates see the same displacement.
import {BufferAttribute,DynamicDrawUsage} from 'three'
import {ease,bell,oval,clamp,mix} from '../math.mjs'
const {abs,min,max,floor,sqrt,sign}=Math
const stride=10
const stresses=new WeakMap()
function indexer(model){
 const {sections}=model.fit
 const F=model.tbl.faces,fragments=new Map()
 const cell=x=>floor(x/8)
 const tris=[]
 for(let i=0;i<F.length;i+=3){
   const a=sections[F[i]],b=sections[F[i+1]],c=sections[F[i+2]]
   const x=b.x-a.x,y=b.y-a.y,u=c.x-a.x,v=c.y-a.y,w=1/(x*v-y*u)
   const tile={x0:a.x,y0:a.y,i:F[i],j:F[i+1],k:F[i+2],x,y,u,v,w}
   tris.push(tile)
   const lo=cell(min(a.x,b.x,c.x)-3),hi=cell(max(a.x,b.x,c.x)+3)
   for(let r=cell(min(a.y,b.y,c.y)-3);r<=cell(max(a.y,b.y,c.y)+3);r++)
     for(let j=lo;j<=hi;j++){
       const key=j+128*r
       if(!fragments.has(key))fragments.set(key,[])
       fragments.get(key).push(tile)
     }
 }
 function hit(x,y,want){
   let best=23,tri=null
   for(const row of fragments.get(cell(x)+128*cell(y))??[]){
     const p=x-row.x0,q=y-row.y0
     let b=(p*row.v-q*row.u)*row.w,c=(q*row.x-p*row.y)*row.w,a=1-b-c
     if(want){
       const ra=sections[row.i].role,rb=sections[row.j].role,rc=sections[row.k].role
       if(ra*want<0||rb*want<0||rc*want<0)continue
     }
     let d=0
     if(a<-.0001||b<-.0001||c<-.0001){
       a=clamp(a);b=clamp(b);c=clamp(c)
       const sum=1/(a+b+c)
       a*=sum;b*=sum;c*=sum
       d=(p-b*row.x-c*row.u)**2+(q-b*row.y-c*row.v)**2
     }
     if(d>=best)continue
     best=d
     tri={i:row.i,j:row.j,k:row.k,a,b,c,miss:sqrt(d)}
     if(!d)break
   }
   return tri
 }
 return {hit,tris}
}
// Full contact at lips, virtually no effect on the immobile part of the
// tarsal margin, strongest transfer on cheek, laryngeal and mental pads.
import {positions} from '../filament-data.mjs'
function embed(mesh,surface,head,include){
 const {sx,sy}=head
 const skin=mesh.userData.portraitPiece==='face'
 const g=mesh.geometry
 const {fibre,follicle}=g.attributes
 const p=g.userData.bindPosition||g.attributes.position
 const shapes=positions(mesh)
 const cry=shapes?.[mesh.morphTargetDictionary?.Cry]
 const blink=shapes?.[mesh.morphTargetDictionary?.Blink]
 const native=skin&&sx<0
 const ix=skin?sx*1000:1000,iy=skin?sy*1000:1000
 const ids=[],coef=[]
 for(let i=0,end;i<p.count;i=end){
   end=i+1
   if(fibre)while(end<p.count&&(follicle?follicle.getX(i)===follicle.getX(end):(end%2===1||fibre.getW(end)>.00001)))end++
   const x=p.getX(i)*ix-(skin?2:0),u=abs(x)
   const y=(skin?1570.71:1655.71)-(p.getY(i)-(native?.111765703:0))*iy
   const z=(p.getZ(i)+(native?.010651681:0))*ix-(skin?9:0)
   if(z<15||u>67||y< -58||y>101)continue
   const cheek=oval(u-35,y-26,24,26)
   const mouth=(1-ease(u,16,25))*(1-ease(abs(y-61),4,12))
   const lip=abs(y-61)<5&&u<22
   const isEye=abs(u-31.62)<15.9&&abs(y)<8.3
   const B=blink?-blink.getY(i)*iy:0
   const sheet=lip?(cry?-cry.getY(i)*iy>2.3:y>60.7)?1:-1:isEye?(B>0?-1:1):0
   let y0=y
   if(lip){
     const seam=60.85-1.16*bell(u-10,5.9)+1.56*bell(u-21,4.8)
     y0=sheet>0?max(y,seam+.8):min(y,seam-.8)
   }
   if(isEye){
     const t=sqrt(max(0,1-((u-31.62)/13.48)**2))
     y0=sheet<0?min(y,1.42-5.42*t):max(y,1.42+3.86*t)
   }
   const h=surface.hit(x,y0,sheet)
   if(!h)continue
   const fade=ease(z,24,62)*ease(y,-58,-37)*(1-ease(y,88,101))*(1-ease(u,49,65))
   const orbit=oval(u-32,y,17.3,9.1)
   const ridge=oval(u-19,y+14,24,7)
   const jaw=oval(u-24,y-72,28,16)
   const core=oval(u,y-21,12,15)
   const lidEase=isEye?mix(1,.125,ease(abs(B),1.3,5.6)):.98
   const impact=clamp(.69+.294*cheek+.135*jaw-.366*mouth-.34*core-.17*ridge-.171*orbit)
   const w=fade*lidEase*impact*(1-ease(h.miss,1.4,4.74))
   if(w<.001)continue
   ids.push(i*3,end*3,h.i*stride,h.j*stride,h.k*stride)
   coef.push(h.a,h.b,h.c,w)
 }
 const ref=Uint32Array.from(ids),bc=Float32Array.from(coef)
 // The skin shader uses pressure and two strain components. Their
 // scale is already applied in transport, so no weight lane is needed.
 if(skin&&!stresses.has(mesh))stresses.set(mesh,new BufferAttribute(new Float32Array(3*p.count),3).setUsage(DynamicDrawUsage))
 if(skin)stressRegion(mesh,mask=>{for(let k=0;k<ref.length;k+=5)mask[ref[k]/3]=1})
 const stain=skin?stresses.get(mesh):null
 const tx=1/ix,ty=-1/iy,sgnX=sign(tx),sgnY=sign(ty)
 const stainArr=stain?.array
 // Hidden tracking advances the muscles, but the reverse shot is the
 // first to touch the skin embedding, pressure and fibre attachments.
 include?.(ref,bc,stainArr)
 return function transport(field,gain){
   const g=mesh.geometry
   if(stain&&g.attributes.faceStress!==stain)g.setAttribute('faceStress',stain)
   const pos=g.attributes.position.array
   const normals=skin?g.attributes.normal.array:null
   const len=ref.length
   if(skin){
     for(let k=0,s=0;k<len;k+=5,s+=4){
       const v=ref[k],i=ref[k+2],j=ref[k+3],l=ref[k+4]
       const a=bc[s],b=bc[s+1],c=bc[s+2],w=bc[s+3]*gain
       const wx=tx*w,wy=ty*w
       pos[v]+=wx*(field[i]*a+field[j]*b+field[l]*c)
       pos[v+1]+=wy*(field[i+1]*a+field[j+1]*b+field[l+1]*c)
       pos[v+2]+=wx*(field[i+2]*a+field[j+2]*b+field[l+2]*c)
       const nx=normals[v]*sgnX,ny=normals[v+1]*sgnY,nz=normals[v+2]*sgnX
       const gz=w*sgnX,gy=w*sgnY
       const d4=field[i+4]*a+field[j+4]*b+field[l+4]*c
       const d8=field[i+8]*a+field[j+8]*b+field[l+8]*c
       normals[v]-=gz*(nx*d4+ny*(field[i+5]*a+field[j+5]*b+field[l+5]*c)+nz*(field[i+6]*a+field[j+6]*b+field[l+6]*c))
       normals[v+1]-=gy*(nx*(field[i+7]*a+field[j+7]*b+field[l+7]*c)+ny*d8+nz*(field[i+9]*a+field[j+9]*b+field[l+9]*c))
       stainArr[v]=w*(field[i+3]*a+field[j+3]*b+field[l+3]*c)
       stainArr[v+1]=-w*d4
       stainArr[v+2]=-w*d8
     }
     g.attributes.position.needsUpdate=true
     g.attributes.normal.needsUpdate=true
     stain.needsUpdate=true
   }else{
     for(let k=0,s=0;k<len;k+=5,s+=4){
       const v=ref[k],end=ref[k+1],i=ref[k+2],j=ref[k+3],l=ref[k+4]
       const a=bc[s],b=bc[s+1],c=bc[s+2],w=bc[s+3]*gain
       const dx=tx*w*(field[i]*a+field[j]*b+field[l]*c)
       const dy=ty*w*(field[i+1]*a+field[j+1]*b+field[l+1]*c)
       const dz=tx*w*(field[i+2]*a+field[j+2]*b+field[l+2]*c)
       for(let r=v;r<end;r+=3){pos[r]+=dx;pos[r+1]+=dy;pos[r+2]+=dz}
     }
     g.attributes.position.needsUpdate=true
   }
 }
}

export function binding(model,actor,head,include){
 const surface=indexer(model)
 const {n,fit}=model
 const fields=new Float32Array(stride*n)
 const output=actor.parts.filter(o=>['face','beard','contact','cilia'].includes(o.userData.portraitPiece))
   .map(o=>embed(o,surface,head,include))
 include?.(fields)
 const scale=new Float32Array(n)
 for(const f of surface.tris){scale[f.i]++;scale[f.j]++;scale[f.k]++}
 function resolve(p,gain=1,sample=model){
   const {delta,stress,chrono}=sample
   const start=performance.now()
   fields.fill(0)
   // A one-ring average damps the visible material-cell boundaries.
   for(let i=0;i<n;i++){
     const row=fit.mesh[i]
     const a=3*i
     let x=0,y=0,z=0
     const b=fit.sections[i]
     for(let k=0;k<row.length;k++){
       const o=row[k]*3
       x+=delta[o];y+=delta[o+1];z+=delta[o+2]
     }
     const q=1/row.length
     const r=b.role?.77:.52
     const X=mix(q*x,delta[a],r),Y=mix(q*y,delta[a+1],r),Z=mix(q*z,delta[a+2],r)
     const bound=2.365-.63*b.nearMouth-.861*b.orbit-.33*b.brow
     const soften=1/sqrt(1+(X*X+Y*Y+Z*Z)/(bound*bound))
     fields[i*stride]=X*soften
     fields[i*stride+1]=Y*soften
     fields[i*stride+2]=Z*soften
     fields[i*stride+3]=clamp(1-stress[4*i]+.13*stress[4*i+1],-.4,.42)
   }
   for(const tri of surface.tris){
     const {i,j,k,x,y,u,v,w}=tri
     const a=i*stride,b=j*stride,c=k*stride
     for(let z=0;z<3;z++){
       const l=(fields[b+z]-fields[a+z])*w,r=(fields[c+z]-fields[a+z])*w
       const dx=clamp(l*v-r*y,-.52,.52),dy=clamp(r*x-l*u,-.52,.52)
       fields[a+4+z]+=dx;fields[b+4+z]+=dx;fields[c+4+z]+=dx
       fields[a+7+z]+=dy;fields[b+7+z]+=dy;fields[c+7+z]+=dy
     }
   }
   for(let i=0;i<n;i++){
     const w=1/max(1,scale[i])
     for(let j=4;j<stride;j++)fields[i*stride+j]*=w
   }
   for(const paint of output)paint(fields,gain)
   p.simulated=gain
   chrono.write=performance.now()-start
 }
 return {resolve,fields}
}
