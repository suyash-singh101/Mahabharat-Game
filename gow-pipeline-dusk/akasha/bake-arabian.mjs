// Extract world-space curves in the warhorse's -Z forward frame.
// Source: "Arabian Horse" by vinish.dev, CC BY 4.0, supplied with
// Chakravyuha. Keep the original file and its attribution beside it.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {articulations} from './canter.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const dir='work/akash'
mkdirSync(dir,{recursive:true})
const loader=new GLTFLoader().register(parser=>{
  parser.json.materials=parser.json.materials.map(({name})=>({name}))
  return {name:'GeometryOnly'}
})
const bytes=readFileSync('assets/horses/arabian-horse.glb')
const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
const legs=['BL','BR','FL','FR']
const centre=['Root','Hips','Spine','Chest','Neck1','Neck2','Neck3','Head',
  'Ear_L','Ear_R','Tail1','Tail2','Tail3','Tail4','Tail5']
scene.rotation.y=Math.PI
const v=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler()
const turn=scene.quaternion.clone().invert()
function bone(name){
 const joint=scene.getObjectByName(name)
 return ()=>{
   joint.getWorldPosition(v)
   joint.getWorldQuaternion(q).multiply(turn)
   e.setFromQuaternion(q,'XYZ')
   return [v.x,v.y,v.z,e.x,e.y,e.z]
 }
}
const body=centre.map(k=>[k,bone(k)])
const chains=legs.map(k=>{
 const front=k[0]==='F'
 const limb=['Upper','Lower','Cannon','Hoof'].map(key=>bone((front?'Front':'Hind')+'_'+key+'_'+k[1]))
 return [k,()=>limb.map(read=>read())]
})
function snapshot(){
 scene.updateMatrixWorld(true)
 return Object.fromEntries([...body,...chains].map(([key,sample])=>[key,sample()]))
}
const doc={reference:snapshot(),source:'Arabian Horse / vinish.dev / CC BY 4.0',clips:{}}
import {bearingPoints} from './horn.mjs'
doc.target={}
for(const code of legs){
 const front=code[0]==='F'
 const markers=articulations(code).map(v=>v.toArray())
 const points=bearingPoints(front,articulations(code)[5])
 doc.target[code]={markers,points}
}
for(const name of ['Gallop','Trot','Walk','Idle']){
 const clip=animations.find(c=>c.name===name)
 const mixer=new T.AnimationMixer(scene),action=mixer.clipAction(clip).play()
 const times=clip.tracks[0].times
 const phase=[],frames=[]
 for(let i=0;i<times.length-1;i++){
   mixer.setTime(times[i])
   phase.push(times[i]/clip.duration)
   frames.push(snapshot())
 }
 doc.clips[name]={duration:clip.duration,phase,frames}
 console.log(name,clip.duration.toFixed(3),phase.length)
 action.stop()
}
writeFileSync(dir+'/input-motion.json',JSON.stringify(doc))
if(!process.env.NO_SOLVE)execFileSync(process.env.PYTHON||'python3',['akasha/retarget.py'],{
 stdio:'inherit',env:{...process.env,OPENBLAS_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1'}
})
