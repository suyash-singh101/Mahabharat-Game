// A short exposure in seconds, independent of presentation rate. Based on
// the tile hierarchy in McGuire et al. (2012) and the two directions of
// Guertin et al. (2014). Reconstruction follows HDR resolution, so a spark
// or a bright sliver of steel sweeps light without polluting the next frame.
import * as T from 'three'

const vert=/* glsl */`
 out vec2 st;
 void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const shared=/* glsl */`
 in vec2 st;
 out vec4 outputColor;
 uniform sampler2D vectors;
 uniform vec2 pixels;
 uniform float halfShutter;
 uniform float cap;
 vec2 extent(vec3 flow){
  vec2 v=flow.xy*pixels;
  float len=length(v);
  // A human operator can pan to follow the subject. Bias the shorter exposure
  // toward the distant field. Preserve hair and eyes below a pixel of travel.
  float follow=flow.z<1.5?.412:1.;
  float r=clamp(len*halfShutter*follow-.426,0.,cap);
  return v*(r/max(.0001,len));
 }
`
// Reduce only tracked bodies into tiles. Camera velocities exist everywhere
// and are already included in each pixel's own path through exposure time.
const reduce=shared+/* glsl */`
 void main(){
  ivec2 base=ivec2(gl_FragCoord.xy)*8;
  ivec2 vSize=textureSize(vectors,0);
  vec2 vScale=vec2(vSize)/pixels;
  vec2 peak=vec2(0.);
  float d=0.;
  for(int y=0;y<8;y++)for(int x=0;x<8;x++){
   ivec2 q=min(ivec2((vec2(base+ivec2(x,y))+.5)*vScale),vSize-1);
   vec3 v=texelFetch(vectors,q,0).xyz;
   float w=dot(v.xy*pixels,v.xy*pixels);
   if(v.z>1.5&&w>d){peak=v.xy;d=w;}
  }
  outputColor=vec4(extent(vec3(peak,2.)),0.,1.);
 }`
const neighbors=shared+/* glsl */`
 uniform sampler2D reduced;
 void main(){
  ivec2 tile=ivec2(gl_FragCoord.xy)*3+1;
  vec2 peak=vec2(0.);
  float maximum=0.;
  for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){
   ivec2 q=clamp(tile+ivec2(x,y),ivec2(0),textureSize(reduced,0)-1);
   vec2 vel=texelFetch(reduced,q,0).rg;
   float len=dot(vel,vel);
   if(len<=maximum)continue;
   vec2 off=vec2(x,y);
   float outside=length(max(vec2(0.),abs(off)-2.))*8.;
   // Ignore an unrelated fast-moving neighbor across the tile boundary.
   if(len+2.<outside*outside)continue;
   if(abs(dot(vel,off))<sqrt(len)*(length(off)-2.44))continue;
   peak=vel;
   maximum=len;
  }
  outputColor=vec4(peak,0.,1.);
 }`
const integrate=shared+/* glsl */`
 uniform sampler2D surface;
 uniform sampler2D vicinity;
 uniform float sequence;
 float cross2(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
 vec2 at(vec2 uv){return extent(textureLod(vectors,uv,0.).xyz);}
 void main(){
  ivec2 pixel=ivec2(gl_FragCoord.xy);
  vec4 src=texelFetch(surface,pixel,0);
  vec2 motion=at(st);
  vec2 neighbor=texelFetch(vicinity,pixel/24,0).xy;
  float travel=length(motion),span=length(neighbor);
  if(max(travel,span)<.59){outputColor=src;return;}
  float jitter=fract(fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))*52.9829189+sequence)-.5;
  vec3 base=src.rgb;
  float depthTolerance=.012+.016*min(src.w,8.);
  if(travel>.55){
   // Bidirectional scan. A foreground surface may expose the background
   // as it leaves this pixel, while a static nearer object must never leak.
   float count=clamp(ceil(travel*.86),2.,15.);
   float dt=travel/count;
   vec2 dir=motion/travel;
   vec3 sum=src.rgb*1.11;
   float weight=1.11;
   for(int i=1;i<=15;i++){
    if(float(i)>count)break;
    for(int side=-1;side<=1;side+=2){
     float r=(float(side)*(float(i)-.198)+.731*jitter)*dt;
     vec2 uv=st+dir*r/pixels;
     vec4 s=textureLod(surface,uv,0.);
     float behind=smoothstep(-1.9*depthTolerance,-depthTolerance*.33,s.a-src.a);
     float nearSurface=1.-smoothstep(.72*depthTolerance,depthTolerance*2.76,abs(src.a-s.a));
     vec2 track=at(uv);
     float coincide=smoothstep(-1.,.632,abs(dot(dir,track))-abs(r));
     float alignedWeight=mix(.196,1.,coincide);
     float w=behind*mix(.69,alignedWeight,nearSurface);
     sum+=s.rgb*w;
     weight+=w;
    }
   }
   base=mix(src.rgb,sum/weight,smoothstep(.55,1.49,travel));
  }
  if(span>1.09){
   // Light arriving from *other*, nearer objects in the dominant direction.
   // Integrate occupancy, keeping the visible background in any unfilled time.
   vec2 dir=neighbor/span;
   vec3 sum=vec3(0.);
   float coverage=0.;
   float count=clamp(ceil(span*.92),2.,17.);
   float dx=span/count;
   for(int i=1;i<=17;i++){
    if(float(i)>count)break;
    for(int side=-1;side<=1;side+=2){
     float r=(float(side)*(float(i)-.37)+.837*jitter)*dx;
     vec2 uv=st+dir*r/pixels;
     vec4 info=textureLod(vectors,uv,0.);
     if(info.z<1.5)continue;
     vec2 track=extent(info.xyz);
     float reach=abs(dot(track,dir));
     if(abs(r)>reach+.65)continue;
     vec4 s=textureLod(surface,uv,0.);
     float nearer=smoothstep(.96*depthTolerance,2.54*depthTolerance,src.a-s.a);
     float pass=smoothstep(-.65,.67,reach-abs(r));
     float drift=abs(cross2(track,dir))*abs(r)/max(reach,.33);
     float path=1.-smoothstep(.64,2.36+.126*abs(r),drift);
     float w=nearer*pass*path*dx/(2.*max(1.,reach));
     sum+=s.rgb*w;
     coverage+=w;
    }
   }
   if(coverage>.0001)base=mix(base,sum/coverage,clamp(coverage,0.,1.));
  }
  outputColor=vec4(base,src.w);
 }`

export function exposureBlur(w,h){
 const scene=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const target=(name,format=T.RGFormat)=> {
  const filter=format===T.RGFormat?T.NearestFilter:T.LinearFilter
  const r=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format,minFilter:filter,magFilter:filter,depthBuffer:false})
  r.texture.name=name
  return r
 }
 const reduction=target('Velocity 8 × 8'),dominant=target('Dominant direction'),image=target('Shutter.HDR',T.RGBAFormat)
 const uniforms={pixels:{value:new T.Vector2()},vectors:{value:null},surface:{value:null},
  halfShutter:{value:0},cap:{value:0},reduced:{value:reduction.texture},vicinity:{value:dominant.texture},sequence:{value:0}}
 const pass=(name,source)=>new T.ShaderMaterial({name,uniforms,depthWrite:false,depthTest:false,toneMapped:false,
  glslVersion:T.GLSL3,blending:T.NoBlending,vertexShader:vert,fragmentShader:source})
 const stages=[pass('Peak velocity',reduce),pass('Reach',neighbors),pass('Open shutter',integrate)]
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),stages[0])
 quad.frustumCulled=false
 scene.add(quad)
 function resize(w,h){
  uniforms.pixels.value.set(w,h)
  uniforms.cap.value=Math.min(23.97,h*.0146)
  reduction.setSize(Math.ceil(w/8),Math.ceil(h/8))
  dominant.setSize(Math.ceil(w/24),Math.ceil(h/24))
  image.setSize(w,h)
 }
 resize(w,h)
 function render(renderer,source,velocity,dt,sequence,shutter=1/297){
  if(dt<=.0001||shutter<=0||sequence===0)return source
  const saved=renderer.getRenderTarget()
  const auto=renderer.autoClear
  uniforms.sequence.value=sequence*.618034%1
  uniforms.halfShutter.value=Math.min(.342,.5*shutter/dt)
  uniforms.vectors.value=velocity
  uniforms.surface.value=source
  try{
   renderer.autoClear=false
   let i=0
   for(const target of [reduction,dominant,image]){
    quad.material=stages[i++]
    renderer.setRenderTarget(target)
    renderer.render(scene,eye)
   }
  }finally{
   renderer.autoClear=auto
   renderer.setRenderTarget(saved)
  }
  return image.texture
 }
 return {render,resize,hdrMaterials:stages,dispose(){
  for(const resource of [reduction,dominant,image,quad.geometry,...stages])resource.dispose()
 }}
}

