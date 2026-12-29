// Build the two elephant companies from the active sculpt and clothing.
// node gow-pipeline-dusk/akasha/bake-herd.mjs
import * as T from 'three'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {MeshoptSimplifier as simplify,MeshoptEncoder as encoder} from 'meshoptimizer'
import assert from 'node:assert/strict'
import {loader,workshop,parts,reduce,archive,pigment} from './atlas-bake.mjs'
import {sculptBull,riggedBull,kneel} from './gaja.mjs'
import {armour} from './caparison.mjs'
import {padFit} from './pads.mjs'
import {handData,equipDriver,grasp} from './charioteer.mjs'
import {applyFlex} from './flex.mjs'
import {printShell} from './cohort-print.mjs'
import {reach} from './retinue-poses.mjs'
import {soldier} from '../combat.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
mkdirSync('work/akash',{recursive:true})
await Promise.all([simplify.ready,encoder.ready])
const V=(...p)=>new T.Vector3(...p),raw=k=>Uint8Array.from(readFileSync('assets/Akasha/'+k+'.bin')).buffer
const {cos,sin,PI,abs,round,max,min,sqrt}=Math
const {clamp,smoothstep}=T.MathUtils
const {head,colorSample,inks}=await workshop()
const file='../public/charge-ultra/models/'
const driver=file+'sumitra_ultra.glb',model=file+'elephant_ultra.glb'
const base=sculptBull((await loader.loadAsync(model)).scene.getObjectByName('WarElephantMesh'))
for(const pair of await pigment(driver,/Sumitra/))inks.set(...pair)
const hands=handData(raw('Fist')),flex=new Float32Array(raw('Flex'))
const {entries,store,packageLibrary}=archive()

async function keeper(parent,id){
 const rider=new T.Group(),body=(await loader.loadAsync(driver)).scene
 rider.add(body)
 const node=k=>rider.getObjectByName(k)
 equipDriver(rider,hands)
 const g=node('Sumitra_Body').geometry
 g.setIndex(Array.from(g.index.array).filter(k=>g.attributes.position.getY(k)<.5))
 head({node},4,8+id)
 node('Hips').position.y-=.02
 for(const side of [-1,1]){
   const arm=['UpperArm','ForeArm','Hand'].map(n=>node(n+(side>0?'L':'R')))
   reach(...arm,side<0?V(-.229,1.16,.49):V(.187,1.11,.551),V(.75*side,-.35,-.6))
 }
 parent.add(rider)
 rider.position.set(0,-.484,.238)
 rider.scale.setScalar(.911)
 const face=kneel(rider)
 grasp(rider)()
 return face
}
async function company(id){
 const root=new T.Group(),role=id?'B':'A'
 const actor=await soldier('Elephant-'+role,root,loader)
 applyFlex(actor.animations,flex,id)
 const bull=riggedBull(actor,base,id?1:-1,false)
 const gear=armour(bull,id,!id,false)
 const plant=padFit(bull,()=>0,false)
 const archer=await soldier('Archer-'+role,actor.node('Thorax'),loader,-1,true)
 head(archer,3+id)
 archer.group.position.set(-.093,1.403,-.293)
 archer.group.scale.setScalar(.956)
 archer.group.rotation.y=id?.276:-.474
 const face=await keeper(actor.node('Mahout'),id)
 const frameCount=128
 function pose(i){
    const t=4*i/frameCount
    actor.play('Guard',t)
    plant()
    gear.update(t,1+id)
    archer.play('Guard',(t+.381*id)%2,null,t)
    const h=2*PI*i/frameCount+.9*id
    face.rotation.y=.271*sin(h)+.076*cos(3*h)
    face.rotation.x=.082*cos(h)+.028*cos(h*4)
    root.updateMatrixWorld(true)
 }
 pose(0)
 const palette=[],all=parts(actor,id+3,palette,colorSample)
 const frames=new Uint16Array(12*frameCount*palette.length)
 const mat=new T.Matrix4()
 let cursor=0
 for(let i=0;i<frameCount;i++){
   if(i)pose(i)
   for(const {o,rest} of palette){
     const m=mat.multiplyMatrices(o.matrixWorld,rest).elements
     for(let r=0;r<3;r++)for(let j=0;j<16;j+=4){
       const value=m[r+j]
       assert(Number.isFinite(value)&&abs(value)<12,o.name+' matrix out of bounds')
       frames[cursor++]=T.DataUtils.toHalfFloat(value)
     }
   }
 }
 for(const part of all){
    const {name,pos,pattern,index}=part
    if(name==='Gaja • war elephant'){
      const {surface}=part
      const coords=new T.Float32BufferAttribute(new Float32Array(surface.length/2),4)
      for(let j=0;j<surface.length/8;j++){
         surface.set([.318,.3,.281],j*8)
         coords.setXYZW(j,0,0,0,9)
      }
      part.pattern=coords
    }
    if(name!=='Gaja • war elephant'&&name!=='Chased caparison')part.pattern=null
    for(let j=3;j<part.link.length;j+=4)part.link[j]=0
    if(!process.env.VERBOSE)continue
    const ext=new T.Box3().setFromBufferAttribute(new T.BufferAttribute(pos,3))
    const zones={}
    if(pattern)for(const i of index)zones[pattern.getW(i)]=1+(zones[pattern.getW(i)]||0)
    console.log(name,pos.length/3,index.length/3,...[ext.min,ext.max].map(p=>p.toArray().map(x=>x.toFixed(2)).join(' ')),JSON.stringify(zones))
 }
 return {id,actor,all,palette,frames,frameCount}
}
const guard=[7720,3140,1104,441,166,72]
const cost={
 'Sumitra_Body':[1698,545,185,81,0,0],
 'Driver • bracers and gloves':[11352,4397,1618,598,215,96],
 'Veteran':[2141,657,206,76,39,19],
 'Veteran • eye':[234,84,0,0,0,0],
 'Veteran • brows':[179,64,0,0,0,0],
 'Veteran • oral':[49,0,0,0,0,0],
 'Veteran • cavity':[41,0,0,0,0,0],
 'Archer_A_1':guard,'Archer_B_1':guard,
 'Kaurava regalia':[1198,505,163,43,0,0],
 'Gaja • war elephant':[13168,6615,3680,1770,820,388],
 'Chased caparison':[50416,19970,7940,2960,1244,571],
 'Ivory':[1968,936,422,186,97,67],
 'Scent':[4620,1781,912,488,193,111],
 'Pillars':[873,386,195,109,76,47],
}
for(const id of [0,1]){
 const {all,palette,frames,frameCount}=await company(id)
 const bones=palette.length,levels=[],grades=[]
 // Retain small load-bearing parts all the way to the last level.
 // An unconstrained reduction can detach a canopy or truncate a tusk.
 const kit=all.find(o=>o.name==='Chased caparison')
 const kinds={'Chased caparison':[],Scent:[],Ivory:[],Pillars:[]}
 const indices=kit.index
 for(let i=0;i<indices.length;i+=3){
    const tag=kit.pattern.getW(indices[i])
    const dst=tag===20?kinds.Pillars:tag===13?kinds.Scent:tag===15?kinds.Ivory:kinds['Chased caparison']
    dst.push(indices[i],indices[i+1],indices[i+2])
 }
 all.splice(all.indexOf(kit),1)
 for(const [name,ix] of Object.entries(kinds))if(ix.length)all.push({...kit,name,index:Uint32Array.from(ix)})
 console.log('Mounted',id,bones,'bones',all.reduce((n,g)=>n+g.index.length,0)/3,'triangles')
 for(let lod=0;lod<6;lod++){
    const sections=[]
    const g=reduce(all,lod,sections,cost,{allowDrop:true,preserve:['Pillars','Ivory'],error:[.019,.041,.068,.137,.29,.442][lod]})
    const record={sections}
    grades.push(g)
    console.log('Company',id,'level',lod,g.points.length/3,'points',g.tris.length/3,'triangles')
    levels.push(record)
 }
 if(!process.env.DIRECT){
    console.time('Print')
    grades.splice(1,5,...printShell(grades[0],grades.slice(1),[1024,736,544,384,240]))
    console.timeEnd('Print')
 }
 for(const [k,g] of grades.entries())for(const [key,a] of Object.entries(g))levels[k][key]=key==='size'?a:store(a)
 entries.push({id,frameCount,bones,levels,atlas:store(frames),joints:palette.map(({o})=>o.name)})
 if(process.env.ONE)break
}
const data=gzipSync(packageLibrary(),{level:8})
writeFileSync(process.env.HERD_OUT||'assets/Akasha/Yutha.bin',data)
console.log('Yutha',data.length,'bytes')

