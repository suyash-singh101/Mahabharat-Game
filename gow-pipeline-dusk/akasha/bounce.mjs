import * as T from 'three'

// Screen-space indirect illumination on finite shells. A section through
// the eye and surface normal is split into 32 equal *irradiance* bins on
// each side. A thin occluder covers only the bins it actually subtends.
// Background visible through a gap can still illuminate the receiver.
const trace=/* glsl */`
 precision highp float;
 precision highp int;
 uniform highp sampler2D tDepth;
 uniform sampler2D tScene;
 uniform vec2 projection,range;
 uniform float sequence;
 out vec4 indirect;
 const float halfPi=1.570796327;
 float depth(ivec2 q){
  float z=texelFetch(tDepth,q,0).r;
  return range.x*range.y/mix(range.y,range.x,z);
 }
 float occupied(uint x){
  // GLSL ES 3.00 has bitwise operators but no bitCount.
  x-=((x>>1u)&0x55555555u);
  x=(x&0x33333333u)+((x>>2u)&0x33333333u);
  x=(x+(x>>4u))&0x0f0f0f0fu;
  return float((x*0x01010101u)>>24u);
 }
 uint prefix(float f){
  uint k=uint(clamp(f+.5,0.,32.));
  return k==32u?0xffffffffu:(1u<<k)-1u;
 }
 // Analytic integral of sin(theta)*cos(theta-tilt) from 0 to theta.
 // Evaluate two endpoints together. sin/cos of the ray are already known.
 vec2 mass(vec2 lateral,vec2 toward,float horizon,vec2 tilt){
  vec2 inv=inversesqrt(lateral*lateral+toward*toward+1.e-15);
  vec2 s=lateral*inv,c=toward*inv;
  vec2 a=atan(lateral,toward);
  vec2 local=tilt.x*s*s+tilt.y*(a-s*c);
  float total=tilt.x+tilt.y*horizon;
  return mix(local,vec2(total),step(vec2(horizon),a));
 }
 float noise(vec2 pixel){
  return fract(52.9829189*fract(dot(pixel,vec2(.06711056,.00583715))));
 }
 void main(){
  ivec2 size=textureSize(tDepth,0);
  ivec2 origin=ivec2(gl_FragCoord.xy)*2+ivec2(int(sequence)&1,(int(sequence)>>1)&1);
  origin=clamp(origin,ivec2(1),size-2);
  float z=depth(origin);
  indirect=vec4(0.);
  if(z>35.)return;
  vec2 pixel=1./vec2(size),uv=(vec2(origin)+.5)*pixel;
  vec3 ray=vec3((uv*2.-1.)/projection,-1.);
  vec3 V=-normalize(ray);
  float pitch=2.*z*pixel.y/projection.y;
  vec2 mx=vec2(z-depth(origin-ivec2(1,0)),depth(origin+ivec2(1,0))-z);
  vec2 my=vec2(z-depth(origin-ivec2(0,1)),depth(origin+ivec2(0,1))-z);
  vec2 grad=vec2(abs(mx.x)<abs(mx.y)?mx.x:mx.y,abs(my.x)<abs(my.y)?my.x:my.y);
  vec3 dx=vec3(pitch,0.,0.)+grad.x*ray;
  vec3 dy=vec3(0.,pitch,0.)+grad.y*ray;
  vec3 N=normalize(cross(dx,dy));
  float nv=clamp(dot(N,V),.0001,1.);
  float extent=mix(.266,.786,smoothstep(.85,9.2,z));
  float radius=min(132.,extent/pitch);
  float thick=.042+.109*smoothstep(.9,6.8,z);
  float jitter=noise(vec2(origin));
  float phase=halfPi*fract(jitter+sequence*.381966);
  vec2 D=vec2(cos(phase),sin(phase));
  vec4 light=vec4(0.);
  float normalization=.00001;
  for(int axis=0;axis<2;axis++){
   vec3 tangent=normalize(vec3(D,0.)-V*dot(V.xy,D));
   float nt=dot(N,tangent);
   float projected=length(vec2(nv,nt));
   vec2 tilt=vec2(nv,nt)/projected;
   float delta=atan(nt,nv);
   for(int side=0;side<2;side++){
    float s=side==0?-1.:1.;
    float horizon=halfPi+s*delta;
    float total=max(0.,tilt.x+s*tilt.y*horizon);
    float weight=total*projected;
    if(weight<.014)continue;
    normalization+=weight;
    uint covered=0u;
    float randomStep=fract(jitter*9.73+float(axis*2+side)*.37+sequence*.75488);
    for(int i=0;i<9;i++){
     float u=(float(i)+randomStep)/9.;
     float stepPx=1.7+(radius-1.7)*u*u;
     ivec2 offset=ivec2(round(D*(s*stepPx)));
     ivec2 q=origin+offset;
     if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,size)))break;
     float d=depth(q);
     vec3 gap=vec3(2.*vec2(offset)*pixel/projection*d,0.)+(d-z)*ray;
     float d2=dot(gap,gap);
     if(d2>extent*extent||dot(N,gap)<pitch*.275)continue;
     vec3 r=gap-N*(pitch*.325);
     float facing=dot(r,V),lateral=max(.00001,dot(r,tangent)*s);
     vec2 span=mass(vec2(lateral),vec2(facing,facing-thick),horizon,tilt*vec2(1.,s));
     span*=32./total;
     uint sheet=prefix(span.y)&(~prefix(span.x));
     uint fresh=sheet&(~covered);
     if(fresh==0u)continue;
     covered|=sheet;
     float view=occupied(fresh)*weight*(1./32.)*(1.-smoothstep(.11,1.,d2/(extent*extent)));
     vec3 flux=texelFetch(tScene,q,0).rgb;
     // Do not reflect the reflected sun back into a diffuse surface.
     flux*=1./(1.+.68*dot(flux,vec3(.28,.62,.10)));
     light+=vec4(flux,1.)*view;
     if(covered==0xffffffffu)break;
    }
   }
   D=vec2(-D.y,D.x);
  }
  indirect=light*((1.-smoothstep(21.,35.,z))/normalization);
 }
`
export const indirectResolve=/* glsl */`
 uniform sampler2D tReturn;
 uniform float uTransfer,uOcclusion,uCheck;
 vec4 screenLight(ivec2 p,float z){
  ivec2 dims=textureSize(tDepth,0);
  ivec2 stride=ivec2(int(uSequence)&1,(int(uSequence)>>1)&1);
  ivec2 center=(p-stride+1)/2;
  vec4 sum=vec4(0.);
  float mass=.0001;
  float pitch=max(1.e-5,z*2./(float(dims.y)*uProjection.y));
  float limit=1./(3.8*pitch+.0017);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   ivec2 c=clamp(center+ivec2(i,j),ivec2(0),textureSize(tReturn,0)-1);
   ivec2 q=clamp(c*2+stride,ivec2(1),dims-2);
   float d=linearDepth(texelFetch(tDepth,q,0).r)-z;
   vec2 shift=vec2(p-q);
   float delta=d*limit;
   float w=1./(1.+delta*delta+.36*dot(shift,shift));
   sum+=texelFetch(tReturn,c,0)*w;
   mass+=w;
  }
  return sum/max(mass,.37);
 }
 vec3 transport(vec3 rgb,vec4 base,float z){
  if(z>35.||uContact<.001)return rgb;
  vec4 field=screenLight(ivec2(gl_FragCoord.xy),z);
  if(uCheck>.5)return uCheck>1.5?field.rgb*3.:vec3(1.-field.a);
  float tissue=step(1.98,base.a);
  float fraction=base.a>1.003&&base.a<1.98?clamp((base.a-1.01)*1.054,0.,1.):.63;
  float diffuse=1.-tissue*clamp((base.a-2.)*(base.a-2.),0.,1.);
  float weight=uContact*mix(.64,1.,diffuse);
  // Ambient shadows affect the energy arriving from the environment.
  // The direct sun and glints have their own geometric shadow tests.
  float occluded=clamp(field.a*uOcclusion*weight,0.,.89)*(.16+.84*fraction);
  vec3 reflectance=clamp(sqrt(max(base.rgb,vec3(0.)))*.83,vec3(.029),vec3(.66));
  vec3 bounce=reflectance*field.rgb*(uTransfer*diffuse*weight);
  return max(vec3(0.),rgb*(1.-occluded)+bounce);
 }
`
export function transfer(screen){
 const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 rt.texture.name='Angular visibility + bounce'
 const u={tScene:{value:screen.texture},tDepth:{value:screen.depthTexture},
  projection:{value:new T.Vector2()},range:{value:new T.Vector2()},sequence:{value:0}}
 const material=new T.ShaderMaterial({
   name:'Irradiance bins',uniforms:u,glslVersion:T.GLSL3,depthTest:false,depthWrite:false,blending:T.NoBlending,
   vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:trace
 })
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
 mesh.frustumCulled=false;scene.add(mesh)
 function draw(renderer,cam,seq,projection){
  rt.setSize(Math.ceil(screen.width*.5),Math.ceil(screen.height*.5))
  u.sequence.value=seq
  u.projection.value.copy(projection)
  u.range.value.set(cam.near,cam.far)
  renderer.setRenderTarget(rt)
  renderer.render(scene,camera)
 }
 function dispose(){rt.dispose();mesh.geometry.dispose();material.dispose()}
 return {draw,texture:rt.texture,dispose}
}
