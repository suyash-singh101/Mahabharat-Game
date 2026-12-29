// Reuse the fitted warrior's closed hand for the drivers. Keep the wrist
// origin, the axis of the grasp and every weighted finger in one local frame.
import * as T from 'three'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {equip} from '../native-rig/formation.mjs'
import {holdAxis} from '../native-rig/fingers.mjs'
import {spearman} from './retinue-poses.mjs'
import {soldier} from '../combat.mjs'
import {pieceKey} from './identity.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const decoder=new GLTFLoader().register(parser=>{
 parser.json.materials=parser.json.materials.map(({name})=>({name}))
 return {name:'GeometryOnly'}
})
const loader={async loadAsync(path){
 const data=readFileSync(path.replace(/^\/gow-pipeline-dusk\//,''))
 return decoder.parseAsync(Uint8Array.from(data).buffer,'')
}}
const root=new T.Group()
const lib=await loader.loadAsync('assets/Enemies/Vanguard-Einherjar.glb')
const rig=equip(await soldier('Spearman-A',root,loader,0,true),lib,0)
spearman(rig,0).pose(0)
root.updateMatrixWorld(true)
const wrist=rig.bone('JORightWrist1'),mesh=rig.model.getObjectByName('Einherjar Vanguard_Arms_and_hands')
const file=readFileSync('assets/Akasha/Visibility.bin')
const base=4+file.readUInt32LE(),table=JSON.parse(file.toString('utf8',4,base))
const offset=base+table[pieceKey(mesh.geometry)]
if(!Number.isFinite(offset))throw Error('Rebuild visibility first')
const {index,attributes:{position:p}}=mesh.geometry
const a=new T.Vector3(),b=new T.Vector3()
const y=holdAxis(1),c=new T.Vector3(.052391,.103623,0)
const x=y.clone().cross(c).normalize(),z=x.clone().cross(y)
const frame=new T.Matrix4().makeBasis(x,y,z).invert().multiply(wrist.matrixWorld.clone().invert()).multiply(mesh.matrixWorld)
const scale=.802
const selected=[],ids=new Map()
for(let i=0;i<p.count;i++){
 mesh.getVertexPosition(i,a)
 a.applyMatrix4(frame).multiplyScalar(scale)
 if(a.z<-.047||a.length()>.199)continue
 // Straighten the remnant of the forearm under the glove cuff.
 const t=T.MathUtils.smoothstep(.034-a.z,0,.059)
 a.x-=t*(.008-.74*a.z);a.y+=t*(.003-.226*a.z)
 if(t>0){
   const f=T.MathUtils.lerp(1,.031/Math.max(.031,Math.hypot(a.x,a.y)),t)
   a.x*=f;a.y*=f
 }
 selected[i]=[a.x,a.y,a.z,...file.subarray(offset+3*i,offset+3*i+3)]
}
const points=[],tris=[]
function add(i){
 if(!ids.has(i)){
   ids.set(i,points.length/6)
   points.push(...selected[i])
 }
 return ids.get(i)
}
for(let i=0;i<index.count;i+=3){
 const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
 if(!selected[a]||!selected[b]||!selected[c])continue
 tris.push(add(a),add(b),add(c))
}
const length=Buffer.alloc(8)
length.writeUInt32LE(points.length/6);length.writeUInt32LE(tris.length,4)
const data=Buffer.concat([length,Buffer.from(Float32Array.from(points).buffer),Buffer.from(Uint16Array.from(tris).buffer)])
writeFileSync('assets/Akasha/Fist.bin',data)
console.log(points.length/6,tris.length/3,'grip centre (mm)',c.dot(z)*scale*1000,'grip axis',c.dot(y)*scale*1000,'bytes',data.length)
const box=new T.Box3()
for(let i=0;i<points.length;i+=6)box.expandByPoint(b.fromArray(points,i))
console.log(box.min.toArray(),box.max.toArray())
