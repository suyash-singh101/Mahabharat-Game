// The princes at the entrance share their garments and floral garlands,
// but use two opposite shoulder wraps. Rig the cloth in the bowman's
// unposed frame and bind it before making any of the size reductions.
import {Forge,metals as m} from '../champions-forge.mjs'
const {sin,cos,sqrt,PI}=Math
const smooth=(x,a,b)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3.-2.*k)}

export function rajanya(actor,id){
 const body=actor.group.getObjectByProperty('isSkinnedMesh',true)
 const suit=new Forge(body),side=id===4?-1:1
 const garment=id===3?m.silk:m.garnet
 const blend=(x,y,z)=>.68*(1.-smooth(y,987,1164))
 suit.bind('Chest',undefined,'Spine',blend)
 function shoulder(t,u){
   const s=u-.5
   const y=1427-481*t+32*s*sin(PI*t)+12*cos(PI*t)
   const a=.798-2.04*t+.79*s
   const pleat=sin(21.8*u+.922*sin(5*t)+2.73*t)
   const edge=7.*(1.-(1.-smooth(y,1398,1443))**2)
   const push=7+5*pleat+13*sin(PI*t*1.45)**2
   const width=194+32*smooth(y,1119,1212)
   const hx=sin(a)*width+14*sin(PI*t)
   const z=cos(a)*(173+push-86*smooth(y,1309,1443))+edge-47*smooth(y,1412,1440)
   return [side*hx,y,z]
 }
 suit.grid(19,30,(i,j,u,t)=>{
   const edge=Math.min(i,18-i)
   return [shoulder(t,u),edge===1||edge===3?m.gold:edge===0?m.wine:garment,
    .76+.27*sin(21.8*u+.922*sin(5*t)+2.73*t)]
 },false,side<0)
 // A double garland. Blossom and gold beads follow the contour all the
 // way over the collar. The dark cord remains visible between the petals.
 function trail(t,j=0){
   const y=1094+303*t*t+j*(58-43*t*t)
   const x=143*t+7*sin(t*PI)+11*t*j
   const R=210+10*smooth(y,1171,1228)
   const z=195*sqrt(1-(x/R)**2)-61*smooth(y,1296,1417)+16*(1-t*t)
   return [x,y,z+6*j]
 }
 for(let i=0;i<2;i++){
   const count=i?43:59
   const path=Array.from({length:count},(_,j)=>[...trail(2*j/(count-1)-1,i),i?5.3:9])
   suit.tube(path,i?m.gold:m.ash,5)
   for(let k=0;k<count;k++){
     const s=2*k/(count-1)-1
     const t=Math.sign(s)*Math.abs(s)**.712
     const p=trail(t,i),b=Math.abs(k-((count-1)>>1))
     const r=i?8:14.3+2.7*cos(1.61*k)
     const dye=i?b%4?m.gold:m.light:b%9===4?m.garnet:b%9<4?m.saffron:m.ivory
     suit.bead(p,r,.98*r,.82*r,dye,6,3)
     if(!i&&b%3===1){
       const [x,y,z]=p
       suit.bead([x+4.8*cos(k),y+5.4*sin(k),z+r*.85],6,6,5,b%9<4?m.silk:m.gold,5,3)
     }
   }
 }
 suit.bead([0,1095,226],38,43,14,m.gold,12,6)
 suit.bead([0,1095,239],25,31,7,m.wine,10,5)
 suit.bead([0,1095,245],12,18,5,m.light,8,5)
 suit.attach(body.parent,body,'Princes • scarlet',true).set(false,false)
}
