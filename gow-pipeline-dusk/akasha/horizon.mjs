import {yieldTask,sliceBudget} from './loading.mjs'
import {waitForGPU} from './warmup.mjs'
// One orthographic light-space cache for the *distant* troops and trees.
// Their major silhouettes are static. The first ranks, moving feet and
// weapons are still drawn into the two live shadow cascades every frame.
import * as T from 'three'
const layer=7
export async function hostShadows(scene,renderer,stage,terrain,light,fog){
 await stage.army.formation.prepareGround()
 await yieldTask()
 const group=stage.army.formation.host
 const w=Math.min(renderer.capabilities.maxTextureSize,8192)
 const h=Math.round(w*.25)
 const target=new T.WebGLRenderTarget(w,h,{format:T.RedFormat,type:T.UnsignedByteType})
 const depth=target.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
 depth.name='The host at sunset'
 depth.minFilter=depth.magFilter=T.LinearFilter
 depth.compareFunction=T.LessEqualCompare
 const sun=light.position.clone().sub(light.target.position).normalize()
 const focus=new T.Vector3(0,5,0),cam=new T.OrthographicCamera(-193,193,48.25,-48.25,.5,447)
 cam.layers.set(layer)
 cam.position.copy(focus).addScaledVector(sun,220)
 cam.lookAt(focus)
 cam.updateMatrixWorld()
 const matrix=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
 const uniforms={hostProjection:{value:matrix},hostDepth:{value:depth}}
 const silhouette=new T.MeshDepthMaterial({colorWrite:false,side:T.DoubleSide})
 const entries=[],receivers=new Set()
 function inject(o){
  const m=o?.material
  if(!m?.isMeshStandardMaterial||receivers.has(m))return
  receivers.add(m)
  const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|host'
  m.onBeforeCompile=function(shader,r){
   compile.call(this,shader,r)
   Object.assign(shader.uniforms,uniforms)
   shader.fragmentShader='#define KURA_HOST\n'+shader.fragmentShader
  }
 }
 function add(o){
  if(!o.isMesh||o.layers.mask===0)return
  // Wind-blown silk belongs to the live cascade. A persistent depth
  // imprint would continue to cut through it after the wind changed.
  if(o.geometry.attributes.aLoom){o.castShadow=true;inject(o);return}
  entries.push({o,material:o.material})
  o.layers.enable(layer)
  inject(o)
 }
 group.traverse(add)
 stage.root.getObjectByName('Battleline 28 m')?.traverse(add)
 stage.root.getObjectByName('Kurukshetra • plain')?.traverse(o=>{
  if(o.name.startsWith('Windbreak'))add(o)
 })
 inject(terrain.group.getObjectByName('Kurukshetra earth'))
 terrain.group.traverse(o=>{
   if(o.material?.userData?.hostReceiver){
     Object.assign(o.material.uniforms,uniforms)
     o.material.defines.KURA_HOST=1
     o.material.needsUpdate=true
   }
 })
 fog.horizon(uniforms)
 function bake(prepare=false){
  const saved=renderer.getRenderTarget(),enabled=renderer.shadowMap.enabled
  const auto=renderer.autoClear,bg=scene.background
  try{
   for(const {o} of entries)o.material=o.customDepthMaterial||silhouette
   scene.background=null
   renderer.shadowMap.enabled=false
   renderer.autoClear=false
   renderer.setRenderTarget(target)
   // Link the distant depth programs asynchronously before the large
   // shadow draw. Borrow the actual meshes without reparenting them.
   if(prepare){
     const batch=new T.Group()
     batch.children=entries.map(e=>e.o)
     return renderer.compileAsync(batch,cam,scene)
   }
   renderer.clear(false,true,false)
   renderer.render(scene,cam)
  }finally{
   for(const {o,material} of entries)o.material=material
   scene.background=bg
   renderer.shadowMap.enabled=enabled
   renderer.autoClear=auto
   renderer.setRenderTarget(saved)
  }
 }
 // Three sorts the full shadow list by depth. Compute the same first-use
 // bounds in batches so it doesn't skin an entire rank inside render().
 scene.updateMatrixWorld()
 const budget=sliceBudget()
 for(const {o} of entries){
   const source=o.boundingSphere===undefined?o.geometry:o
   if(source.boundingSphere===null)source.computeBoundingSphere()
   if(budget())await yieldTask()
 }
 await yieldTask()
 await bake(true)
 await waitForGPU(renderer)
 bake()
 await waitForGPU(renderer)
 return {bake,dispose(){
  for(const {o} of entries)o.layers.disable(layer)
  silhouette.dispose();depth.dispose();target.dispose()
 }}
}
export const hostWorld=/* glsl */`
 #ifdef KURA_HOST
   uniform mat4 hostProjection;
   uniform highp sampler2DShadow hostDepth;
   float hostShadowAt(vec3 world){
     vec3 q=(hostProjection*vec4(world,1.)).xyz*.5+.5;
     if(q.x<=.003||q.x>=.997||q.y<=.003||q.y>=.997)return 1.;
     vec2 pitch=1./vec2(textureSize(hostDepth,0));
     q.z-=.00049;
     float light=texture(hostDepth,q);
     vec2 d=vec2(1.,.41);
     const mat2 spin=mat2(-.73737,.67549,-.67549,-.73737);
     for(int i=0;i<5;i++){
       vec2 offset=d*pitch*sqrt(float(i)+.34)*.718;
       light+=texture(hostDepth,vec3(q.xy+offset,q.z+1.38*offset.y));
       d=spin*d;
     }
     float border=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
     return mix(1.,.027+.973*light/6.,smoothstep(.003,.022,border));
   }
 #endif
`


export const hostPCF=hostWorld+/* glsl */`
 #ifdef KURA_HOST
   float hostShadow(){
     return hostShadowAt(cameraPosition-vViewPosition*mat3(viewMatrix));
   }
   float hostShadowFast(){
     vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
     vec3 q=(hostProjection*vec4(world,1.)).xyz*.5+.5;
     if(q.x<=.003||q.x>=.997||q.y<=.003||q.y>=.997)return 1.;
     q.z-=.00049;
     float light=texture(hostDepth,q);
     float border=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
     return mix(1.,.027+.973*light,smoothstep(.003,.022,border));
   }
 #endif
`
