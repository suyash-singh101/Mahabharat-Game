// Unified facial animation, XPBD tissue solver, anatomical eyelid/brow/oral
// deformation, skin/cornea shaders, Hindi phonetic lip sync, and approved
// boarding kick/bow-grip corrections for the live Chakravyuha campaign.
import {Vector3} from 'three'
import {loadCuticle} from '../work/face-lab/runtime/dermis.mjs'
import {loadStroma,weave} from '../work/face-lab/runtime/stroma.mjs'
import {loadVolume} from '../work/face-lab/runtime/volume/index.mjs'
import {fetchTake,takeKey} from '../work/face-lab/runtime/volume/record.mjs'
import {refreshFieldTextures} from '../work/face-lab/runtime/fields.mjs'
import {attachFaces} from '../work/face-lab/runtime/index.mjs'
import {correction} from '../work/face-lab/runtime/boarding/index.mjs'

export const bakedTakeIds=['charge','boarding','disarm','splinter','fall']
export const faceAssets=[
  ['cuticle.png','cuticle.png'],
  ['stroma.bin','stroma.bin'],
  ['tissue.wasm','volume/tissue.wasm'],
  ...bakedTakeIds.map(id=>[`takes/${id}-hero.bin`,`takes/${id}-hero.bin`]),
]

export function faceAssetUrl(name,devRelative=name){
  if(typeof window!=='undefined'&&typeof window.journeyAsset==='function'){
    return window.journeyAsset('/face-media/'+name)
  }
  if(typeof import.meta!=='undefined'&&import.meta.env&&import.meta.env.PROD){
    return new URL('./face-media/'+name,document.baseURI).href
  }
  return new URL('../work/face-lab/runtime/'+devRelative,import.meta.url).href
}

let cuticleTexture=null,loadedPromise=null
const bakedTakes=new Map()
export function preloadFaceAssets(){
  return loadedPromise??=Promise.all([
    loadVolume(faceAssetUrl('tissue.wasm','volume/tissue.wasm')),
    loadStroma(faceAssetUrl('stroma.bin','stroma.bin')),
    ...bakedTakeIds.map(id=>fetchTake(faceAssetUrl(`takes/${id}-hero.bin`,`takes/${id}-hero.bin`))
      .then(t=>bakedTakes.set(takeKey(id,'hero'),t)).catch(()=>null)),
  ]).then(()=>loadCuticle(faceAssetUrl('cuticle.png','cuticle.png')))
    .then(tex=>{cuticleTexture=tex;return true})
    .catch(err=>{
      console.warn('Enhanced facial runtime unavailable, falling back to base portraits:',err)
      return false
    })
}

const closeScenes=new Set(['charge','boarding','disarm','splinter','duel','fall'])
export function attachFacialSystem(world,cast,flags){
  const faces=attachFaces(cast,{
    level:flags.quality==='fast'?null:'live',
    fitLids:true,
    rendering:true,
    subject:'hero',
    acting:false,
    camera:world.camera,
    simulation:{
      takes:bakedTakes,
      ...(flags.quality==='balanced'?{hz:60,sweeps:1,cheek:{cadence:3}}:{}),
    },
  })
  const boarding=correction(cast)
  const hostAfterPose=world.afterPose
  const hero=faces.actors[0],toCam=new Vector3(),headFwd=new Vector3()
  let frameEvents=[],xpbdActive=flags.quality!=='fast'

  function resolveLevel(state){
    if(flags.quality==='fast'){xpbdActive=false;return null}
    if(state.mode==='title'||state.clinch||state.scene?.kind==='scene'||closeScenes.has(state.id)){
      xpbdActive=true;return 'live'
    }
    const cam=world.camera,head=hero.position()
    toCam.subVectors(cam.position,head)
    const dist=toCam.length()
    if(dist>1e-4)toCam.multiplyScalar(1/dist)
    headFwd.set(0,0,1).transformDirection(hero.socket.matrixWorld).normalize()
    const facing=headFwd.dot(toCam)
    // Hysteresis prevents rapid toggling when orbiting near the threshold.
    if(xpbdActive){
      if(dist>4.4||facing<-.32)xpbdActive=false
    }else if(dist<3.8&&facing>-.15){
      xpbdActive=true
    }
    return xpbdActive?'live':null
  }

  world.afterPose=state=>{
    boarding.source(()=>{
      const nextLevel=resolveLevel(state)
      faces.level=nextLevel
      const closeShot=state.mode==='title'||!!state.clinch||state.scene?.kind==='scene'||closeScenes.has(state.id)
      faces.fitLids=flags.quality!=='fast'&&(!!nextLevel||closeShot)
      faces.cpuDeform=flags.quality!=='fast'&&(!!nextLevel||closeShot)
      faces.mixOnce(s=>hostAfterPose?.(s),state)
      faces.update(state,frameEvents)
    })
  }

  function syncQuality(){
    const next=flags.quality==='fast'?null:'live'
    xpbdActive=!!next
    faces.fitLids=!!next
    faces.cpuDeform=!!next
    faces.simulation.takes=bakedTakes
    if(flags.quality==='balanced'){faces.simulation.hz=60;faces.simulation.sweeps=1;faces.simulation.cheek={cadence:3}}
    else{delete faces.simulation.hz;delete faces.simulation.sweeps;delete faces.simulation.cheek}
    if(faces.level!==next){
      faces.level=next
      faces.reset()
    }
  }
  function prepare(events=[]){
    frameEvents=events
    faces.prepare()
  }
  function applyBoarding(s){
    if(faces.enabled&&faces.simulation.boarding!==false){
      boarding.apply(s,faces.simulation.boarding)
    }
  }
  function restoreBoarding(){
    boarding.restore()
    frameEvents=[]
  }
  function onContextRestored(){
    if(cuticleTexture)cuticleTexture.needsUpdate=true
    if(weave)weave.needsUpdate=true
    refreshFieldTextures()
    faces.reset()
  }
  function reset(){
    boarding.reset()
    faces.reset()
  }
  function dispose(){
    boarding.dispose()
    faces.dispose()
    world.afterPose=hostAfterPose
  }
  return {faces,boarding,syncQuality,prepare,applyBoarding,restoreBoarding,onContextRestored,reset,dispose}
}
