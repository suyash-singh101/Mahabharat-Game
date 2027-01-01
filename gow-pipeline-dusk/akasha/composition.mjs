import {sightline} from './sightline.mjs'
import * as T from 'three'
const V=(...p)=>new T.Vector3(...p)
const at=o=>o.getWorldPosition(V())
const up=V(0,1,0)
const presets=['Original','Abhimanyu','Opponent','Talwar','Dhal','Field','Ratha','Gaja','Spiral']
export function composition(stage,key,original){
 const hero=stage.nativeHero.root.visible?stage.nativeHero:stage.hero
 const model=hero.model
 const bone=n=>model.getObjectByName(n)
 const from=(pos,target,fov,fstop,exposure=0)=>({pos,target,fov,fstop,exposure})
 // The two pupils define the horizontal plane even in a deep crouch.
 if(key==='Abhimanyu'){
  const eyes=[]
  model.traverse(o=>{if(o.userData.portraitPiece==='eye')eyes.push(at(o))})
  const [a,b]=eyes,center=a.clone().lerp(b,.5)
  const head=at(bone('JoHead1')||bone('Head'))
  const across=a.clone().sub(b).normalize()
  const front=across.clone().cross(up).normalize()
  const face=center.clone().sub(head).normalize()
  if(front.dot(face)<0)front.negate()
  front.y=T.MathUtils.clamp(face.y*.57,-.33,.32)
  const focus=center.clone().addScaledVector(front,-.018).addScaledVector(up,-.048)
  const position=sightline(stage,hero,eyes,focus,front,across)
  return from(position,focus,34,3.2,.38)
 }
 if(key==='Opponent'){
  const idx=stage.fight.boss?.active?stage.fight.boss.status().enemy:undefined
  const unit=stage.root.getObjectByName(['Vanguard • first rank','Vanguard • guard','Vanguard • captain'][idx])
  const nearest=stage.fight.foes.filter(f=>f.group.visible&&f.node('Head')).sort((a,b)=>
   at(a.node('Head')).distanceToSquared(hero.root.position)-at(b.node('Head')).distanceToSquared(hero.root.position))[0]
  const guard=unit?.visible?unit.getObjectByName('Kaurava_Head'):nearest?.node('Head')
  if(guard)return from(guard.localToWorld(V(.43,.12,1.04)),guard.localToWorld(V(0,.114,.048)),39,3.5,.34)
 }
 if(key==='Talwar'){
  const sword=bone('Abhimanyu_Talwar')
  const focus=sword.localToWorld(V(.037,.166,.007))
  const view=V(.50,-.16,.85).transformDirection(sword.matrixWorld)
  if(view.dot(original.pos.clone().sub(focus))<0)view.negate()
  const position=focus.clone().addScaledVector(view,.82)
  return from(position,focus,37,5,.36)
 }
 if(key==='Dhal'){
  const shield=bone('Abhimanyu_LotusShield')
  const center=shield.localToWorld(V(0,0,-.012))
  const back=V(.49,.41,-.97).transformDirection(shield.matrixWorld)
  const view=center.clone().addScaledVector(back,.82)
  return from(view,center,37,5.6,.49)
 }
 if(key==='Field'){
  return from(V(-15.34,16.97,33.4),V(16.3,4.85,-39),39.8,0,0)
 }
 if(key==='Ratha'&&stage.car){
  const carriage=stage.car.cart
  const eye=carriage.localToWorld(V(1.99,1.27,9.42))
  const target=carriage.localToWorld(V(.178,1.41,2.25))
  return from(eye,target,34,5.6,.27)
 }
 if(key==='Gaja'){
  return from(V(5.04,1.647,-4.5),V(9.54,3.12,-6.447),44.3,4,.32)
 }
 if(key==='Spiral'){
  const aspect=innerWidth/innerHeight
  return from(V(35,428,36),V(0,3,0),2*Math.atan(.441/Math.min(1,aspect))*180/Math.PI,0,.31)
 }
 return from(original.pos.clone(),original.target.clone(),original.fov,5.6,0)
}
export {presets}
