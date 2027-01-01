import {gameBytes} from '../delivery/client.mjs'
import * as T from 'three'

// Shared angular cache. Corrections are expressed in neutral bind space,
// before skinning, in every pass.
let loading
export function fasciaSource(){
 return loading??=gameBytes(T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Fascia.bin')).catch(err=>{loading=null;throw err})
}
function isVisible(o){
 for(let p=o;p;p=p.parent)if(!p.visible)return false
 return true
}
function nearCamera(o,maxDistSq=144){
 let root=o
 while(root.parent)root=root.parent
 const cam=root.userData?.cameraPos
 if(!cam)return true
 const e=o.matrixWorld.elements
 const dx=e[12]-cam.x,dy=e[13]-cam.y,dz=e[14]-cam.z
 return dx*dx+dy*dy+dz*dz<=maxDistSq
}
function layout(g,cache){
 const [count,faces,frames,active]=new Uint32Array(cache,0,4)
 if(count!==g.attributes.position.count||faces*3!==g.index.count)throw Error('Fascia needs a matching horse sculpt')
 const unit=new Float32Array(cache,16,6),ids=new Uint16Array(cache,40,active)
 return {count,frames,active,unit,ids,atlas:new Int16Array(cache,40+active*2)}
}

// Same signed 16-bit deltas as the bake. Adjacent texels hold position and
// normal. Keep one immutable copy for the entire team, even across LODs.
const atlases=new WeakMap()
export const fasciaUniforms=new WeakMap()
function pack({count,active,frames,unit,ids,atlas}){
 const slots=new Uint16Array(count)
 for(let i=0;i<active;i++)slots[ids[i]]=i+1
 const width=2048,height=Math.ceil(2*active*frames/width)
 const pixels=new Int16Array(width*height*4)
 for(let i=0,j=0;i<atlas.length;i+=6,j+=8){
  pixels[j]=atlas[i];pixels[j+1]=atlas[i+1];pixels[j+2]=atlas[i+2]
  pixels[j+4]=atlas[i+3];pixels[j+5]=atlas[i+4];pixels[j+6]=atlas[i+5]
 }
 const texture=new T.DataTexture(pixels,width,height,T.RGBAIntegerFormat,T.ShortType)
 texture.name='Ashva • muscle corrections'
 texture.needsUpdate=true
 return {texture,slots:new T.BufferAttribute(slots,1),users:0,
   position:new T.Vector3().fromArray(unit),normal:new T.Vector3().fromArray(unit,3)}
}
export const fasciaShader=/* glsl */`
 attribute float aFascia;
 uniform highp isampler2D uFascia;
 uniform vec3 uPositionUnit,uNormalUnit;
 uniform vec4 uBend;
 vec3 correction(int i){
  return vec3(texelFetch(uFascia,ivec2(i&2047,i>>11),0).xyz);
 }
 vec3 flexDelta(vec4 frame,int lane,vec3 scale){
  if(aFascia<.5||frame.w==0.)return vec3(0.);
  int base=2*(int(aFascia)-1)+lane;
  vec3 a=correction(base+int(frame.x)),b=correction(base+int(frame.y));
  return (scale*frame.w)*(a+(b-a)*frame.z);
 }
`
export function gpuFascia(mesh,cache){
 const g=mesh.geometry,bake=layout(g,cache)
 const {active,frames}=bake
 const shared=atlases.get(cache)??pack(bake)
 atlases.set(cache,shared)
 shared.users++
 g.setAttribute('aFascia',shared.slots)
 g.setAttribute('coatBind',g.attributes.position)
 const phase=new T.Vector4(0,0,0,0)
 const uniforms={uFascia:{value:shared.texture},uPositionUnit:{value:shared.position},
  uNormalUnit:{value:shared.normal},uBend:{value:phase}}
 fasciaUniforms.set(g,uniforms)
 const depth=mesh.customDepthMaterial=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
 for(const m of [mesh.material,depth]){
  const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'|fascia'
  m.onBeforeCompile=function(s,r){
   compile.call(this,s,r)
   Object.assign(s.uniforms,uniforms)
   s.vertexShader=fasciaShader+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\ntransformed+=flexDelta(uBend,0,uPositionUnit);')
   if(m!==depth)s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',
    '#include <beginnormal_vertex>\nobjectNormal+=flexDelta(uBend,1,uNormalUnit);')
  }
 }
 mesh.material.addEventListener('dispose',function release(){
  this.removeEventListener('dispose',release)
  depth.dispose()
  if(!--shared.users){shared.texture.dispose();atlases.delete(cache)}
 })
 return (cycle,weight=1)=>{
  if(!isVisible(mesh)||!nearCamera(mesh))return
  const a=cycle*frames,fl=Math.floor(a),k=fl%frames
  phase.set(k*active*2,(k+1)%frames*active*2,a-fl,weight)
 }
}

// CPU reference used by the offline sculpt checks.
export function fascia(mesh,cache){
 const g=mesh.geometry,p0=g.attributes.position,n0=g.attributes.normal
 const {active,frames,unit,ids,atlas}=layout(g,cache),stride=active*6
 const rest=p0.clone(),norm=n0.array.slice(),base=rest.array
 p0.setUsage(T.DynamicDrawUsage);n0.setUsage(T.DynamicDrawUsage)
 const p1=p0.clone().setUsage(T.DynamicDrawUsage)
 const n1=n0.clone().setUsage(T.DynamicDrawUsage)
 g.setAttribute('coatBind',rest)
 g.userData.pingPongPos=true
 const u0=unit[0],u1=unit[1],u2=unit[2],u3=unit[3],u4=unit[4],u5=unit[5]
 let last,level
 return (cycle,weight=1)=>{
   if(!isVisible(mesh)||!nearCamera(mesh))return
   if(cycle===last&&weight===level||weight===0&&level===0)return
   last=cycle;level=weight
   const prevP=g.attributes.position
   const nextP=prevP===p0?p1:p0
   const nextN=g.attributes.normal===n0?n1:n0
   const x=nextP.array,y=nextN.array
   const a=cycle*frames,fl=Math.floor(a),k=fl%frames,t=a-fl
   let i=k*stride,j=(k+1)%frames*stride
   const w0=weight*u0,w1=weight*u1,w2=weight*u2,w3=weight*u3,w4=weight*u4,w5=weight*u5
   for(let l=0;l<active;l++,i+=6,j+=6){
     const v=ids[l]*3
     const a0=atlas[i],a1=atlas[i+1],a2=atlas[i+2],a3=atlas[i+3],a4=atlas[i+4],a5=atlas[i+5]
     x[v]=base[v]+w0*(a0+t*(atlas[j]-a0))
     x[v+1]=base[v+1]+w1*(a1+t*(atlas[j+1]-a1))
     x[v+2]=base[v+2]+w2*(a2+t*(atlas[j+2]-a2))
     y[v]=norm[v]+w3*(a3+t*(atlas[j+3]-a3))
     y[v+1]=norm[v+1]+w4*(a4+t*(atlas[j+4]-a4))
     y[v+2]=norm[v+2]+w5*(a5+t*(atlas[j+5]-a5))
   }
   nextP.needsUpdate=true;nextN.needsUpdate=true
   g.attributes.position=nextP
   g.attributes.normal=nextN
   if(g.attributes.priorPosition)g.attributes.priorPosition=prevP
 }
}
