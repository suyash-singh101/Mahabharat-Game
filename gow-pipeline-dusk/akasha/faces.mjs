import * as T from 'three'
import {beard} from './beard.mjs'
import {skin,eye} from '../native-rig/portrait.js'
import {browGroom} from './tips.mjs'
import {waterFilm} from './tears.mjs'
import {lashes} from './lashes.mjs'
import {sculpt,placement,veterans} from './mould.mjs'
const {clamp,smoothstep}=T.MathUtils
const {atan2,cos,sin,exp,abs,max}=Math
const V=(...a)=>new T.Vector3(...a)

function cast(id,unit,source,bridge,resources){
 const socket=placement(id)
 unit.node('Head').add(socket)
 const head=new T.Mesh(sculpt(source.face,id),source.face.material)
 head.userData={soldier:true,portraitPiece:'face'}
 head.morphTargetDictionary=source.face.morphTargetDictionary
 head.position.set(-.002,.085,-.009)
 head.castShadow=head.receiveShadow=true
 head.frustumCulled=false
 head.name=['Javelin','Shield bearer','Captain','Spear','Veteran','King’s bow','Scout','Charioteer','Keeper','Mahout','Sumitra'][id]+' • face'
 head.material=skin(head,bridge,true)
 head.material.userData.veteran=id
 resources.remember(head.material)
 socket.add(head)
 const hardware=source.mouth.map(o=>{
  const piece=o.clone()
  piece.frustumCulled=false
  socket.add(piece)
  return piece
 })
 const pair=source.eyes.map(src=>{
  const pupil=src.clone()
  pupil.material=eye(src.material,bridge)
  pupil.castShadow=false;pupil.receiveShadow=true
  resources.remember(pupil.material)
  socket.add(pupil)
  return {pupil,base:src.quaternion.clone()}
 })
 const brow=source.brows.clone()
 socket.add(brow)
 browGroom(brow,resources,head)
 waterFilm(socket,resources)
 lashes(socket,resources)
 beard(head,socket,resources,id)
 const expressions=[head,...hardware].filter(o=>o.morphTargetDictionary)
 const q=new T.Quaternion(),angles=new T.Euler(0,0,0,'YXZ')
 const look=V(),inverse=new T.Matrix4()
 const local=V(0,1.65571,.064)
 function set(key,value){
  for(const o of expressions){
   const index=o.morphTargetDictionary[key]
   if(index!==undefined)o.morphTargetInfluences[index]=value
  }
 }
 function play(t,target,{clip,age=0,wind=0,dead=false}={}){
  const strike=clip==='Attack'?exp(-(((age-wind+.082)/.235)**2)):0
  const shock=clip==='Fall'||clip==='Hit'?1-smoothstep(age,.046,.475):0
  const u=(t+.864*id+.91)%(3.53+id*.23)
  const blink=exp(-(((u-2.04)/.056)**2))
  set('Blink',dead?max(blink,smoothstep(age,0,.165)):max(blink,.69*shock))
  set('BrowFurrow',.46+.24*strike+.09*sin(.78*t+id))
  set('Squint',.1+.12*strike+.09*sin(1.87*t+id)+shock*.16)
  set('Cry',.04+.52*strike+.48*shock)
  set('Guard',.089+.031*cos(2.736*t-id))
  set('Breath',.05+.066*(.5+.5*cos(3.1*t+id)))
  set('Flinch',.58*shock)
  set('Brace',.066+.12*strike)
  socket.updateWorldMatrix(true,false)
  look.copy(target).applyMatrix4(inverse.copy(socket.matrixWorld).invert()).sub(local).normalize()
  const engaged=(dead?0:1)*smoothstep(look.z,-.29,.318)
  const yaw=clamp(atan2(look.x,look.z),-.365,.365)*engaged
  const pitch=clamp(-Math.asin(clamp(look.y,-1,1)),-.20,.263)*engaged
  q.setFromEuler(angles.set(pitch+.006*cos(t*9.82+id),yaw+.009*sin(t*6.45-id),0,'YXZ'))
  for(const {pupil,base} of pair)pupil.quaternion.copy(q).multiply(base)
 }
 return {unit,socket,play}
}

export function muster(fight,bridge,resources,mounted=[]){
 const source={eyes:[],mouth:[]}
 fight.hero.model.traverse(o=>{
  const tag=o.userData.portraitPiece
  if(tag==='face'||tag==='brows')source[tag]=o
  if(tag==='eye')source.eyes.push(o)
  if(tag==='oral'||tag==='cavity')source.mouth.push(o)
 })
 const company=[...fight.unit,...fight.foes.slice(0,4)].map((f,id)=>cast(id,f,source,bridge,resources))
 function board(id,unit){
   if(id>=7){
     const body=unit.node('Sumitra_Body')
     const g=body.geometry=body.geometry.clone(),p=g.attributes.position
     // Keep the calf under the folded cuff. The new head closes its own
     // neck and nape, sharing the turban reference with the original rig.
     g.setIndex(Array.from(g.index.array).filter(i=>p.getY(i)<.5))
   }
   const seat=cast(id,unit,source,bridge,resources)
   seat.rider=true
   company.push(seat)
 }
 for(const [id,unit] of mounted)board(id,unit)
 const horizon=V(),aim=V()
 const eyes=new Map()
 function update(t,actor){
  if(!eyes.has(actor)){
   let eye
   actor.model.traverse(o=>{if(o.userData.portraitPiece==='eye')eye=o})
   eyes.set(actor,eye)
  }
  eyes.get(actor).getWorldPosition(aim)
  for(const {unit,socket,play,rider} of company){
   if(!unit.group.visible)continue
   if(rider){
    unit.group.localToWorld(horizon.set(1.35*sin(.918*t),1.283,9.01))
    play(t,horizon)
    continue
   }
   const state=unit.expression
   play(state?.time??t,aim,state)
  }
 }
 update.board=board
 return update
}
