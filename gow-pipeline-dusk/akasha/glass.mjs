import {SurfaceLoader} from '../delivery/surfaces.mjs'
import * as T from 'three'
import {ghosts} from './objective.mjs'
const load=new SurfaceLoader()
const plate=load.loadAsync('/gow-pipeline-dusk/assets/Akasha/Star.png')
export const diffraction=plate.then(texture=>{
 texture.name='Nine iris blades • log PSF'
 texture.colorSpace=T.NoColorSpace
 return texture
})
const vs=/* glsl */`
 out vec2 st;
 void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const solar=/* glsl */`
 precision highp float;
 uniform vec2 tangent;
 uniform vec2 projection;
 uniform sampler2D rawHDR;
 uniform sampler2D opaque;
 out vec4 meter;
 void main(){
  const int samples=97;
  vec2 mid=.5+.5*tangent*projection;
  float total=0.;
  for(int i=0;i<samples;i++){
   float j=float(i),a=2.39996323*j;
   vec2 offset=sqrt((j+.14)/float(samples))*vec2(cos(a),sin(a));
   vec2 p=mid+.00314*projection*offset;
   float d=textureLod(opaque,p,0.).x;
   vec3 energy=textureLod(rawHDR,p,0.).rgb;
   float light=smoothstep(1.4,14.,dot(energy,vec3(.32,.59,.09)));
   total+=light*step(.999996,d);
  }
  float gate=1.-smoothstep(.92,1.,max(abs(mid.x-.5),abs(mid.y-.5))*2.);
  meter=vec4(total*gate/float(samples));
 }`
const shine=/* glsl */`
 precision highp float;
 in vec2 st;
 uniform sampler2D meter;
 uniform sampler2D pattern;
 uniform vec2 tangent;
 uniform vec2 projection;
 uniform vec3 gain;
 out vec4 glow;
 void main(){
   vec2 v=(st*2.-1.)/projection-tangent;
   float r=length(v);
   vec3 spectrum=textureLod(pattern,.5+v/.576,0.).rgb;
   // Unpack the optical tail without reintroducing the zero-order lobe.
   vec3 power=max(vec3(0.),exp2(20.*spectrum)-1.);
   power*=1.-smoothstep(.249,.288,r);
   float spread=1./(1.+161.*r*r);
   vec3 star=vec3(1.,.619,.284)*min(vec3(.86),power*.00001079);
   vec3 haze=vec3(.054,.024,.009)*spread+vec3(.0047,.0032,.0021)/(1.+7.*r*r);
   float amount=texelFetch(meter,ivec2(0),0).r;
   glow=vec4((star*gain.x+haze*gain.y)*amount,1.);
 }`
const cascadeV=/* glsl */`
 uniform vec2 tangent;
 uniform vec2 projection;
 uniform sampler2D meter;
 uniform vec3 gain;
 in vec2 path;
 in vec3 radiance;
 in vec4 baffle;
 out vec2 iris;
 flat out vec3 color;
 flat out vec4 stops;
 void main(){
   iris=position.xy*2.32;
   vec2 offset=tangent*path.y+iris*path.x;
   gl_Position=vec4(projection*offset,0.,1.);
   color=radiance*texelFetch(meter,ivec2(0),0).r*gain.z;
   stops=baffle;
 }`
const cascadeF=/* glsl */`
 precision highp float;
 in vec2 iris;
 flat in vec3 color;
 flat in vec4 stops;
 uniform vec2 tangent;
 out vec4 glow;
 void main(){
  float shape=length(iris);
  float a=mod(atan(iris.y,iris.x)-.041+.349066,.698132)-.349066;
  float d=shape*(.32+.68*cos(a));
  float clipA=length(iris*stops.x+tangent*stops.y);
  float clipB=length(iris*stops.z+tangent*stops.w);
  vec3 q=vec3(max(d,max(clipA,clipB)))*vec3(.976,1.,1.031);
  vec3 flux=1.-smoothstep(vec3(.754),vec3(1.126),q);
  flux*=vec3(.618)+.54*exp(-85.*(q-.896)*(q-.896));
  glow=vec4(color*flux,1.);
 }`

function pairs(){
 // Limit the set to paths which can produce a visible reflection.
 const active=ghosts.filter(o=>o.energy/(o.radius**2+.00082)>.014)
 const paths=[],stops=[],light=[]
 for(const pair of active){
  const {energy,colour,radius,offset,bounds}=pair
  paths.push(radius,offset)
  const power=energy/(radius*radius+.00082)
  light.push(...colour.map((c,i)=>c*power*[.082,.053,.027][i]))
  // The two sides of the baffle that constrain a slanting bundle most.
  for(const side of [1,-1]){
   let near=Infinity,clip
   for(const b of bounds){
    if(Math.abs(b.size)<.00001)continue
    const dist=(1-side*Math.sign(b.size)*b.shift*.297)/Math.abs(b.size)
    if(dist<near){near=dist;clip=b}
   }
   stops.push(clip.size,clip.shift)
  }
 }
 const plane=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry()
 g.setAttribute('position',plane.attributes.position)
 g.setIndex(plane.index)
 for(const [key,array,size] of [['path',paths,2],['radiance',light,3],['baffle',stops,4]]){
  g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(array),size))
 }
 g.instanceCount=active.length
 return g
}
export function reflections(w,h,sun,psf){
 const projected=new T.Vector3()
 const scene=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const target=(w,h)=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false})
 const measured=target(1,1),bloom=target(Math.ceil(w/2),Math.ceil(h/2))
 const controls={meter:{value:measured.texture},rawHDR:{value:null},opaque:{value:null},
   tangent:{value:new T.Vector2()},projection:{value:new T.Vector2()},
   pattern:{value:psf},gain:{value:new T.Vector3()}}
 function shader(name,fragmentShader,vertexShader=vs,additive=false){
   return new T.ShaderMaterial({name,glslVersion:T.GLSL3,fragmentShader,vertexShader,uniforms:controls,
    depthTest:false,depthWrite:false,toneMapped:false,transparent:additive,
    blending:additive?T.AdditiveBlending:T.NoBlending})
 }
 const measure=shader('Meter through smoke',solar),rays=shader('Sun diffraction',shine)
 const pair=shader('Secondary reflections',cascadeF,cascadeV,true)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),measure)
 const ghost=new T.Mesh(pairs(),pair)
 ghost.frustumCulled=quad.frustumCulled=false
 scene.add(quad,ghost)
 function resize(w,h){bloom.setSize(Math.ceil(w/2),Math.ceil(h/2))}
 function render(renderer,camera,source,depth,options){
  const scale=options.flare??1
  if(!scale||!psf)return null
  projected.copy(sun).transformDirection(camera.matrixWorldInverse)
  if(projected.z>=-.06)return null
  const p=camera.projectionMatrix.elements
  const x=-projected.x/projected.z,y=-projected.y/projected.z
  if(Math.abs(p[0]*x)>1||Math.abs(p[5]*y)>1)return null
  controls.projection.value.set(p[0],p[5])
  controls.tangent.value.set(x,y)
  controls.gain.value.set(options.star??1.51,options.veil??.94,options.ghosts??.428).multiplyScalar(scale)
  return draw(renderer,source,depth)
 }
 function draw(renderer,source,depth){
  controls.rawHDR.value=source;controls.opaque.value=depth
  const target=renderer.getRenderTarget()
  try{
   quad.material=measure
   ghost.visible=false
   renderer.setRenderTarget(measured)
   renderer.render(scene,eye)
   quad.material=rays
   ghost.visible=true
   renderer.setRenderTarget(bloom)
   renderer.render(scene,eye)
  }finally{renderer.setRenderTarget(target)}
  return bloom.texture
 }
 return {render,resize,prewarm(renderer,source,depth){
  if(!psf)return
  // The first orbit toward the sun should only update the uniforms.
  controls.projection.value.set(1,1)
  controls.tangent.value.set(0,0)
  controls.gain.value.set(0,0,0)
  draw(renderer,source,depth)
 },dispose(){
  for(const r of [measure,rays,pair,quad.geometry,ghost.geometry,measured,bloom])r.dispose()
 }}
}
