// Unified facial animation, XPBD tissue solver, anatomical eyelid/brow/oral
// deformation, skin/cornea shaders, Hindi phonetic lip sync, and approved
// boarding kick/bow-grip corrections for the live Chakravyuha campaign.
import {Frustum,Matrix4,Sphere,Vector3} from 'three'
import {portraitBuffers} from './portrait-buffers.mjs'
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

export function attachFacialSystem(world,cast,flags){
  // Fallen guards can be beside the camera but entirely below the frame.
  // Keep a generous head-sized margin and retain off-camera detail when
  // the reflected view is active.
  const view=new Frustum(),clip=new Matrix4(),headBounds=new Sphere(new Vector3(),.38)
  const faces=attachFaces(cast,{
    level:flags.quality==='fast'?null:'live',
    fitLids:true,
    rendering:true,
    subject:'hero',
    acting:false,
    camera:world.camera,
    inView(point){
      if(flags.quality!=='balanced')return true
      headBounds.center.copy(point)
      return view.intersectsSphere(headBounds)
    },
    simulation:{
      takes:bakedTakes,
      ...(flags.quality==='balanced'?{hz:60,sweeps:1,cheek:{cadence:3}}:{}),
    },
  })
  const boarding=correction(cast)
  const hostAfterPose=world.afterPose
  world.portraitBuffers=portraitBuffers(faces.actors)
  const hero=faces.actors[0],toCam=new Vector3(),headFwd=new Vector3()
  let frameEvents=[],xpbdActive=flags.quality!=='fast'

  function resolveLevel(state){
    if(flags.quality==='fast'){xpbdActive=false;return null}
    // The opening take goes from a portrait to a rear chase, then
    // back to a close profile. Keep playing the take through both cuts,
    // but use the ordinary gameplay visibility test on the chase.
    const charge=state.id==='charge'
    if(state.mode==='title'||state.clinch||flags.quality==='ultra'||!charge&&bakedTakeIds.includes(state.id)){
      xpbdActive=true;return 'live'
    }
    const cam=world.camera,head=hero.position()
    toCam.subVectors(cam.position,head)
    const dist=toCam.length()
    if(dist>1e-4)toCam.multiplyScalar(1/dist)
    headFwd.set(0,0,1).transformDirection(hero.socket.matrixWorld).normalize()
    const facing=headFwd.dot(toCam)
    // Hysteresis prevents rapid toggling when orbiting near the threshold.
    // A rear view in the last duel still needs body animation, but
    // the eyelid and cheek solve is only visible in a close reverse shot.
    const pixels=.22*world.size.y*Math.abs(cam.projectionMatrix.elements[5])/(2*Math.max(.01,dist))
    if(charge&&!view.intersectsSphere(headBounds.set(head,.38))){
      xpbdActive=false
    }else if(xpbdActive){
      if(pixels<84||facing<-.23)xpbdActive=false
    }else if(pixels>105&&facing>-.08){
      xpbdActive=true
    }
    return xpbdActive?'live':null
  }

  world.afterPose=state=>{
    boarding.source(()=>{
      if(flags.quality==='balanced'){
        const c=world.camera
        view.setFromProjectionMatrix(clip.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
      }
      const nextLevel=resolveLevel(state)
      // A nearby driver or guard can face the lens while the hero has
      // his back to it. Retain the original close-up pass on that actor.
      faces.closeCast=state.id==='charge'&&flags.quality==='balanced'
      faces.level=nextLevel
      faces.simulation.trackHidden=flags.quality==='balanced'&&!nextLevel
      faces.fitLids=faces.cpuDeform=!!nextLevel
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
    world.portraitBuffers=null
    world.afterPose=hostAfterPose
  }
  return {faces,boarding,syncQuality,prepare,prewarm:faces.prewarm,applyBoarding,restoreBoarding,onContextRestored,reset,dispose}
}
