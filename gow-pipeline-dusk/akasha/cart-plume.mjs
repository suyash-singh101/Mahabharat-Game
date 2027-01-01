import * as T from 'three'
import {winnow} from './winnow.mjs'
import {FROXEL_SAMPLING_GLSL} from './air.mjs'
import {cloudLight} from './shelf.mjs'

const vertex=/* glsl */`
 uniform mat4 uLens;
 out vec3 world;
 void main(){
   world=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=uLens*viewMatrix*vec4(world,1.);
 }`
const fragment=/* glsl */`
 ${FROXEL_SAMPLING_GLSL}
 uniform highp sampler3D uProbeVolume,tPlume,tDust;
 uniform sampler2D tDepth,tSunDepth;
 uniform highp sampler2DShadow hostDepth;
 uniform vec3 uSunDir,uSunRadiance;
 uniform mat4 uSunMatrix,hostProjection,uLocal;
 uniform float uTime,uShadowStrength,uHostShadow,sequence,clock;
 uniform vec4 response;
 ${cloudLight}
 in vec3 world;
 out vec4 color;
 float sunlit(vec3 p){
   vec3 uv=(uSunMatrix*vec4(p,1.)).xyz;
   vec3 farQ=(hostProjection*vec4(p,1.)).xyz*.5+.5;
   float lit=1.;
   if(uHostShadow>.5&&all(greaterThan(farQ,vec3(.002)))&&all(lessThan(farQ,vec3(.998)))){
     lit=mix(.081,1.,texture(hostDepth,farQ-vec3(0.,0.,.00011)));
   }
   if(uShadowStrength<=0.||any(lessThan(uv,vec3(.002)))||any(greaterThan(uv,vec3(.998))))return lit;
   float d=textureLod(tSunDepth,uv.xy,.0).r-uv.z;
   #ifdef USE_REVERSED_DEPTH_BUFFER
    d=-d;
   #endif
   return min(lit,mix(1.,smoothstep(-.00064,.00017,d),uShadowStrength));
 }
 float extinction(vec3 uv){
    float root=textureLod(tPlume,uv,.0).r;
    return root*root*10.;
 }
 void main(){
  vec3 dir=normalize(world-cameraPosition);
  vec3 o=(uLocal*vec4(cameraPosition,1.)).xyz+.5,ray=mat3(uLocal)*dir;
  float forward=max(.0001,-(mat3(viewMatrix)*dir).z);
  vec2 screen=gl_FragCoord.xy/vec2(textureSize(tDepth,0));
  float stop=linearDepth(textureLod(tDepth,screen,0.).r)/forward;
  vec3 low=-o/ray,high=(1.-o)/ray;
  vec3 mn=min(low,high),mx=max(low,high);
  float a=max(.0,max(mn.x,max(mn.y,mn.z)));
  float b=min(stop,min(mx.x,min(mx.y,mx.z)));
  if(a>=b)discard;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+sequence);
  float width=max(.042,(b-a)/62.);
  // Two scattering lobes. The forward peak picks out the distant
  // filaments against the orange sky without a screen-space glow.
  float mu=dot(dir,uSunDir);
  float fwd=max(.0,mu);
  float lobe=.076+.349*pow(fwd,5.)+.462*pow(fwd,32.);
  vec3 clear=response.z*uSunRadiance*fieldLight(cameraPosition+.5*(a+b)*dir)*lobe*vec3(1.,.734,.472);
  vec3 sun=mat3(uLocal)*uSunDir;
  float trans=1.,mean=0.;
  float distance=a+j*width;
  vec3 radiance=vec3(0.);
  for(int i=0;i<62;i++,distance+=width){
    if(distance>=b||trans<.026)break;
    vec3 q=o+ray*distance;
    float d=extinction(q);
    if(d<.002)continue;
    vec3 p=cameraPosition+dir*distance;
    // World-space eddies drift with the wind. They do not revolve around
    // the axle when it takes a corner. The smaller curls lift off the road.
    vec3 wind=vec3(-1.58,.286,.236);
    vec3 st=(p-wind*clock);
    float swirl=textureLod(tDust,st*.417,0.).r;
    float puff=textureLod(tDust,st*1.22+.174*swirl,0.).r;
    float grain=textureLod(tDust,st*3.853+.113*puff,0.).r;
    float structure=clamp(1.+response.y*(1.477*swirl+1.792*puff+.879*grain-2.03),.036,2.57);
    float local=d*structure*response.x;
    float scatter=extinction(q+.108*sun)+extinction(q+.386*sun);
    float shade=exp(-.136*(response.x*scatter+.57*local));
    float absorb=trans*(1.-exp(-width*local));
    vec3 source=vec3(.103,.079,.06)*(.42+.59*shade+.16*fwd);
    radiance+=absorb*(source+shade*sunlit(p)*clear);
    trans-=absorb;
    mean+=absorb*distance;
  }
  float alpha=1.-trans;
  if(alpha<.0006)discard;
  float z=froxelDepthToW(mean*forward/alpha,uFroxelNear,uFroxelFar,uFroxelDims.z);
  vec4 fog=froxelRead(screen,z);
  color=vec4(fog.a*radiance*response.w+fog.rgb*alpha,alpha);
 }`
export function cartPlume(wake,bindings,air,depth){
 if(!wake||!air)return
 const scene=new T.Scene(),geometry=new T.BoxGeometry()
 const live=new Map()
 const order=[],clip=new T.Frustum(),vp=new T.Matrix4()
 const dynamic={uLens:{value:null},sequence:{value:0},clock:{value:0}}
 const response=new T.Vector4()
 function add(h){
    // Reuse the warmed volume for the first actual team. Teams aren't
    // registered until the chariots start moving.
    if(h&&live.has(null)){
      const item=live.get(null)
      live.delete(null)
      live.set(h,item)
      return item
    }
    const cache=winnow()
    const uniforms={...air,...bindings,...dynamic,tDepth:{value:depth},
      tPlume:{value:cache.density},uLocal:{value:cache.inverse},response:{value:response}}
    const mat=new T.ShaderMaterial({name:'Carriage • wake',glslVersion:T.GLSL3,
       vertexShader:vertex,fragmentShader:fragment,premultipliedAlpha:true,transparent:true,side:T.BackSide,
       uniforms,depthTest:false,depthWrite:false})
    const box=new T.Mesh(geometry,mat)
    box.matrixAutoUpdate=false
    scene.add(box)
    const item={cache,box}
    live.set(h,item)
    return item
 }
 return {
    prewarm(renderer,camera){
      if(live.size)return
      const {box,cache}=add(null)
      cache.density.needsUpdate=true
      dynamic.uLens.value=camera.projectionMatrix
      box.frustumCulled=false
      try{renderer.render(scene,camera)}
      finally{box.visible=false;box.frustumCulled=true}
    },
    draw(renderer,camera,lens,index,opts={}){
      const strength=opts.wake??1.53
      if(!strength||!wake.teams.length)return
      order.length=0
      for(const {box} of live.values())box.visible=false
      clip.setFromProjectionMatrix(vp.multiplyMatrices(lens,camera.matrixWorldInverse))
      for(const h of wake.teams){
        if(!h.pulses.length||h.location.distanceToSquared(camera.position)>77*77)continue
        const item=live.get(h)??add(h)
        const {box,cache}=item
        cache.draw(h,wake)
        if(!cache.count)continue
        box.matrix.copy(cache.matrix);box.matrixWorldNeedsUpdate=true
        box.updateMatrixWorld(true)
        if(!clip.intersectsObject(box))continue
        box.visible=true
        box.renderOrder=-cache.origin.distanceToSquared(camera.position)
        order.push(item)
      }
      if(!order.length)return
      response.set(strength,opts.wakeShape??2.013,opts.wakeSun??1.243,opts.wakeLight??1.065)
      dynamic.uLens.value=lens
      dynamic.clock.value=wake.time
      dynamic.sequence.value=(index%16)*.618034
      renderer.render(scene,camera)
    },
    dispose(){
      for(const {box,cache} of live.values()){box.material.dispose();cache.density.dispose()}
      geometry.dispose()
    }
 }
}
