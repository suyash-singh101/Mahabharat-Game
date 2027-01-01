import {skullMotion} from './inertia.mjs'
import reference from './reference.mjs'
import studio from './studio.mjs'
import live from './live.mjs'
import crowd from './crowd.mjs'
import {clamp,ease,bell,mix,oval} from '../math.mjs'
import {atlas} from '../follicles.mjs'
import {controls,weave,names} from './fascicles.mjs'
const {abs,max,min,sqrt,exp,hypot,round}=Math
export const resolutions={
 reference:{table:reference,hz:480,sweeps:4},studio:{table:studio,hz:180,sweeps:3},
 live:{table:live,hz:120,sweeps:2},crowd:{table:crowd,hz:90,sweeps:2}
}
function properties(x,y,z){
 const u=abs(x)
 const brow=oval(u-19,y+15,29,9)
 const cheek=oval(u-39,y-33,22,25)
 const glabella=oval(u-5,y+6,10,13)
 const temple=oval(u-53,y-39,14,24)
 const absEye=abs(u-31.62)
 const orbit=(1-ease(absEye,9.15,19))*bell(y-.9,8.5)
 const nose=oval(u,y-21,13.1,24)
 const ala=oval(u-13,y-34.4,6.2,7.1)
 const chin=oval(u,y-84,24,21)
 const seam=oval(u,y-61,22,9.6)
 const nearMouth=(1-ease(u,17,26))*(1-ease(abs(y-61),6,14))
 const bone=clamp(nose+.68*ala+.23*glabella)
 const patch=1-ease(y,-29,-12)
 const base=7.8-2.4*patch+7.24*cheek+4.86*temple+6.41*chin+3.79*seam+1.9*brow
 const depth=mix(mix(base,7.2,nearMouth),2.06,clamp(1.17*orbit))
 const line=ease(y,57,73)
 const lower=ease(y,60,63)
 const jaw=mix(line,lower,nearMouth)
 // Anchor the inner layer to the skull with enough tangential slip for
 // cheek and forehead glide. Leave the lid and opposing free lip edges mobile.
 const rim=clamp(1-ease(max(0,absEye-9.4),.5,6.6))*(1-ease(abs(y-1),3.5,9.4))
 const weight=clamp(1-.82*orbit-.941*nearMouth)
 const margin=ease(u,52,66)+ease(y,87,101)+(1-ease(y,-59,-42))
 return {x,y,z,u,depth,jaw,cheek,temple,nose,ala,chin,brow,glabella,seam,nearMouth,
   orbit,bone,rim,weight,margin:clamp(margin)}
}
function layout(table,skin){
 const {xy,faces,layers,contact}=table
 const n=xy.length/2
 const seg=[],edges=[],used=new Set()
 const mesh=Array.from({length:n},()=>[])
 const ids=[]
 for(let i=0;i<faces.length;i+=3){
   const [a,b,c]=[faces[i],faces[i+1],faces[i+2]].sort((x,y)=>x-y)
   for(const [s,t] of [[a,b],[b,c],[a,c]]){
     const id=s*n+t
     if(used.has(id))continue
     used.add(id)
     mesh[s].push(t);mesh[t].push(s)
     edges.push(s,t)
   }
   for(let j=0;j<layers;j++){
     const p=a+j*n,q=b+j*n,r=c+j*n
     ids.push(p,q,r,r+n,p,q,q+n,r+n,p,p+n,q+n,r+n)
   }
 }
 const roles=new Int8Array(n)
 for(const [a,b,i] of contact){roles[a]=i?-1:-2;roles[b]=i?1:2}
 let misses=0
 const sections=[]
 for(let i=0;i<n;i++){
   const x=xy[2*i],y=xy[2*i+1],u=abs(x)
   const lid=abs(roles[i])===1
   const lip=abs(roles[i])===2
   let pick=skin.sample(x,y)
   if(lid||lip){
     const sign=Math.sign(roles[i])
     let shift=0
     do{
       pick=skin.sample(x,y+sign*shift)
       if(pick&&pick.z>(lip?78:70))break
       shift+=.4
     }while(shift<4.6)
   }
   let depth=pick?.z??0
   if(abs(u-31.62)<16.5&&abs(y)<10){
     const radius=17.28
     const plane=63.85+sqrt(max(0,radius*radius-(u-31.62)**2-y*y))
     depth=max(plane,depth)
   }
   if(!pick)misses++
   sections.push({...properties(x,y,depth),pick,role:roles[i]})
 }
 // Remove undercuts from the material lattice. Fine relief stays on the
 // actual render mesh. Smooth the subdermal reference to avoid pinched tets.
 for(let step=0;step<2;step++){
   const depths=sections.map(v=>v.z)
   for(let i=0;i<n;i++){
     const p=sections[i],row=mesh[i]
     const other=row.reduce((a,j)=>a+depths[j],0)/row.length
     p.z=mix(p.z,other,p.role?.162:p.z<15?.91:.243)
   }
 }
 function front(x,y){
   const hit=skin.sample(x,y)
   if(hit&&hit.z>58)return properties(x,y,hit.z)
   let best=Infinity,q
   for(const p of sections){
     const d=(p.x-x)**2+(p.y-y)**2
     if(d<best){q=p;best=d}
   }
   return q
 }
 return {edges,ids,sections,roles,front,misses,mesh}
}

// Young's modulus in kPa, Poisson ratio, viscous relaxation time in s,
// density in kg/m³. These are material proxies, not a scan of this actor.
export const tissue={
 fat:[3.6,.452,.0018,934],muscle:[7.3,.461,.0014,1052],lid:[4.4,.443,.0012,1020],
 lip:[6.85,.457,.0015,1030],forehead:[8.6,.439,.0022,1040],
 masseter:[14.1,.45,.0021,1070],cartilage:[27.5,.428,.0023,1090],
 nasal:[14.3,.436,.0018,1060],dermis:[10.7,.446,.0016,1045],chin:[8.12,.46,.0019,1022]
}
function propertiesOf(x,y,f){
 const u=abs(x)
 if(abs(u-31.62)<16.21&&abs(y-1)<8.8)return 'lid'
 if(u<22&&abs(y-61)<10)return 'lip'
 if(y>19&&y<40&&u>8&&u<17.2)return 'cartilage'
 if(u<12.2&&y<36&&y>-6)return 'nasal'
 if(y< -12.6)return 'forehead'
 if(u>43&&y>20&&y<73&&f>.38)return 'masseter'
 if(y>74&&u<27)return 'chin'
 if(f<.223)return 'dermis'
 if(y>7&&y<65&&u>25&&u<51&&f<.73)return 'fat'
 return 'muscle'
}
function anatomical(model,tbl,layout,options={}){
 const {sections,roles,mesh}=layout
 const {weights,ids,params,stiff,edges,wasm,n}=model
 const step=tbl.layers
 const detailScale=3012/n
 const area=new Float32Array(n)
 const totals={}
 for(let i=0;i<tbl.faces.length;i+=3){
   const [a,b,c]=[tbl.faces[i],tbl.faces[i+1],tbl.faces[i+2]],u=sections[a],q=sections[b],r=sections[c]
   const size=abs((q.x-u.x)*(r.y-u.y)-(q.y-u.y)*(r.x-u.x))/6
   area[a]+=size;area[b]+=size;area[c]+=size
 }
 for(let i=0;i<n;i++){
   const p=sections[i],{x,y,z,u,margin,depth,orbit,nose,jaw,weight,cheek,temple,nearMouth,brow,chin}=p
   let dx=0,dy=0
   for(const j of mesh[i]){
     const q=sections[j],s=(q.z-p.z)/((x-q.x)**2+(y-q.y)**2)
     dx+=(x-q.x)*s;dy+=(y-q.y)*s
   }
   dx*=2/mesh[i].length;dy*=2/mesh[i].length
   const length=hypot(dx,dy,1)
   const cap=roles[i]!==0
   for(let j=0;j<=step;j++){
     const t=j/step,k=i+j*n
     const inner=j===step,skin=j===0,r=z-depth*t
     const jawBand=nearMouth?mix(jaw,roles[i]>0?1:roles[i]<0?0:jaw,nearMouth):jaw
     const glide=inner?(.065+.89*weight*(1-.204*cheek)):0
     const areaScale=clamp(area[i]/7,.27*detailScale,2.3*detailScale)
     const strength=areaScale*(.63+.37*(1-margin))
     const goal=skin?(.017+.007*nose+.013*orbit+.008*brow+.012*nearMouth+.009*chin+.078*cap+.037*margin):inner?.0022:.0016
     const kN=glide*(.143+.078*nose+.041*chin+.131*margin)
     const kT=glide*(.0019+.005*nose+.013*chin+.097*margin)
     const eye=abs(u-31.62)<16&&abs(y)<9.6
     const R=hypot(u-31.62,y,r-63.85)
     const globe=eye&&R>13.91?min(R-.042,16.46):0
     const arch=inner&&u<27&&y>42&&y<75?(y>61? -1:1)*min(r+.022*x*x-.1,y>61?81.3:84.4):0
     const blend=clamp(t*(1-.69*nearMouth-.83*orbit-.24*cheek))
     const follow=clamp(.65+.315*nearMouth+.21*orbit-.27*cheek+.117*chin+.076*brow)
     weights.set([x,y,r,goal*strength*(cap?1:options.bind??1),dx/length,dy/length,1/length,kN*strength,kT*strength,jawBand,globe,arch,
       follow,blend,0,cap||orbit>.62?1:0],16*k)
   }
 }
 for(let k=0;k<ids.length;k+=4){
   let x=0,y=0,d=0
   for(let j=k;j<k+4;j++){x+=weights[16*ids[j]];y+=weights[16*ids[j]+1];d+=Math.floor(ids[j]/n)}
   const name=propertiesOf(x*.25,y*.25,d*.25/step)
   totals[name]=(totals[name]||0)+1
   const [young,nu,eta,rho]=tissue[name]
   const mu=young*.0005/(1+nu)
   params.set([mu,mu/(1-2*nu),eta,rho],k)
 }
 for(let i=0;i<edges.length;i+=2){
   const a=sections[edges[i]],b=sections[edges[i+1]]
   stiff[i/2]=.0095-.0042*(a.orbit+b.orbit)*.5+.0035*max(a.brow,b.brow)
 }
 for(const [a,b,type] of tbl.contact){
   wasm.pair(a,b,type?0:1,(type?.234:.361)*sqrt(detailScale))
 }
 return totals
}

// Create one instance per simulated character. Memory is linear and the
// per-substep loop crosses the JS / WebAssembly boundary exactly once.
export function body(code,face,level='live',options={}){
 const t0=performance.now()
 // Material tuning from the dense and live replay sweeps. The surface
 // still receives the same authored target at contact and bony anchors.
 options={stiffness:2.45,shortening:1.36,bind:.52,...options}
 const quality=resolutions[level]
 const tbl=quality.table
 const skin=atlas(face),fit=layout(tbl,skin)
 const wasm=new WebAssembly.Instance(code).exports
 const n=fit.sections.length,N=n*(tbl.layers+1),T=fit.ids.length/4,E=fit.edges.length/2
 wasm.init(n,tbl.layers,T,E)
 function buffer(i,size,type=Float32Array){return new type(wasm.memory.buffer,wasm.address(i),size)}
 const links=()=>{
   const w={wasm,n,N,T,weights:buffer(0,16*N),ids:buffer(1,4*T,Uint32Array),params:buffer(2,T*4),
     fibres:buffer(3,12*T),edges:buffer(4,E*2,Uint32Array),stiff:buffer(5,E),drive:buffer(6,n*3),input:buffer(7,65),
     points:buffer(8,N*3),stress:buffer(9,4*N),baseline:buffer(10,3*N),report:buffer(11,48),
     velocity:buffer(12,3*N),J:buffer(13,T)}
   return w
 }
 const setup=links()
 setup.ids.set(fit.ids);setup.edges.set(fit.edges)
 const materials=anatomical(setup,tbl,fit,options)
 const counts=weave(setup.weights,setup.ids,setup.fibres,fit.front)
 for(let i=0;i<setup.fibres.length;i+=6){
   setup.fibres[i+4]*=options.stiffness??1
   setup.fibres[i+5]*=options.shortening??1
 }
 const bad=wasm.bake()
 if(bad)throw Error('Flat volume element '+bad)
 const data=links() // bake allocates the element stars and can grow memory
 const {input,drive,points,baseline,weights,report}=data
 const size=wasm.memory.buffer.byteLength
 const signature={revision:'tissue-2',n,N,T,E,level,misses:fit.misses,materials,paths:counts.reduce((sum,v)=>sum+Number(v>0),0),
   counts:[...counts],nFibres:report[3],mm3:report[0],bytes:size,hz:quality.hz,iters:quality.sweeps,buildMs:performance.now()-t0}
 const evaluate=attachments(face,fit,skin)
 const delta=new Float32Array(n*3)
 const motion=skullMotion(options.socket),fControls=input.subarray(5,53)
 let dtCarry=0,ready=false,clock=-1,scene
 const chrono={compute:0,motion:0,steps:0,write:0,startup:0,frames:0}
 function reset(){motion.reset();wasm.clear();ready=false;clock=-1;dtCarry=0}
 function advance(p,s,settings={},hidden=false){
   const now=s.elapsed??s.time??0
   const dt=now-clock
   const jump=!ready||scene!==s.id||dt<0||dt>.212||settings.jump
   const hz=settings.hz||quality.hz
   let k=jump?1:round((dtCarry+dt)*hz)
   if(!jump&&dt===0)return
   dtCarry=jump?0:dtCarry+dt-k/hz
   clock=now;scene=s.id
   if(!k)return
   const start=performance.now()
   input[0]=p.hingeSin||0;input[1]=p.hingeCos||0;input[2]=p.contact;input[3]=p.blink;input[4]=p.pressure
   const acc=motion.sample(dt,jump,settings.inertia??1,settings.matrix)
   input.set(acc,53)
   chrono.acceleration=hypot(acc[0],acc[1],acc[2])*.001
   controls(p,fControls)
   if(settings.muscles!=null)for(let j=0;j<48;j++)fControls[j]*=settings.muscles
   evaluate(drive)
   const pose=performance.now()
   // A hidden cut can settle over the next regular ticks. A visible
   // discontinuity still needs the full equilibrium solve immediately.
   wasm.run(k,1/hz,jump&&!hidden?(settings.relax||16):(settings.sweeps||quality.sweeps),+Boolean(jump))
   const done=performance.now()
   for(let i=0;i<n;i++){
     delta[3*i]=points[3*i]-weights[16*i]-baseline[3*i]
     delta[3*i+1]=points[3*i+1]-weights[16*i+1]-baseline[3*i+1]
     delta[3*i+2]=points[3*i+2]-weights[16*i+2]-baseline[3*i+2]
   }
   chrono.compute=done-pose;chrono.motion=pose-start;chrono.steps=k
   if(jump)chrono.startup=chrono.compute
   else chrono.frames++
   ready=true
 }
 function stats(){
   wasm.measure()
   return {minJ:report[6],maxJ:report[7],volume:report[8],absJ:report[9],volumeRms:report[10],inversions:report[11],
     peak:report[12],mean:report[13],vmax:report[5],...chrono}
 }
 return {...data,fit,tbl,advance,reset,stats,signature,chrono,delta}
}

// Evaluate authored + lab geomorphs on the material samples. Eye/lip edges
// use their own sheet. A tarsal margin is a sliding boundary, so its free
// edge receives only the tissue component of the fast blink excursion.
function attachments(face,fit,skin){
 const n=fit.sections.length
 const active=new Map(),list=[],obs=[]
 function id(i){
   if(!active.has(i)){active.set(i,list.length*3);list.push(i)}
   return active.get(i)
 }
 for(let j=0;j<n;j++){
   const m=fit.sections[j],a=m.pick
   if(!a)continue
   const rim=m.orbit
   const filter=m.role&&abs(m.role)===1?.432:1-.47*rim
   obs.push({a:id(a.a),b:id(a.b),c:id(a.c),l:a.l,r:a.f,s:a.h,w:filter,k:j*3})
 }
 const ids=Uint32Array.from(list),d=new Float32Array(ids.length*3)
 const morph=face.geometry.morphAttributes.position.map(t=>t.array)
 const {sx,sy,rest}=skin
 return out=>{
   const weights=face.morphTargetInfluences
   const arr=face.geometry.attributes.position.array
   for(let i=0;i<ids.length;i++){
     const k=ids[i]
     let x=arr[k]-rest[k],y=arr[k+1]-rest[k+1],z=arr[k+2]-rest[k+2]
     for(let j=0;j<morph.length;j++){
       const w=weights[j]
       if(!w)continue
       const src=morph[j]
       x+=src[k]*w;y+=src[k+1]*w;z+=src[k+2]*w
     }
     d[3*i]=x*1000*sx;d[3*i+1]=-y*1000*sy;d[3*i+2]=z*1000*sx
   }
   for(const {a,b,c,l,r,s,w,k} of obs){
     out[k]=w*(d[a]*l+d[b]*r+d[c]*s)
     out[k+1]=w*(d[a+1]*l+d[b+1]*r+d[c+1]*s)
     out[k+2]=w*(d[a+2]*l+d[b+2]*r+d[c+2]*s)
   }
 }
}

// Recorded samples already contain the entire solution on the outside
// boundary. Only its chart, interpolation, normals and live contact solve
// are needed for playback. No hidden dense solver is run in this path.
export function surfaceModel(signature,face){
 const {n,level}=signature,tbl=resolutions[level]?.table
 if(!tbl||tbl.xy.length!==n*2)throw Error('Rebake facial volume for the current topology')
 const fit=layout(tbl,atlas(face))
 return {n,tbl,fit,delta:new Float32Array(3*n),stress:new Float32Array(4*n),
   signature,chrono:{compute:0,write:0,steps:0,sample:true}}
}
