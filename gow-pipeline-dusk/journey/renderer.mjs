import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {soldier} from '../combat.mjs'
import {fitSoldier} from '../grip.mjs'
import {colourTransform} from '../akasha/display.mjs'
import {fieldProbe} from '../akasha/probe.mjs'
import {createGIBridge} from '../gi-bridge.js'
import {createFroxelFog} from '../froxel-fog.js'
import {createBattlefieldTerrain} from '../terrain.js'
import {updateMaterialUniforms} from '../materials.js'
import {createKurukshetraStage} from '../calibration.js'
import {createGoWComposer} from '../composer.js'
import {sunDetail} from '../akasha/sun.mjs'
import {diffraction} from '../akasha/glass.mjs'
import {hostShadows} from '../akasha/horizon.mjs'
import {ratha} from '../akasha/ratha.mjs'
import {roadClearance,frontRank} from './ranks.mjs'
import {smooth,mix,clamp} from './math.mjs'
import {initKTX2,releaseKTX2Workers} from '../akasha/ktx2.mjs'

const features=['taa','froxelFog','skinSSS','specOcclusion','microDetail','anisoHair','groundTrails','gi3D','heroRim','filmGrade']
const {max,min,sin,cos,sqrt}=Math
async function bowman(name,root){
 const o=await soldier(name,root,new GLTFLoader())
 const sample=o.play,weapon=fitSoldier(o)
 o.play=(clip,t,layer,clock)=>{sample(clip,t,layer,clock);weapon.fit(clip,t)}
 o.group.visible=false
 return o
}
export async function battlefield(canvas,options,progress){
 const params=new URLSearchParams(location.search)
 const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false})
 renderer.debug.checkShaderErrors=params.has('checkShaders')
 initKTX2(renderer)
 renderer.outputColorSpace=T.SRGBColorSpace
 renderer.toneMapping=T.NoToneMapping
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.BasicShadowMap
 // Guard WebGL handle deletion across context restore generations so Three.js
 // stale dispose listeners never trigger GL_INVALID_OPERATION (1282).
 let contextGeneration=0
 const gl=renderer.getContext()
 if(gl&&!gl.__kuraGenGuard){
   gl.__kuraGenGuard=true
   const owners=new WeakMap()
   for(const name of ['createTexture','createFramebuffer','createRenderbuffer','createBuffer','createVertexArray','createProgram','createShader']){
     const fn=gl[name]
     if(typeof fn!=='function')continue
     gl[name]=function(...args){
       const obj=fn.apply(this,args)
       if(obj)owners.set(obj,contextGeneration)
       return obj
     }
   }
   for(const name of ['deleteTexture','deleteFramebuffer','deleteRenderbuffer','deleteBuffer','deleteVertexArray','deleteProgram','deleteShader']){
     const fn=gl[name]
     if(typeof fn!=='function')continue
     gl[name]=function(obj){
       if(contextGeneration>0&&obj&&(owners.get(obj)??0)!==contextGeneration)return
       return fn.call(this,obj)
     }
   }
 }
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,innerWidth/innerHeight,.067,728)
 const size=new T.Vector2()
 const toggles={...Object.fromEntries(features.map(k=>[k,true])),splitPos:.5,exposure:1}
 let gi,composer,frames=0,lastTime=0
 function resize(){
   const w=innerWidth,h=innerHeight
   const target=options.quality==='ultra'?2136:options.quality==='fast'?1104:1552
   const pixelRatio=min(devicePixelRatio,sqrt(target*target*.5625/(w*h)))
   renderer.setPixelRatio(pixelRatio)
   renderer.setSize(w,h,false)
   renderer.getDrawingBufferSize(size)
   camera.aspect=w/h;camera.updateProjectionMatrix()
   composer?.resize(size.x,size.y)
 }
 resize()
 addEventListener('resize',resize)
 progress(.04,'Lighting the plain')
 ;[gi,scene.userData.print,scene.userData.psf]=await Promise.all([createGIBridge(renderer,scene),colourTransform(renderer,params),diffraction])
 const fog=createFroxelFog(renderer,camera,gi.sunLight,options.quality!=='ultra')
 const terrain=createBattlefieldTerrain(renderer,scene,gi)
 await terrain.ready
 progress(.19,'Raising the seven rings')
 const stage=await createKurukshetraStage(scene,gi,fog,terrain)
 const {fight}=stage
 const soil=fight.soil
 progress(.57,'Preparing the chariots')
 const [prince,reserve,...wings]=await Promise.all([
   ...['prince','reserve'].map(role=>ratha(stage.root,soil,gi,role)),
   ...['Archer-A','Archer-B'].map(name=>bowman(name,stage.root)),
 ])
 const cars=[stage.car,reserve]
 // The portrait system runs on the seat's own visibility. Propagate the
 // carrier's state before it evaluates a hidden mahout, archer or driver.
 const seats=[...stage.crew.map(([,o])=>o.group),stage.car.driver.root]
 const suspended=new Set()
 function crews(){
   for(const o of seats){
     if(suspended.delete(o))o.visible=true
     if(!o.visible)continue
     for(let p=o.parent;p&&p!==stage.root;p=p.parent){
       if(p.visible)continue
       suspended.add(o);o.visible=false
       break
     }
   }
 }
 for(const c of cars)c.archer.group.visible=false
 for(const actor of [stage.nativeHero.root,...fight.unit.map(u=>u.group),...fight.foes.map(o=>o.group),...wings.map(o=>o.group)]){
   actor.traverse(o=>{if(o.isMesh&&!o.material?.transparent)o.renderOrder=-3})
 }
 const ground=terrain.group.getObjectByName('Kurukshetra earth')
 if(ground)ground.renderOrder=5
 const sun=gi.sunLight,offset=sun.position.clone().sub(sun.target.position)
 progress(.71,'Drawing the battle lines')
 roadClearance(stage,soil)
 const outer=hostShadows(scene,renderer,stage,terrain,sun,fog)
 const files=frontRank(stage,soil,camera)
 const imprint=sunDetail(scene,renderer,stage,sun)
 composer=createGoWComposer(renderer,scene,camera,gi,fog,stage)
 const reset=()=>composer.resetHistory()
 const bake=()=>{fieldProbe(renderer,scene,stage,gi);reset()}
 async function prewarm(){
   const names=new Set(['Shattered sun dhal','Vanguard • spear glint','Carbon steel • cinders','Loess','Hot metal','Spear tell','Elephant lane','Spear slam','The closing ring'])
   const extraRoots=[stage.nativeHero.root,...fight.unit.map(u=>u.group),...fight.foes.map(o=>o.group),prince.cart,reserve.cart,...wings.map(o=>o.group)]
   const savedVis=[],savedRanges=[],savedCounts=[],seen=new Set()
   const showChain=o=>{
     for(let p=o;p;p=p.parent){
       if(!p.visible&&!seen.has(p)){seen.add(p);savedVis.push(p);p.visible=true}
     }
   }
   for(const r of extraRoots)if(r){
     showChain(r)
     r.traverse(o=>{
       if(!o.visible&&!seen.has(o)){seen.add(o);savedVis.push(o);o.visible=true}
     })
   }
   scene.traverse(o=>{
     if(!names.has(o.name))return
     showChain(o)
     if(o.isMesh&&o.geometry){
       const g=o.geometry
       if(g.isInstancedBufferGeometry&&g.instanceCount===0){
         savedCounts.push([g,g.instanceCount]);g.instanceCount=1
       }else if(g.drawRange&&g.drawRange.count===0){
         savedRanges.push([g,g.drawRange.start,g.drawRange.count]);g.setDrawRange(0,3)
       }
     }
   })
   const tinyRT=new T.WebGLRenderTarget(8,8,{depthBuffer:true,stencilBuffer:false})
   const savedTarget=renderer.getRenderTarget()
   try{
     stage?.detail?.prewarm?.(6)
     if(typeof renderer.compileAsync==='function')await renderer.compileAsync(scene,camera)
     else renderer.compile(scene,camera)
     composer?.prewarm?.(camera)
     imprint?.draw?.(camera,toggles)
     renderer.setRenderTarget(tinyRT)
     renderer.render(scene,camera)
     releaseKTX2Workers()
   }finally{
     renderer.setRenderTarget(savedTarget)
     tinyRT.dispose()
     for(const [g,c] of savedCounts)g.instanceCount=c
     for(const [g,s,c] of savedRanges)g.setDrawRange(s,c)
     for(const p of savedVis)p.visible=false
   }
 }
 function rebuildGpu(){
   contextGeneration++
   renderer.outputColorSpace=T.SRGBColorSpace
   renderer.toneMapping=T.NoToneMapping
   renderer.shadowMap.enabled=true
   renderer.shadowMap.type=T.BasicShadowMap
   const previousEnv=scene.environment
   scene.environment=null
   if(gi?.sunLight?.shadow?.map){gi.sunLight.shadow.map.dispose();gi.sunLight.shadow.map=null}
   if(gi?.sunLight?.shadow?.mapPass){gi.sunLight.shadow.mapPass.dispose();gi.sunLight.shadow.mapPass=null}
   const probeUniform=gi?.sharedUniforms?.uProbeVolume
   if(probeUniform?.atlases){for(const a of probeUniform.atlases)renderer.initTexture(a)}
   else if(probeUniform?.value)renderer.initTexture(probeUniform.value)
   let tempSky=null,skyGen=null
   try{
     if(gi?.skyMesh){
       gi.skyMesh.userData.invalidateSky?.()
       gi.skyMesh.userData.updateSky?.(renderer,camera,true,toggles)
       skyGen=new T.PMREMGenerator(renderer)
       const probeScene=new T.Scene()
       const clone=new T.Mesh(gi.skyMesh.geometry,gi.skyMesh.material)
       clone.frustumCulled=false
       probeScene.add(clone)
       const refl=gi.skyMesh.material?.uniforms?.reflecting
       if(refl)refl.value=1
       try{
         tempSky=skyGen.fromScene(probeScene,0,.1,240,{size:256})
         scene.environment=tempSky.texture
       }finally{if(refl)refl.value=0}
     }
     outer.bake()
     imprint.draw(camera,toggles)
     fieldProbe(renderer,scene,stage,gi)
   }catch(err){
     scene.environment=previousEnv
     throw err
   }finally{
     skyGen?.dispose()
     tempSky?.dispose()
   }
   fog.update(camera,gi.sunLight,lastTime,{...toggles,froxelFog:false})
   renderer.shadowMap.needsUpdate=true
   gi.update(lastTime,toggles)
   resize()
   composer.resetHistory()
 }
 if(!options.managedRecovery){
   canvas.addEventListener('webglcontextlost',e=>e.preventDefault(),false)
   canvas.addEventListener('webglcontextrestored',()=>{Promise.resolve().then(rebuildGpu)},false)
 }
 resize()
 stage.hero.root.visible=false
 const h=stage.nativeHero.root
 h.visible=true
 const feet=scene.userData.footing??soil
 const venue={stage,prince,wings,cars,camera,renderer,scene,gi,soil,feet,terrain,composer,size,reset,bake,prewarm,rebuildGpu,toggles,resize,render,
   stats:()=>({...composer.getStats(),frames,width:size.x,height:size.y})}
 function render(dt,s){
   const fast=options.quality==='fast',film=options.quality==='ultra'
   const time=s.mode==='title'?s.elapsed:s.time+s.over
   lastTime=time
   const dark=clamp((s.ring-3)/4)
   const close=s.scene.kind!=='fight'&&s.scene.kind!=='ride'
   const rain=s.id==='rain'||s.id==='splinter'||s.id==='drona'
   const light=s.id==='fall'?smooth(s.age,6.4,13):0
   const near=camera.position.distanceTo(h.position)<6
   Object.assign(toggles,{
     terrainContact:!fast,objectMotion:film,motionCrowd:film,motionLite:!film,
     renderScale:film?1:fast?.66:.82,
     fastShadow:!film,
     fastFroxel:!film,
     fastWater:!film,
     halfRateVoxel:!film,
     voxels:film?1:2,
     fastLens:!film,
     lens:film,
     shadowMapSize:film?3072:fast?1024:1536,
     retinueMainLod:!film,
     grassError:film?.44:fast?1.8:1.4,
     rankError:film?1:fast?3.0:2.4,
     herdError:film?1:fast?3.0:2.4,
     pixelError:film?.676:fast?1.5:1.15,
     bodyError:film?1:fast?4.5:3.8,
     fieldError:film?1:fast?2.6:2.0,
     shadowError:film?1.18:fast?7:6,
     motionError:film?1.65:6,
     sunDetail:film&&near,mirror:film,waterReflection:true,
     contact:fast?0:film?1:.95,occlusion:film?1.24:-1,
     exposure:(options.brightness??1)*(1.06-.091*dark+.16*light),
     bounce:5.68+dark*1.32,smoke:fast?.64:1+dark*.22,
     sand:dark>.54?0xffc08b:0xffdab5,
     sun:1.72-.29*dark-.22*rain,
     shutter:!film||options.steady?0:s.freeze>0?.041:s.challenge?.shoot?.069:s.mounted||close?.117:.102,
   })
   if(s.mounted){
     sun.target.position.copy(h.position)
     sun.target.position.y+=.67
   }else sun.target.position.set(0,1.28,-4)
   sun.position.copy(sun.target.position).add(offset)
   gi.update(time,toggles)
   files.update(s)
   terrain.update(dt,time,toggles,s.scene.kind==='fight'?s:null)
   crews()
   stage.update(dt,time,camera,toggles,s)
   venue.afterPose?.(s)
   updateMaterialUniforms(time,camera,toggles,composer.getStats().frameIndex??frames)
   imprint.draw(camera,toggles)
   composer.render(time,dt,toggles)
   frames++
 }
 return venue
}
