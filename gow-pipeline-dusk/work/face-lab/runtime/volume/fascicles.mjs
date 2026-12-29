// Origin, path and insertion in Abhimanyu socket mm. Third coordinate
// is depth as a fraction of the local layer thickness. Shoulder / jaw
// anchors are tissue insertions rather than external animation controls.
// Each side has its own recruitment. The original animation is the score.
import {clamp} from '../math.mjs'
const {abs,exp,sqrt,min,max}=Math
// width, axial stiffness (kPa), maximum shortening, route
const tracts=[
 ['Medial frontalis',7.4,26,.23,[[11,-52,.42],[10,-34,.34],[12,-18,.23],[15,-13,.17]]],
 ['Lateral frontalis',8.7,21,.22,[[36,-53,.53],[38,-32,.34],[41,-16,.19]]],
 ['Corrugator supercilii',4.9,47,.24,[[3,-13.4,.78],[13,-14.1,.41],[23,-18.8,.23],[31,-20.2,.13]]],
 ['Procerus',4.7,30,.21,[[3.2,1.7,.61],[3.8,-8.1,.48],[4.9,-20.1,.23]]],
 ['Depressor supercilii',3.1,25,.2,[[10,1,.67],[12,-6.6,.42],[15,-14.1,.13]]],
 ['Orbital orbicularis oculi',5.2,29,.22,[[14,-1,.54],[20,-10.2,.39],[31,-12.1,.29],[44,-9,.34],[49.6,-1.6,.35],[47,7,.31],[39,12.7,.33],[27,13.1,.36],[16,7,.51]]],
 ['Upper palpebral',2.72,14,.17,[[16,0,.39],[24,-4,.37],[31.9,-5.3,.34],[41,-2.9,.34],[46,1.1,.44]]],
 ['Lower palpebral',3.1,21,.185,[[16,2,.45],[23,5.5,.37],[33,6.41,.29],[40,5.48,.31],[46,1.8,.42]]],
 ['Levator labii superioris alaeque nasi',3.94,41,.22,[[13,6,.78],[14,18,.49],[15.6,32.3,.32],[11.3,47,.22],[8.3,54,.32]]],
 ['Nasalis transverse',3.4,28,.147,[[4,23,.36],[10,29,.43],[16.2,33.7,.38],[19,40,.54]]],
 ['Dilator naris',3,22,.17,[[21,39,.67],[17,37,.29],[13.5,32,.19]]],
 ['Levator labii superioris',4.24,32,.22,[[25,12.7,.82],[23,26,.64],[18.4,43,.39],[12,54,.22]]],
 ['Zygomaticus minor',4.6,40,.22,[[39,15,.79],[32,27,.47],[24,40,.37],[16.3,53,.23]]],
 ['Zygomaticus major',5.16,55,.226,[[50,17,.74],[42,28,.56],[31,43,.34],[21.1,57,.31]]],
 ['Levator anguli oris',4.28,37,.23,[[24,31,.84],[23,43,.62],[22.4,57.9,.43]]],
 ['Risorius',3.9,24,.2,[[53,49,.36],[42,52,.28],[32,56,.31],[21,60,.37]]],
 ['Buccinator',8.75,20,.234,[[52,36,.81],[43,47,.71],[33,52,.7],[22,59,.53]]],
 ['Orbicularis oris peripheral',4.76,32,.229,[[0,50.4,.43],[10.3,51,.41],[17.4,54,.43],[23.7,59,.49],[21.4,65.2,.47],[14,70,.31],[0,72,.28]]],
 ['Orbicularis oris marginal',2.47,38,.203,[[0,57.3,.29],[10,56.3,.34],[17,59.2,.22],[20.98,61.8,.32],[15.3,63.8,.26],[8.7,64.4,.23],[0,65.6,.3]]],
 ['Depressor anguli oris',4.87,35,.25,[[34,84,.84],[28,73,.57],[22.6,61.6,.32]]],
 ['Depressor labii inferioris',4.5,30,.22,[[22,85,.72],[15,73,.43],[10,65,.23]]],
 ['Mentalis',5.82,38,.242,[[6.7,70.6,.91],[7.2,78,.49],[6.6,87,.24]]],
 ['Masseter',9.64,59,.167,[[56,19,.76],[55,40,.72],[51,58,.68],[43,76,.73]]],
 ['Platysma',7.15,17,.135,[[19,93,.35],[27,82,.29],[36,73,.22],[38,63,.21]]],
]
export const names=tracts.map(row=>row[0])
export function controls(p,arr){
 const {Squint:S=0,Brace:A=0,Guard:G=0,Vigil:V=0,Settle:T=0,Release:R=0}=p.source
 const C=clamp(p.jaw),B=p.blink,F=p.furrow,H=p.flinch
 const bite=p.clench,N=p.flare,hold=p.hold,load=p.drive,O=p.pressure
 for(let side=0;side<2;side++){
   const sign=side?'L':'R',cheek=p['cheek'+sign],rim=p['squeeze'+sign],alar=p['nose'+sign]
   const on=[
     .122*V+.061*R, .104*V+.088*H, .72*F+.25*p.knit,
     .45*F+.29*A+.312*H, .2*F+.16*A,
     .38*S+.5*rim+.201*B+.173*H, .535*B+.32*rim, .26*B+.58*rim+.32*cheek,
     .726*alar+.16*C+.10*cheek, .147*A+.302*alar, .78*N+.17*C,
     .711*alar+.205*C+.064*G, .16*G+.228*cheek+.143*H,
     .107*G+.408*cheek+.156*H, .229*cheek+.068*V, .087*G+.198*C+.121*A,
     .286*hold+.362*O+.114*load, .537*O+.188*hold+.103*G+.112*N,
     .729*O+.059*G+.096*p.contact,
     .129*G+.232*H+.125*A, .322*C+.121*H+.069*G, .617*p.chin+.289*O+.089*A,
     .069*(1-C)+.78*bite+.123*O, .223*load+.116*T+.112*C
   ]
   for(let j=0;j<24;j++)arr[side*24+j]=clamp(on[j])
 }
}
// Turn a fascicle into a swept tube. Select two strongest directions
// independently per element so crossing muscles can contract together.
export function weave(nodes,elements,write,front){
 const paths=[]
 for(const side of [-1,1])for(let i=0;i<tracts.length;i++){
   const [,width,strength,short,guide]=tracts[i]
   const route=guide.map(([x,y,d])=>{
     const {z,depth}=front(x*side,y)
     return [x*side,y,z-d*depth]
   })
   const path=[]
   for(let j=1;j<route.length;j++){
     const [x,y,z]=route[j-1],q=route[j]
     const dx=q[0]-x,dy=q[1]-y,dz=q[2]-z
     const len=Math.hypot(dx,dy,dz)
     path.push({x,y,z,dx:dx/len,dy:dy/len,dz:dz/len,len})
   }
   const id=(side<0?0:24)+i+1
   const ax=route.map(p=>p[0]),ay=route.map(p=>p[1])
   paths.push({id,width,strength,short,path,x0:min(...ax)-width*1.9,x1:max(...ax)+width*1.9,y0:min(...ay)-width*1.9,y1:max(...ay)+width*1.9})
 }
 const totals=new Uint32Array(48)
 for(let i=0;i<elements.length;i+=4){
   let x=0,y=0,z=0
   for(let l=i;l<i+4;l++){
     const k=elements[l]*16
     x+=nodes[k];y+=nodes[k+1];z+=nodes[k+2]
   }
   x*=.25;y*=.25;z*=.25
   let top=0,next=0
   const slot=i*3
   for(const a of paths){
     if(x<a.x0||x>a.x1||y<a.y0||y>a.y1)continue
     let r2=3.72*a.width*a.width,closest
     for(const f of a.path){
       const X=x-f.x,Y=y-f.y,Z=z-f.z
       const t=clamp(X*f.dx+Y*f.dy+Z*f.dz,0,f.len)
       const r=(X-t*f.dx)**2+(Y-t*f.dy)**2+1.54*(Z-t*f.dz)**2
       if(r<r2){r2=r;closest=f}
     }
     if(!closest)continue
     const amount=a.strength*exp(-r2/(a.width*a.width))
     if(amount<next||amount<1.12)continue
     let k=slot+6
     if(amount>=top){
       if(top>0)write.copyWithin(k,slot,slot+6)
       next=top;top=amount;k=slot
     }else next=amount
     write[k]=a.id;write[k+1]=closest.dx;write[k+2]=closest.dy;write[k+3]=closest.dz
     write[k+4]=amount*.001;write[k+5]=a.short
   }
   for(let q=slot;q<slot+12;q+=6)if(write[q])totals[write[q]-1]++
 }
 return totals
}
