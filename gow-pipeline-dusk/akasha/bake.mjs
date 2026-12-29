// Run from the project root with Node 22+ and a C++17 compiler. No browser,
// GPU, art tools or network needed. Rebuild after editing costumes or meshes.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createCombat} from '../combat.mjs'
import {sculptBull,riggedBull} from './gaja.mjs'
import {prepareHorse} from './ashva.mjs'
import {harness} from './tack.mjs'
import {equineFace} from './chanfron.mjs'
import {armour} from './caparison.mjs'
import {equipDriver,handData} from './charioteer.mjs'
import {hinges} from './hinges.mjs'
import {kavacha} from './kavacha.mjs'
import {refine} from './curves.mjs'
import {throat} from './neck.mjs'
import {tailor,collar} from './drape.mjs'
import {lineDhal} from './grip.mjs'
import {forgeTalwar} from './talwar.mjs'
import {sculpt,veterans} from './mould.mjs'
import {bodyStock} from './rathakara.mjs'
import {cartWheel} from './chakra.mjs'
import {pieceKey} from './identity.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
mkdirSync('work/akash',{recursive:true})
const tool='work/akash/vis',samples=Number(process.env.RAYS||128)
execFileSync(process.env.CXX||'c++',['-std=c++17','-O3','-ffast-math','-pthread','akasha/visibility.cpp','-o',tool])
const decoder=new GLTFLoader().register(parser=>{
 parser.json.materials=parser.json.materials.map(({name})=>({name}))
 return {name:'GeometryOnly'}
})
const loader={async loadAsync(path){
 const data=readFileSync(path.replace(/^\/gow-pipeline-dusk\//,''))
 return decoder.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
}}
const scene=new T.Scene(),root=new T.Group()
const hero={root:new T.Group(),model:(await loader.loadAsync('assets/Abhimanyu.glb')).scene,features:{update(){}}}
scene.add(root);root.add(hero.root);hero.root.add(hero.model)
const gl=await loader.loadAsync('assets/Abhimanyu-Grip.glb'),byId=[]
gl.scene.traverse(o=>{
 const i=gl.parser.associations.get(o)?.nodes
 if(i!=null)byId[i]=o
})
const nativeHero={model:gl.scene,root:new T.Group(),byId,clips:gl.animations,features:{update(){}},reset(){}}
nativeHero.root.add(gl.scene);root.add(nativeHero.root)
await createCombat({portraits:true,hero,nativeHero,root,scene,loader,soil:()=>0})
tailor(nativeHero.model);collar(nativeHero.model);throat(nativeHero.model);refine(nativeHero.model);kavacha(nativeHero.model);hinges(nativeHero.model)
forgeTalwar(hero.model)
lineDhal(hero.model);lineDhal(nativeHero.model)
forgeTalwar(nativeHero.model)
const groups=new Map()
function group(name,o){
 if(!groups.has(name))groups.set(name,[])
 groups.get(name).push(o.geometry)
}
for(const [prefix,model] of [['Combat',gl.scene],['Cinema',hero.model]])model.traverse(o=>{
 if(!o.isMesh)return
 const tag=o.userData.portraitPiece||''
 if(/^(waves|wisps|cap|temples|contact|brows|lashes|oral|eye|cavity)$/.test(tag))return
 const part=/^GoWShield/.test(o.name)?'Dhal':/^GoWTalwar/.test(o.name)?'Blade':
  /^Quiver/.test(o.name)?'Arrows':/^Kundala/.test(o.name)?'Stud':tag==='face'?'Face':'Suit'
 group(prefix+part,o)
})
// The native body and the old harness have different inverse bind matrices.
// Armour on neighbouring sockets shares one frame. Stowed weapon coordinates
// are independent of both. Never trace both intact and broken faces at once.
for(const g of root.children){
 if(!/^(Vanguard |Spearman-|Archer-)/.test(g.name))continue
 g.traverse(o=>{
  if(!o.isMesh||!o.geometry.index||o.name.startsWith('Brocade •'))return
  const part=(o.name.startsWith('Einherjar ')||o.name.startsWith('Kuru •'))?'Body':o.name==='Vanguard • fitted armour'?'Armour':o.isSkinnedMesh?'Kit':'Pike'
  group(g.name+part,o)
 })
}
let pattern
hero.model.traverse(o=>{if(o.userData.portraitPiece==='face')pattern=o})
for(const i of veterans.keys())group('VeteranFace'+i,{geometry:sculpt(pattern,i)})
// Sample the contact of the cloth against the elephant, and all the
// overlapping plates against the cloth, in the same physical space.
const source=sculptBull((await loader.loadAsync('../public/charge-ultra/models/elephant_ultra.glb')).scene.getObjectByName('WarElephantMesh'))
for(const [i,variant,full,tower] of [[0,0,true,false],[1,1,true,true],[2,0,false,true],[3,1,false,false]]){
 const pair=await loader.loadAsync('assets/Enemies/Elephant-'+(variant?'B':'A')+'.glb')
 const bull=riggedBull({group:pair.scene},source,variant?1:-1,full)
 const gear=armour(bull,variant,tower,full)
 group('Elephant'+i,bull)
 group('Elephant'+i,gear.mesh)
}
// The first bake supplies the officer's hand occlusion to bake-fist. The
// second pass can include those same hands fitted to the driver skeleton.
if(existsSync('assets/Akasha/Fist.bin')){
 const rider=await loader.loadAsync('../public/charge-ultra/models/sumitra_ultra.glb')
 const gloveData=handData(Uint8Array.from(readFileSync('assets/Akasha/Fist.bin')).buffer)
 group('Charioteer',equipDriver(rider.scene,gloveData))
}
const horse=(await loader.loadAsync('../public/charge-ultra/models/warhorse_bay.glb')).scene.getObjectByName('WarhorseMesh')
prepareHorse(horse)
const horseEyes=equineFace(horse),tack=harness(horse)
for(const o of [horse,horseEyes.mesh,tack.mesh])group('Warhorse',o)
group('ChariotWheel',{geometry:cartWheel()})
for(const role of [true,false])group(role?'PandavaHull':'KuruHull',{geometry:bodyStock(role)})
const chunks=[],index={}
let offset=0
function buf(x){return Buffer.from(x.buffer,x.byteOffset,x.byteLength)}
for(const [name,geos] of groups){
 if(geos.every(g=>pieceKey(g) in index))continue
 const counts=geos.map(g=>g.attributes.position.count)
 const n=counts.reduce((a,b)=>a+b)
 const xyz=new Float32Array(n*3),normal=new Float32Array(n*3),triangles=[]
 let base=0
 for(const g of geos){
  const {position:p,normal:n}=g.attributes
  for(let i=0;i<p.count;i++){
   xyz.set([p.getX(i),p.getY(i),p.getZ(i)],(base+i)*3)
   normal.set([n.getX(i),n.getY(i),n.getZ(i)],(base+i)*3)
  }
  const {start,count}=g.drawRange
  for(let i=start;i<Math.min(start+count,g.index.count);i++)triangles.push(g.index.getX(i)+base)
  base+=p.count
 }
 if(!xyz.every(Number.isFinite)||!normal.every(Number.isFinite))throw Error('Non-finite geometry in '+name)
 const header=Buffer.alloc(16)
 header.writeUInt32LE(n);header.writeUInt32LE(triangles.length/3,4)
 header.writeFloatLE(/Elephant/.test(name)?.182:/Face|Stud/.test(name)?.021:/Blade|Pike/.test(name)?.042:.085,8)
 header.writeUInt32LE(samples,12)
 const input=Buffer.concat([header,buf(xyz),buf(normal),buf(Uint32Array.from(triangles))])
 const bytes=execFileSync(tool,{input,maxBuffer:32*1024**2})
 if(bytes.length!==n*3)throw Error('Corrupt visibility '+name)
 console.log(name,n,'vertices',triangles.length/3,'facets')
 let start=0
 geos.forEach((g,i)=>{
  const key=pieceKey(g),length=counts[i]*3
  if(!(key in index)){
   chunks.push(bytes.subarray(start,start+length))
   index[key]=offset
   offset+=length
  }
  start+=length
 })
}
const head=Buffer.from(JSON.stringify(index)),length=Buffer.alloc(4)
length.writeUInt32LE(head.length)
writeFileSync('assets/Akasha/Visibility.bin',Buffer.concat([length,head,...chunks]))
console.log(samples,'rays per vertex •',offset/3,'vertices •',Object.keys(index).length,'distinct surfaces')
