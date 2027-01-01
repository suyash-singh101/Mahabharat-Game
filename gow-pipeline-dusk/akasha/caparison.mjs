import {buildSteps,finishSteps} from './loading.mjs'
import {pillion} from './pillion.mjs'
import {nails} from './pads.mjs'
import {bridle} from './bridle.mjs'
import {carve} from './ivory.mjs'
import {proboscis} from './karin.mjs'
import {stitch} from './annulus.mjs'
import {elephantEye,elephantBlink} from './orbit.mjs'
import {gilt} from './gilt.mjs'
import {litter} from './howdah.mjs'
import {jhool} from './jhool.mjs'
import * as T from 'three'
import {Forge,metals as m,TAU,frame} from '../champions-forge.mjs'

const {sin,cos,abs,PI}=Math
const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))

// The armour follows the brow profile measured in the sculpt's bind pose.
// The rigid pieces share the skull, the tower and its canopy the thorax.
export const armour=(...args)=>finishSteps(armourSteps(...args))
export const buildArmour=(...args)=>buildSteps(armourSteps(...args))
function* armourSteps(bull,variant,tower,full=true){
 const g=new Forge(bull)
 const trim=variant?m.garnet:m.blue
 const surface=[
  [2148,21,2377,0],[2243,128,2382,39],[2348,186,2356,91],[2462,178,2310,42],
  [2560,254,2264,66],[2654,333,2231,72],[2756,419,2192,123],[2874,369,2136,121],
  [2962,401,2077,131],[3056,369,2003,138],[3178,267,1901,84],[3278,169,1788,53],
  [3342,98,1696,33],[3387,7,1577,0]
 ]
 const face=(u,i,d=0)=>{
  const [h,w,z,drop]=surface[i]
  return [w*u,h,z-u*u*drop+d+8*cos(PI*u*6)]
 }
 g.bind('Skull')
 g.grid(43,surface.length,(i,j,u,t)=>{
  const seam=i%7===0||j===2||j===10
  const base=seam?m.bronze:variant?m.iron:m.enamel
  return [face(u*2-1,j),base,.832+.16*cos(12*PI*u)+.17*t]
 })
 for(let j of [2,4,9,10]){
  g.tube(path(24,u=>face(u*2-1,j,7)),m.bronze,9)
 }
 for(const t of [-1,-.676,-.321,0,.321,.676,1]){
  const outer=abs(t)>.99
  g.tube(surface.map((_,j)=>face(t,j,outer?1:12)),outer?m.gold:m.bronze,outer?16:7,7)
  if(outer)for(let j=1;j<surface.length-1;j++)g.bead(face(t,j,14),17,17,14,m.light,7)
 }
 const at=frame(0,2762,2213,-.483)
 const spoke=(a,r,z)=>at(sin(a)*r,cos(a)*r,z)
 for(const [r,z,w,c] of [[236,5,12,m.shadow],[224,16,9,m.gold],[155,21,5,m.gold],[84,30,13,m.bronze]]){
  g.tube(path(56,t=>spoke(t*TAU,r,z)),c,w)
 }
 for(let n=0;n<16;n++){
  const a=TAU*n/16
  g.tube([[86,13,5],[118,33,16],[148,27,22],[181,14,16],[209,7,.6]].map(([r,z,w])=>[...spoke(a+.117*(r/220)**2,r,z),w,w*.8]),n%2?m.bronze:m.gold,1,7)
  g.bead(spoke(a,244,17),11,11,11,m.light,6)
 }
 g.bead(at(0,0,49),79,77,50,trim,14)
 g.bead(at(0,0,92),31,34,27,m.gold,10)
 for(const s of [-1,1]){
  yield
  elephantEye(g,bull,s,full)
  carve(g,s,variant,full)
  bridle(g,s,full)
 }
 yield
 pillion(g,variant,full)
 nails(g,bull,full)
 const profile=proboscis(g,variant,full)
 yield
 jhool(g,variant,full)
 yield
 litter(g,variant,tower,full)
 yield
 const material=gilt()
 const parts=g.attach(bull.parent,{skeleton:bull.skeleton,bindMatrix:bull.bindMatrix,material},'Chased caparison')
 parts.set(false,false)
 const mesh=bull.parent.children.at(-1)
 stitch(g,bull.geometry,mesh.geometry)
 mesh.boundingSphere=new T.Sphere(new T.Vector3(0,2.8,.42),4.65)
 mesh.frustumCulled=true
 const blink=elephantBlink(bull.skeleton)
 const panels=['ClothR','ClothL'].map(n=>bull.skeleton.getBoneByName(n))
 return {mesh,profile,update(time,index){
   parts.update(time)
   blink(time,index)
   for(let i=0;i<2;i++){
     const a=time*(index===0?TAU:1.61)+2.03*index+i*PI
     panels[i].rotation.set(.009*sin(a*2),.012*cos(a),(i?1:-1)*(.029+.019*sin(a)+.012*cos(a*2.3)))
   }
 }}
}
