// Screen-space surface of the APIC spray. A splat carries the measured
// depth of its front cap, and a second additive draw integrates the optical
// path length. Rebuild normals only across a continuous patch of water.
import * as T from 'three'
import {capacity} from './runoff.mjs'
import {waitForGPU} from './warmup.mjs'
// The ground under a moving sheet has almost zero motion. Write its
// uncovered fraction into the fog buffer so temporal reconstruction
// can respond to a short splash without losing still detail elsewhere.
export const sprayBlend={
 blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
 blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor
}
const head=/* glsl */`
 uniform mat4 uLens;
 uniform vec2 uSize;
 uniform vec2 uWaterSize;
 uniform float uFastWater;
 uniform float uRadius;
 uniform sampler2D tDepth;
 float distanceToEye(vec2 st){
   return uLens[3][2]/(textureLod(tDepth,st,0.).x*2.-1.+uLens[2][2]);
 }
 vec3 eyeRay(vec2 st){
   return vec3((st*2.-1.+uLens[2].xy)/vec2(uLens[0][0],uLens[1][1]),-1.);
 }
`
const particles=/* glsl */`
 attribute vec3 delta;
 attribute float tag;
 uniform vec4 uTransform;
 uniform vec4 uStrike;
 uniform vec4 uRoll;
 uniform float uSupply[64];
 flat out vec3 bead;
 flat out float visible;
 void main(){
   vec3 q=(position+delta*(12.*uStrike.x))*(1./32768.);
   float a=fract(.5+atan(q.y,sign(uRoll.x)*q.x*1.8)*.15915494309)*64.;
   int i=int(a)&63;
   float wet=mix(uSupply[i],uSupply[(i+1)&63],fract(a));
   // Tracking the same markers lets fine spray outrun the broad sheet
   // without temporal dithering. Small-scale turbulence follows its flow.
   vec2 r=q.xy;
   vec2 f=vec2(sin(dot(r,vec2(52.,69.))+1.74*sin(62.*r.x)),
               sin(dot(r,vec2(-64.,115.))+.72*sin(137.*r.y)));
   float high=smoothstep(.0,.019,q.z);
   float isolated=smoothstep(.953,1.,tag);
   float turbulence=(.31*f.x+.217*f.y+.071*cos(148.*r.x+101.*r.y));
   float ratio=1.+uRoll.w*high*(turbulence+.69*isolated);
   q.xy=q.xy*uRoll.xy+uRoll.w*high*(.008*f+r*isolated*.309);
   q.z*=uStrike.z*ratio*wet;
   vec2 xz=mat2(uTransform.zw,uTransform.w,-uTransform.z)*q.xy+uTransform.xy;
   vec3 world=vec3(xz.x,uStrike.y+q.z,xz.y);
   vec3 eye=(viewMatrix*vec4(world,1.)).xyz;
   visible=smoothstep(.0001,.004,q.z)*smoothstep(.12,.49,wet)*uStrike.w;
   float radius=uRadius*(.79+.21*wet)*(.51+.49*visible)*uRoll.z*mix(1.,.43,isolated)*(.917+.15*tag);
   float z=max(.031,-eye.z);
   float footprint=radius*uLens[1][1]*uWaterSize.y/z;
   bead=vec3(z,radius,min(1.,footprint*.756));
   gl_Position=visible>.003?uLens*vec4(eye,1.):vec4(2.,2.,2.,1.);
   gl_PointSize=max(1.3,footprint);
 }`
const sphere=/* glsl */`
 flat in vec3 bead;
 flat in float visible;
 out vec4 record;
 void main(){
   vec2 d=gl_PointCoord*2.-1.;
   float l=dot(d,d);
   if(l>=1.)discard;
   float h=sqrt(1.-l)*bead.y;
   float z=bead.x-h;
   float room=distanceToEye(gl_FragCoord.xy/uWaterSize)-z;
   if(room<0.)discard;
   #ifdef THICKNESS
     float path=min(2.*h,room);
     // A .003 m marker spreads across a larger reconstruction kernel.
     // Preserve its optical volume independently of the filter diameter.
     float density=min(1.,6.446e-9/(bead.y*bead.y*bead.y));
     record=vec4(path*visible*bead.z*density,0.,0.,1.);
   #else
     gl_FragDepth=.5*(-uLens[2][2]+uLens[3][2]/z)+.5;
     record=vec4(z,0.,0.,1.);
   #endif
 }`
const plane=/* glsl */`
 out vec2 st;
 void main(){
  gl_Position=vec4(position.xy,0.,1.);
  st=uv;
 }`
// A pair of range-limited filters in the spirit of Truong and Yuksel.
// Keep the central depth when the next sample is hidden by a foreground
// layer, so the bank of a splash stays crisp in front of a second sheet.
const smooth=/* glsl */`
 in vec2 st;
 out vec4 color;
 uniform sampler2D tFront;
 uniform vec2 uAxis;
 uniform float uSpan;
 void main(){
   float z=textureLod(tFront,st,0.).x;
   if(z<=.001){color=vec4(0.);return;}
   float radius=clamp(uSpan*uRadius*uLens[1][1]*uWaterSize.y/z,1.,uFastWater>.5?11.:19.);
   float threshold=.004+3.14*uRadius;
   float sum=z,w=1.;
   int maxSteps=uFastWater>.5?6:10;
   float stepMul=uFastWater>.5?.175:.107;
   for(int i=1;i<=10;i++){
     if(i>maxSteps)break;
     float t=min(radius*stepMul,1.81)*float(i);
     if(t>radius+.1)break;
     vec2 d=uAxis*ceil(t)/uWaterSize;
     float x=textureLod(tFront,st+d,0.).r;
     float y=textureLod(tFront,st-d,0.).r;
     vec2 delta=abs(vec2(x,y)-z);
     vec2 weight=(1.-smoothstep(threshold*.48,threshold*1.37,delta))*exp(-2.7*t*t/(radius*radius));
     sum+=dot(vec2(x,y),weight);
     w+=weight.x+weight.y;
   }
   color=vec4(sum/w,0.,0.,1.);
 }`
const liquid=/* glsl */`
 uniform sampler2D tFront;
 uniform sampler2D tPath;
 uniform sampler2D tRaw;
 uniform sampler2D tDay;
 uniform samplerCube tField;
 uniform mat4 uLight;
 uniform mat4 uWorld;
 uniform vec3 uSunDir;
 uniform vec3 uSunColor;
 uniform float uGain;
 uniform vec4 uMaterial;
 in vec2 st;
 out vec4 color;
 vec3 tangent(vec2 d,float z,vec3 p){
   float a=textureLod(tFront,st+d,0.).x,b=textureLod(tFront,st-d,0.).x;
   if(min(abs(a-z),abs(b-z))>.017)return eyeRay(st+d)*z-p;
   return abs(a-z)<abs(b-z)?eyeRay(st+d)*a-p:p-eyeRay(st-d)*b;
 }
 vec3 field(vec3 d,float lod){
   return min(textureLod(tField,d,lod).rgb,vec3(12.));
 }
 void main(){
   float z=textureLod(tFront,st,0.).x;
   if(z<=.001)discard;
   float room=distanceToEye(st)-z;
   if(room<-.001)discard;
   vec3 p=eyeRay(st)*z;
   vec3 dx=tangent(vec2(1./uWaterSize.x,0.),z,p);
   vec3 dy=tangent(vec2(0.,1./uWaterSize.y),z,p);
   vec3 normal=normalize(cross(dx,dy));
   vec3 P=(uWorld*vec4(p,1.)).xyz;
   vec3 V=normalize(cameraPosition-P);
   vec3 N=mat3(uWorld)*normal;
   if(dot(V,N)<0.)N=-N;
   float path=textureLod(tPath,st,0.).x;
   float bead=1.-smoothstep(.0017,.014,path);
   float alpha=(1.-exp(-path*974.))*smoothstep(-.001,.0026,room);
   vec3 curl=sin(657.*P.yzx+1.5*sin(213.*P)+sin(591.*P.zxy));
   N=normalize(N+.109*curl+.058*sin(1554.*P.zxy+curl));
   if(dot(N,V)<0.)N=-N;
   float sun=dot(uSunDir,V);
   vec3 q=(uLight*vec4(P,1.)).xyz;
   float direct=0.;
   int taps=uFastWater>.5?5:17;
   float invTaps=1./float(taps);
   for(int i=0;i<17;i++){
     if(i>=taps)break;
     float a=float(i)*2.399963;
     vec2 o=vec2(sin(a),cos(a))*(.000354*sqrt(float(i)));
     direct+=step(q.z-.00022,textureLod(tDay,q.xy+o,0.).x)*invTaps;
   }
   vec3 R=reflect(-V,N);
   vec3 ray=refract(-V,N,.75019);
   vec3 n2=normalize(N-2.*dot(N,ray)*ray);
   ray=mix(ray,refract(ray,-n2,1.333),bead);
   float f=.02036+.97964*pow(1.-clamp(dot(N,V),0.,1.),5.);
   vec3 A=(viewMatrix*vec4(ray,0.)).xyz;
   float lengthThrough=min(.023,path*.6)+.0013;
   vec3 bent=p+(lengthThrough+.079*bead)*A;
   vec4 project=uLens*vec4(bent,1.);
   vec2 screen=project.xy/project.w*.5+.5;
   float trust=smoothstep(-.001,.019,distanceToEye(screen)-z);
   trust*=1.-smoothstep(.411,.5,max(abs(screen.x-.5),abs(screen.y-.5)));
   vec3 refracted=textureLod(tRaw,mix(st,screen,trust),0.).rgb;
   vec3 env=field(ray,1.32);
   vec3 sky=field(vec3(0.,1.,0.),6.);
   vec3 bounce=field(R,1.27);
   vec3 through=mix(refracted,env,.106+.497*bead);
   vec3 absorb=exp(-vec3(32.,47.,66.)*uMaterial.x*lengthThrough);
   vec3 sediment=vec3(.079,.047,.028)*(.51+1.31*direct);
   through=mix(sediment,through,absorb);
   float edge=1.-abs(dot(V,N));
   float back=pow(max(0.,-sun),7.);
   float peak=max(0.,dot(R,uSunDir));
   float sunDisk=9.*pow(peak,331.)+.42*pow(peak,44.);
   vec3 radiance=mix(through,bounce,f);
   float scatter=.24+.76*direct;
   float glint=direct*sunDisk+scatter*.91*pow(max(0.,dot(ray,uSunDir)),39.);
   // Entrained air catches the sky along thin, breaking crests.
   // Keep the body of the sheet transparent, even against dark soil.
   float froth=smoothstep(.001,.014,path)*(1.-smoothstep(.015,.062,path));
   float crest=(.14+.66*edge+.19*bead)*(.45+.55*froth);
   vec3 foam=(max(vec3(.113,.133,.16),sky*.86)+uSunColor*scatter*(.38+back*.83))*crest;
   radiance+=uSunColor*glint*uMaterial.w;
   radiance+=(foam+sky*(.084+.19*f))*uMaterial.y;
   color=vec4(radiance*uGain,clamp(alpha*uMaterial.z,0.,1.));
 }`

// Stream the visible interval of a marker cache via drawRange. Each burst
// can have a different age and water supply even when it uses the same
// simulation and shares both static GPU buffers with all the other steps.
const {floor,min,max,sin,cos,sqrt}=Math
export function waterline(stream,clips,materials){
 const rt=(type=T.FloatType,depthBuffer=false)=>new T.WebGLRenderTarget(2,2,{
   depthBuffer,type,format:T.RedFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 const depth=rt(T.FloatType,true),intermediate=rt(),thickness=rt(T.HalfFloatType)
 depth.texture.name='Water • surface';thickness.texture.name='Water • path'
 const renders=[depth,intermediate,thickness]
 const surface=new T.Scene(),mass=new T.Scene()
 const {uLens,tDepth}=materials
 const uniforms={uLens,tDepth,uSize:{value:new T.Vector2()},uWaterSize:{value:new T.Vector2()},uFastWater:{value:0},uRadius:{value:.0047}}
 function impact(){
   const u={...uniforms,uSupply:{value:new Float32Array(64)},uTransform:{value:new T.Vector4()},
     uStrike:{value:new T.Vector4()},uRoll:{value:new T.Vector4()}}
   const g=new T.BufferGeometry()
   // Even with frustum culling off, Three sorts by the bounding centre.
   // Scanning a whole packed clip per emitter costs a frame and measures
   // the encoded coordinates, not the splash placed by the vertex shader.
   g.boundingSphere=new T.Sphere(new T.Vector3(),2)
   const shader={uniforms:u,glslVersion:T.GLSL3,vertexShader:head+particles,fragmentShader:head+sphere}
   const a=new T.Points(g,new T.ShaderMaterial({...shader,blending:T.NoBlending}))
   const b=new T.Points(g,new T.ShaderMaterial({...shader,defines:{THICKNESS:1},transparent:true,
     blending:T.AdditiveBlending,depthWrite:false,depthTest:false}))
   a.frustumCulled=b.frustumCulled=false
   surface.add(a);mass.add(b)
   let last=null
   const arm=(impact,strength,breakup)=>{
     if(!impact)return a.visible=b.visible=false
     const {x,z,yaw,pool,power,kind,serial,rays,start}=impact
     const step=kind==='step',shield=kind==='shield'
     const age=stream.time-start+.004
     const id=step?(impact.forward?0:1):2
     const tape=clips[id],scale=T.MathUtils.clamp((shield?.81:step?.76:.84)*power*strength,.155,1.51)
     const frame=120*age/sqrt(scale),k=floor(frame)
     if(k>=tape.n||pool<.024||!tape.length[k])return a.visible=b.visible=false
     a.visible=b.visible=true
     if(impact!==last){
       g.boundingSphere.center.set(x,impact.height,z)
       g.setAttribute('position',tape.position)
       g.setAttribute('delta',tape.velocity)
       g.setAttribute('tag',tape.tag)
       const mask=u.uSupply.value
       for(let j=0;j<64;j++){
         const angle=(j/64-.5)*Math.PI*2
         const f=(angle/(Math.PI*2)+1)*rays.length
         const i=floor(f)%rays.length
         const r=rays[i]
         mask[j]=min(1,.012+r.wet)
       }
       u.uTransform.value.set(x,z,cos(yaw),sin(yaw))
       last=impact
     }
     u.uStrike.value.set(frame-k,impact.height,scale,1.-T.MathUtils.smoothstep(frame,tape.n-9,tape.n))
     const flip=(serial%3===0?-1:1)
     const s=.855+.202*sqrt(scale)
     u.uRoll.value.set(flip*s*(shield?.69:step?1:1.18),s*(shield?.55:step?1:1.05),sqrt(s),breakup)
     g.setDrawRange(tape.start[k],tape.length[k])
     return true
   }
   return {arm,a,b,g,dispose(){a.material.dispose();b.material.dispose();g.dispose()}}
 }
 const emitters=Array.from({length:capacity},impact)
 const filter={...uniforms,tFront:{value:null},uSpan:{value:1},uAxis:{value:new T.Vector2()}}
 const surfaceUniforms={...uniforms,...materials,tFront:{value:depth.texture},tPath:{value:thickness.texture},
   uWorld:{value:new T.Matrix4()},uMaterial:{value:new T.Vector4()}}
 const geometry=new T.PlaneGeometry(2,2)
 function screen(uniforms,fragmentShader,transparent){
   const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
     uniforms,glslVersion:T.GLSL3,vertexShader:plane,fragmentShader:head+fragmentShader,
     depthWrite:false,depthTest:false,transparent,
     ...(transparent?sprayBlend:{blending:T.NoBlending})
   }))
   mesh.frustumCulled=false
   return mesh
 }
 const blur=screen(filter,smooth,false),shade=screen(surfaceUniforms,liquid,true)
 const bg=new T.Color(),rect=new T.Vector4(),sRect=new T.Vector4(),project=new T.Matrix4(),point=new T.Vector3()
 function draw(renderer,camera,gain,options){
    let n=0
    const previous=renderer.getRenderTarget(),w=previous.width,h=previous.height
    const fast=Boolean(options?.fastWater)
    const sw=fast?max(2,Math.round(w*.67)):w,sh=fast?max(2,Math.round(h*.67)):h
    let x0=1,y0=1,x1=-1,y1=-1
    project.multiplyMatrices(uLens.value,camera.matrixWorldInverse)
    const source=stream.bursts
    for(let i=0;i<emitters.length;i++){
      const b=source[i]
      if(!emitters[i].arm(b,gain,options?.shear??.695))continue
      n++
      for(let k=0;k<8;k++){
        point.set(b.x+(k&1?.92:-.92),b.height+(k&2?.79:-.11),b.z+(k&4?.92:-.92))
        const m=project.elements
        if(m[3]*point.x+m[7]*point.y+m[11]*point.z+m[15]<.04){
          x0=y0=-1;x1=y1=1;break
        }
        point.applyMatrix4(project)
        x0=min(x0,point.x);x1=max(x1,point.x);y0=min(y0,point.y);y1=max(y1,point.y)
      }
    }
    if(!n||x0>=1||x1<=-1||y0>=1||y1<=-1)return
    const left=max(0,floor((x0+1)*.5*w)-3),bottom=max(0,floor((y0+1)*.5*h)-3)
    rect.set(left,bottom,min(w,Math.ceil((x1+1)*.5*w)+3)-left,min(h,Math.ceil((y1+1)*.5*h)+3)-bottom)
    const sLeft=max(0,floor((x0+1)*.5*sw)-2),sBottom=max(0,floor((y0+1)*.5*sh)-2)
    sRect.set(sLeft,sBottom,min(sw,Math.ceil((x1+1)*.5*sw)+2)-sLeft,min(sh,Math.ceil((y1+1)*.5*sh)+2)-sBottom)
    uniforms.uSize.value.set(w,h)
    uniforms.uWaterSize.value.set(sw,sh)
    uniforms.uFastWater.value=fast?1:0
    uniforms.uRadius.value=options?.dropRadius??.00358
    filter.uSpan.value=options?.waterFilter??.72
    surfaceUniforms.uMaterial.value.fromArray(options?.waterSpray??[.34,.891,.982,1.51])
    surfaceUniforms.uWorld.value.copy(camera.matrixWorld)
    for(const target of renders){
      target.setSize(sw,sh)
      target.scissorTest=true
      target.scissor.copy(sRect)
    }
    const alpha=renderer.getClearAlpha()
    renderer.getClearColor(bg)
    const prevRect=previous.scissor.clone(),prevTest=previous.scissorTest
    try{
      renderer.setClearColor(0,0)
      renderer.setRenderTarget(depth)
      renderer.clear(true,true,false)
      renderer.render(surface,camera)
      renderer.setRenderTarget(thickness)
      renderer.clear(true,false,false)
      renderer.render(mass,camera)
      filter.tFront.value=depth.texture
      filter.uAxis.value.set(1,0)
      renderer.setRenderTarget(intermediate)
      renderer.render(blur,camera)
      filter.tFront.value=intermediate.texture
      filter.uAxis.value.set(0,1)
      renderer.setRenderTarget(depth)
      renderer.render(blur,camera)
      previous.scissorTest=true
      previous.scissor.copy(rect)
      renderer.setRenderTarget(previous)
      renderer.render(shade,camera)
    }finally{
      previous.scissorTest=prevTest
      previous.scissor.copy(prevRect)
      renderer.setRenderTarget(previous)
      renderer.setClearColor(bg,alpha)
    }
 }
 return {draw,async prewarm(renderer,camera){
   // compile() only prepares shaders. A first step or strike used to
   // upload an entire 120 Hz track (up to 8.5 MB) in the combat frame.
   // Draw one invisible point per shared track on the loader's HDR target.
   // Keep emitter geometry and its last active impact untouched on rewarm.
   const saved=emitters.map(({a,b,g})=>[a.visible,b.visible,g.attributes,g.drawRange])
   try{
     uniforms.uSize.value.set(2,2)
     uniforms.uWaterSize.value.set(2,2)
     // Link before submitting any points. Keep only one upload in the
     // driver's staging area while the loading animation continues.
     await Promise.all([renderer.compileAsync(surface,camera),renderer.compileAsync(mass,camera)])
     for(const {a,b} of emitters)a.visible=b.visible=false
     for(const [i,{a,b,g}] of emitters.entries()){
       const tape=clips?.[i]
       if(!tape)continue
       a.visible=b.visible=true
       g.attributes={position:tape.position,delta:tape.velocity,tag:tape.tag}
       g.drawRange={start:0,count:1}
       renderer.render(surface,camera)
       renderer.render(mass,camera)
       a.visible=b.visible=false
       await waitForGPU(renderer)
     }
   }finally{
     for(const [i,{a,b,g}] of emitters.entries()){
       [a.visible,b.visible,g.attributes,g.drawRange]=saved[i]
     }
   }
   filter.tFront.value=depth.texture
   renderer.compile(blur,camera)
   renderer.compile(shade,camera)
 },dispose(){
   for(const e of emitters)e.dispose()
   for(const t of renders)t.dispose()
   geometry.dispose();blur.material.dispose();shade.material.dispose()
 }}
}
