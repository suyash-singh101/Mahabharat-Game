// Regiment armour in the unposed standing frame of the combat rig. Only
// the mobile joints actually used by these pieces enter this binding.
import * as T from 'three'
import {leaves,shoulderRig} from './epaulet.mjs'
import {kneeCaps,greaves} from './greaves.mjs'
import {antariya} from './antariya.mjs'
import {cuirass} from './aina.mjs'
import {girdle,flank} from './pattika.mjs'
import {Forge} from '../champions-forge.mjs'
import {armour} from './bazuband.mjs'
const v=(...p)=>new T.Vector3(...p)
const straight=o=>o.getWorldPosition(v()).multiplyScalar(1000)
const dye=(hex,iron=0,brass=0,silk=0)=>({
 color:new T.Color(hex),mask:[iron,brass,silk,0].map(x=>Math.round(x*255))
})
function palette(rank){
 const high=rank===2,heavy=rank===1
 return {
  high,heavy,rank,
  edge:dye(high?0xeaba73:heavy?0xbf9365:0xc99a69,0,.962),
  rim:dye(high?0x98602a:0x855434,0,.942),
  iron:dye(high?0x49474d:heavy?0x666260:0x403f45,.984),
  metal:dye(high?0x36343a:heavy?0x45484a:0x333139,.97),
  black:dye(0x1d1816,.79),
  lining:dye(high?0x882214:heavy?0x591c21:0x60161b,0,0,1),
  silk:dye(high?0xac2f14:heavy?0x8c2024:0x911d17,0,0,1),
  velvet:dye(high?0x33111b:0x28151e,0,0,.91),
  patent:dye(0x502016,.04),hide:dye(0x2b201d),lace:dye(0xb99168,0,.38,.32),
  mail:dye(0x453d35,.968),pearl:dye(0xcc9565,0,.77)
 }
}
// Local Y points up the limb, positive depth faces the ground in front.
function fit(bone,start,end){
 const origin=straight(bone(start)),tip=straight(bone(end))
 const y=origin.clone().sub(tip).normalize()
 const x=v().crossVectors(y,v(0,0,1)).normalize(),z=v().crossVectors(x,y)
 const world=(a,b,c)=>origin.clone().addScaledVector(x,a).addScaledVector(y,b).addScaledVector(z,c).toArray()
 return {joint:start,parent:end,world,length:origin.distanceTo(tip)}
}
export function* harnessSteps(group,index,bone,material){
 const layers=['joPelvis1','JOBack1','JOBack2','JOBack3','JoHead1']
 const limbs=['UpperArm','LowerArm','Wrist','UpperLeg','LowerLeg','Ankle']
 for(const side of ['Left','Right'])for(const part of limbs)layers.push('JO'+side+part+'1')
 group.updateMatrixWorld(true)
 const cups=kneeCaps(bone),pegs=shoulderRig(bone)
 const bones=[...layers.map(bone),...cups.bones,...pegs.bones],skeleton=new T.Skeleton(bones)
 const body={material,bindMatrix:new T.Matrix4(),skeleton}
 const g=new Forge(body),kit=palette(index)
 cuirass(g,kit)
 yield
 leaves(g,kit,pegs.frames)
 girdle(g,kit)
 for(const sign of [-1,1]){
   yield
   const name=j=>'JO'+(sign>0?'Left':'Right')+j+'1'
   const sleeve=fit(bone,name('UpperArm'),name('LowerArm'))
   const fore=fit(bone,name('LowerArm'),name('Wrist'))
   armour(g,sign,kit,sleeve,fore)
   greaves(g,sign,kit,fit(bone,name('LowerLeg'),name('Ankle')),cups.bones[sign>0?1:0].name)
   flank(g,sign,kit,fit(bone,name('UpperLeg'),name('LowerLeg')))
 }
 yield
 g.attach(group,body,'Vanguard • fitted armour').set(false,false)
 yield
 const drape=antariya(group,bone,material,kit)
 function plates(){cups.tick();pegs.tick()}
 function wear(t,soil){plates();drape(t,soil)}
 wear.plates=plates
 return wear
}
