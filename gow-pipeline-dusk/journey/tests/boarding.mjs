// Exercise both real skinned fighters on a level road. Positions and
// contacts are in metres. The spear axis is local +Y through the socket.
import assert from 'node:assert/strict'
import * as T from 'three'
import {game,s,cast,world,step,v} from './field.mjs'
import {boarding} from '../boarding.mjs'

function drive(t,d,x,z,yaw){
  this.cart.position.set(x,0,z)
  this.cart.rotation.y=yaw+Math.PI
}
world.cars.push({cart:new T.Group(),drive},{cart:new T.Group(),drive})
world.prince.drive=drive
const targets={eye:v(),enemy:v()}
const board=boarding(cast,targets),{marks}=board
const {hero,body,kit}=cast
cast.raid={board,targets,before(){return hero.localToWorld(v(-2.518,1.28,.17))},reset:board.reset}
cast.fx={stars:{glint(){}},flare(){},reset(){}}
const rival=cast.rivals[2],enemy=rival.body,soldier=cast.unit[2]
const pole=soldier.node('LanceGrip')
const actors=[rival.kit,rival.kit,kit]
game.options.study=true

// Keep only the armour, head and arm vertices. Palms close deliberately
// around the shaft. Measure the blade, ferrules and staff separately.
const samples=[]
function collect(root,owner){
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!mesh.visible)return
    const {position,skinIndex}=mesh.geometry.attributes
    const bones=mesh.skeleton.bones
    const vertices=[]
    for(let j=0;j<position.count;j+=19){
      const name=bones[skinIndex.getX(j)].name
      if(!/Head|Back|Neck|Pelvis|Clavicle|shoulder|UpperArm|LowerArm|Crown/.test(name))continue
      vertices.push([j,owner+(/LowerArm/.test(name)?' arm':/Back|Pelvis/.test(name)?' body':' armour')])
    }
    if(vertices.length)samples.push({mesh,position,vertices})
  })
}
collect(hero,'hero')
collect(soldier.group,'rival')
const shaft=new T.Matrix4(),space=new T.Matrix4(),point=v()
let minimum=Infinity,tested=0
function skins(){
  const gaps={}
  soldier.group.updateMatrixWorld(true)
  hero.updateMatrixWorld(true)
  world.stage.nativeHero.plates()
  shaft.copy(pole.matrixWorld).invert()
  for(const {mesh,position,vertices} of samples){
    mesh.skeleton.update()
    space.multiplyMatrices(shaft,mesh.matrixWorld)
    for(const [j,key] of vertices){
      point.fromBufferAttribute(position,j)
      mesh.applyBoneTransform(j,point).applyMatrix4(space)
      const {x,y,z}=point
      if(y< -1.08||y>1.798)continue
      const r=y>1.442?.041:y>1.232?.03:y< -1?.029:.019
      const gap=Math.sqrt(x*x+z*z)-r
      if(gap<(gaps[key]??Infinity))gaps[key]=gap
    }
  }
  for(const [part,d] of Object.entries(gaps)){
    minimum=Math.min(minimum,d)
    assert(d>-.012,`${part} penetrated by ${-d} at ${s.age}`)
  }
  tested++
  return gaps
}

function run(pass,hz,delay){
  game.start(null,'boarding')
  cast.reset()
  game.advance(0)
  const landed=[]
  let sampledAt=-1
  for(let i=0;i<hz*17;i++){
    const p=s.prompt
    if(p&&p.limit-p.left>=delay&&pass&(p.effect==='bind'?1:2))game.press(p.key,true)
    else game.clearInput()
    const events=step(1/hz)
    if(s.id!=='boarding')break
    board.update(s)
    const {d,heave,contact,frame}=marks.q
    if(contact>1.26)continue
    assert.equal(frame,T.MathUtils.clamp((s.age-1.063)*30,0,104))
    for(const [j,hand] of actors.entries()){
      if(marks.pads[j][0]<.99999)continue
      const {x,z}=pole.worldToLocal(hand.body.world(hand.grip(j%2)))
      assert(Math.hypot(x,z)<.001,`palm ${j} slipped from the spear at ${s.age}`)
    }
    if(d>.49&&contact<-.009){
      assert(Math.abs(body.at(body.lead.c).y-.091)<.009,'hero left the deck')
      assert(Math.abs(enemy.at(enemy.rear.c).y-.091)<.009,'rival left the deck')
      assert(Math.abs(enemy.at(enemy.lead.c).y-.093)<.009,'rival slid through the deck')
    }
    const hit=events.find(e=>e.type==='beatContact')
    const tight=d>-.13&&d<.51||heave>.22&&heave<.7
    if(!hit&&s.age-sampledAt<(tight?.03:.152))continue
    sampledAt=s.age
    const gaps=skins()
    if(!hit)continue
    landed.push(hit.effect)
    if(hit.effect==='bind'){
      assert.equal(hit.good,!!(pass&1))
      if(hit.good)assert(marks.pads[2][0]>.999,'catch registered before grip')
      else assert(Math.abs(gaps['hero arm'])<.018,'missed guard did not connect')
    }else{
      assert.equal(hit.good,!!(pass&2))
      if(hit.good){
        const reach=enemy.local(marks.knee).distanceTo(enemy.at(enemy.back))
        assert(reach>.12&&reach<.264,'kick did not reach the chest')
      }else assert(Math.abs(gaps['hero body'])<.02,'shaft did not reach the breastplate')
    }
  }
  assert.deepEqual(landed,['bind','throw'])
  assert.equal(s.id,'pursuit')
  assert.equal(s.hp,70+15*Number(!!(pass&1))+15*Number(!!(pass&2)))
}
for(const [rate,delay] of [[15,.08],[24,.51],[61,1.203]]){
  for(const outcome of [0,1,2,3])run(outcome,rate,delay)
}
console.log('Boarding passed all four branches at three rates.',tested,'sampled poses. Worst overlap',Math.max(0,-minimum*1000).toFixed(1),'mm.')
