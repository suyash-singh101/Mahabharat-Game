// npm install, then node gow-pipeline-dusk/akasha/bake-retinue.mjs.
// Reduce the dressed, posed actors (including native plate, shield, skin,
// eyes, grip and visibility data) and sample the bones used by each outfit.
// The geometry and clips come from the local project. See rendering.md for xatlas.
import {loader,workshop,parts,reduce,archive} from './atlas-bake.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {MeshoptSimplifier as simplify,MeshoptEncoder as encoder} from 'meshoptimizer'
import * as T from 'three'
import {rajanya} from './rajanya.mjs'
import {decodeRetinue} from './retinue.mjs'
import {reduceCohort} from './cohort-mesh.mjs'
import {printCohort} from './cohort-print.mjs'
import {soldier} from '../combat.mjs'
import {equip} from '../native-rig/formation.mjs'
import {spearman,bowman} from './retinue-poses.mjs'
import {broadhead} from './shara.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
mkdirSync('work/akash',{recursive:true})
await Promise.all([simplify.ready,encoder.ready])
const {abs}=Math
const {entries,store,packageLibrary}=archive()
const {head,colorSample}=await workshop()
const V=(...xyz)=>new T.Vector3(...xyz),mat=()=>new T.Matrix4()
const lib=await loader.loadAsync('assets/Enemies/Vanguard-Einherjar.glb')
function replaceShaft(actor){
 const arrow=actor.node('Arrow'),tip=actor.node('ArrowTip')
 actor.group.traverse(o=>{
   if(!o.isSkinnedMesh)return
   const k=o.skeleton.bones.indexOf(arrow)
   if(k<0)return
   const g=o.geometry,d=g.drawRange,attr=g.attributes.skinIndex
   const used=g.index.array.slice(d.start,d.start+d.count)
   const compact=[]
   for(let j=0;j<used.length;j+=3)if(attr.getX(used[j])!==k)
    compact.push(used[j],used[j+1],used[j+2])
   g.setIndex(compact);g.setDrawRange(0,compact.length)
 })
 const shaft=new T.Mesh(broadhead())
 shaft.name='Reed'
 shaft.position.copy(tip.position)
 shaft.quaternion.setFromUnitVectors(V(0,1,0),tip.position.clone().normalize())
 shaft.scale.y=tip.position.length()/.787
 arrow.add(shaft)
}
const budget={
 'Princes • scarlet':[4200,1673],
 'Archer_A_1':[16000,16000],'Archer_B_1':[16000,16000],
 'Forged pike':[1830,344],
 'Einherjar Vanguard_Arms_and_hands':[3190,946],
 'Einherjar Vanguard_Liner':[390,173],
 'Einherjar Vanguard_Undercoat':[840,301],
 'Einherjar Vanguard_Legs_and_boots':[1820,464],
 'Kuru • field shoes':[2590,459],
 'Kaurava regalia':[13530,3227],
 'Vanguard • fitted armour':[21320,4412],
 'Brocade • front':[823,232],'Brocade • back':[594,147],
 'Grip fittings':[932,243],
 Veteran:[5282,1280],
 'Veteran • eye':[292,93],'Veteran • brows':[368,137],
 'Veteran • oral':[72,20],'Veteran • cavity':[82,19],
 Reed:[933,278]
}
async function cook(id){
 const name=['Spearman-A','Spearman-B','Spearman-A','Archer-A','Archer-B'][id]
 const root=new T.Group(),archer=id>2
 const uniform=await soldier(name,root,loader,archer?-1:id,true)
 const rig=archer?uniform:equip(uniform,lib,id)
 if(archer){replaceShaft(rig);rajanya(rig,id)}
 head(rig,id)
 const {frameCount,pose,release}=archer?bowman(rig,id):spearman(rig,id)
 pose(0)
 const palette=[],gear=parts(rig,id,palette,colorSample)
 const bones=palette.length,frames=new Uint16Array(bones*frameCount*12)
 const transform=mat(),matrix=transform.elements
 let cursor=0,launch
 for(let n=0;n<frameCount;n++){
  if(n>0)pose(n)
  if(n===release){
    const start=rig.node('ArrowTip').getWorldPosition(V())
    const end=rig.node('Arrow').getWorldPosition(V())
    launch={release,tip:start.toArray(),direction:start.clone().sub(end).normalize().toArray()}
  }
  for(const {o,rest} of palette){
    transform.multiplyMatrices(o.matrixWorld,rest)
    for(let r=0;r<3;r++)for(let c=0;c<4;c++){
     const x=matrix[4*c+r]
     if(!Number.isFinite(x)||abs(x)>4)throw Error(o.name+' bad palette value '+x)
     frames[cursor++]=T.DataUtils.toHalfFloat(x)
    }
  }
 }
 const levels=[]
 for(let lod=0;lod<2;lod++){
   const sections=[]
   const g=reduce(gear,lod,sections,budget),record={sections}
   for(const [key,a] of Object.entries(g))record[key]=store(a)
   console.log(name,id,'level',lod,g.points.length/3,'points',g.tris.length/3,'triangles',bones,'joints',frameCount,'poses')
   levels.push(record)
 }
 entries.push({id,name,frameCount,bones,launch,levels,atlas:store(frames),joints:palette.map(({o})=>o.name)})
}
for(let i=0;i<5;i++)await cook(i)
if(!process.env.FRONT_ONLY){
 const initial=packageLibrary()
 const library=decodeRetinue(initial.buffer.slice(initial.byteOffset,initial.byteOffset+initial.byteLength))
 for(const e of library){
   const levels=printCohort(e,await reduceCohort(e,'whole'))
   console.log('Spiral',e.id,levels.map(g=>g.tris.length/3))
   for(const level of levels){
     const record={}
     for(const [key,value] of Object.entries(level))record[key]=key==='size'?value:store(value)
     entries[e.id].levels.push(record)
   }
 }
}
const data=gzipSync(packageLibrary(),{level:9})
writeFileSync(process.env.RETINUE_OUT||'assets/Akasha/Retinue.bin',data)
console.log('Retinue.bin',data.length,'bytes')
