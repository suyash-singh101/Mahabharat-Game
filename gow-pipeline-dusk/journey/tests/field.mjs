// Run the production animation, skinning and contact code against the actual
// GLB joints. Only textures, post-processing and the distant field are omitted.
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {campaign,tick} from '../game.mjs'
import {company} from '../company.mjs'
import {shoes} from '../../akasha/shoes.mjs'
import {tailor,collar} from '../../akasha/drape.mjs'
import {kavacha} from '../../akasha/kavacha.mjs'
import {hinges} from '../../akasha/hinges.mjs'
import {createCombat} from '../../combat.mjs'

const v=(...xyz)=>new T.Vector3(...xyz)
const decoder=new GLTFLoader().register(parser=>{
  parser.json.materials=parser.json.materials.map(({name})=>({name}))
  return {name:'GeometryOnly'}
})
const loader={async loadAsync(path){
  const data=readFileSync(new URL('../../'+path.replace(/^\/gow-pipeline-dusk\//,''),import.meta.url))
  return decoder.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
}}
const scene=new T.Scene(),root=new T.Group(),camera=new T.PerspectiveCamera(43,16/9,.1,260)
const hero={root:new T.Group(),model:(await loader.loadAsync('assets/Abhimanyu.glb')).scene,features:{update(){}}}
scene.add(root)
hero.root.name='Abhimanyu'
root.add(hero.root)
hero.root.add(hero.model)
const soil=()=>0
const gl=await loader.loadAsync('assets/Abhimanyu-Grip.glb')
const byId=[],initial=[]
gl.scene.traverse(o=>{
 const i=gl.parser.associations.get(o)?.nodes
 if(i!=null)byId[i]=o
 if(o.isBone)initial.push([o,o.position.clone(),o.quaternion.clone()])
})
const nativeHero={model:gl.scene,root:new T.Group(),byId,clips:gl.animations,features:{update(){}},reset(){
 this.root.position.set(0,0,0);this.root.quaternion.identity();this.model.position.set(0,0,0)
 for(const [o,p,q] of initial){o.position.copy(p);o.quaternion.copy(q)}
}}
nativeHero.root.add(nativeHero.model);root.add(nativeHero.root);nativeHero.root.visible=false
// Use the playable suit for spear contacts and the mounted quiver pickup.
tailor(nativeHero.model);collar(nativeHero.model);kavacha(nativeHero.model)
nativeHero.plates=hinges(nativeHero.model)
const fight=await createCombat({hero,nativeHero,root,scene,soil,loader})
fight.addEffects()
for(const [i,o] of fight.unit.entries())shoes(o.model,i)

const stage={hero,nativeHero,root,fight}
const prince={driver:{root:new T.Group()},vehicle:{wheels:[new T.Group()]},cart:new T.Group()}
const world={stage,scene,soil,camera,reset(){},feet:soil,prince,cars:[]}
const cast=await company(world)
const game=campaign({difficulty:'warrior'})
game.connect(cast)
const s=game.s
function start(id,params={}){
 game.start({version:1,id,hero:{x:-.65,z:1.13,yaw:2.86},hp:100,time:2,elapsed:2,charge:58,lane:0,meters:230,...params})
 cast.reset()
 cast.pose(s,0,game.advance(0))
}
function press(key){game.press(key);game.press(key,false)}
function step(dt=tick,render=true){
 const e=game.advance(dt)
 if(render)cast.pose(s,dt,e)
 return e
}

function isolate(id,slot=0,gap=2.37,extra={}){
 start(id)
 const p=s.men[slot]
 s.men=[p];s.foe=p;s.relief=[];s.cart=null
 s.nextAttack=s.nextDanger=999
 Object.assign(s.hero,{x:0,z:1.17,yaw:Math.PI})
 Object.assign(p,{x:0,z:1.17-gap,yaw:0,entering:false,travel:0,delay:0,...extra})
 s.cameraYaw=Math.PI
 for(let i=0;i<5;i++)step(tick,false)
 return p
}
export {game,s,cast,world,camera,start,step,press,isolate,tick,v}
