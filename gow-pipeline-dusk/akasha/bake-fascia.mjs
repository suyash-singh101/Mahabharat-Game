// Offline muscle correctives. Supply neutral bind coordinates and the
// actual posed joints to the differential surface solver in fascia.py.
import * as T from 'three'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {prepareHorse} from './ashva.mjs'
import {readArabian} from './arabian.mjs'
import {gallop} from './gallop.mjs'
import {equineFace} from './chanfron.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const load=new GLTFLoader().register(parser=>{
 parser.json.materials=[{name:'Clay'}]
 return {name:'Rig'}
})
mkdirSync('work/akash',{recursive:true})
const scene=(await load.parseAsync(Uint8Array.from(readFileSync('../public/charge-ultra/models/warhorse_bay.glb')).buffer,'')).scene
const horse=scene.getObjectByName('WarhorseMesh')
prepareHorse(horse)
equineFace(horse)
const {geometry:g,skeleton:sk}=horse
const {position:p,normal:N,skinIndex:si,skinWeight:w}=g.attributes
const samples=Number(process.env.SAMPLES||52),travel=4.514
const motion=readArabian(Uint8Array.from(readFileSync(process.env.MOTION||'assets/Akasha/Arabian.bin')).buffer)
const animate=gallop({root:scene,motion},0,travel)
const channels=sk.bones.length*16
const poses=new Float32Array(samples*channels)
for(let i=0;i<samples;i++){
 animate(i/samples*travel/8.855,i/samples*travel)
 scene.updateMatrixWorld(true);sk.update()
 poses.set(sk.boneMatrices.subarray(0,channels),i*channels)
}
const data=[Uint32Array.of(p.count,g.index.count/3,samples,sk.bones.length),p.array,N.array,
 Uint32Array.from(g.index.array),Uint16Array.from(si.array),w.array,poses]
writeFileSync('work/akash/legs.dat',Buffer.concat(data.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))))
if(!process.env.NO_SOLVE)execFileSync(process.env.PYTHON||'python3',['akasha/fascia.py'],{stdio:'inherit',env:{...process.env,OPENBLAS_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1'}})
