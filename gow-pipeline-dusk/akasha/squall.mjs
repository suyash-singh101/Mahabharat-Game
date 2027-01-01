import {volumeSource} from '../delivery/client.mjs'
import {restorable,releaseDecode} from '../delivery/volumes.mjs'
// The storm lives in world space. The player's eye, the field probe and
// the reflected camera traverse the same medium at different locations.
import * as T from 'three'
import {buildSteps,finishSteps,yieldTask} from './loading.mjs'
import {billows} from './billows.mjs'

function volume(pixels,w,h,d){
 const t=new T.Data3DTexture(pixels,w,h,d)
 t.format=T.RGBAFormat
 t.minFilter=t.magFilter=T.LinearFilter
 t.needsUpdate=true
 return t
}
export const unpackWeather=binary=>finishSteps(density(binary))
function* density(binary){
 const [w,h,d,pitch]=new Uint32Array(binary,0,4)
 const n=w*h*d,src=new Uint8Array(binary,16),dst=new Uint8Array(4*n)
 if(src.length!==4*n||pitch!==8)throw Error('Invalid storm volume')
 for(let k=0;k<4;k++){
  let v=0
  const scale=k===0||k===3?1:4
  for(let j=0;j<n;){
    const end=Math.min(j+131072,n)
    for(;j<end;j++){
      v=(v+src[k*n+j])&255
      dst[j*4+k]=Math.min(255,v*scale)
    }
    yield
  }
 }
 return {dst,w,h,d}
}
export async function weather(){
 const path=T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Squall.bin')
 const read=await volumeSource(path)
 const expand=async()=>{
   const bytes=await read()
   const result=await buildSteps(density(bytes))
   releaseDecode(bytes)
   return result
 }
 const {dst,w,h,d}=await expand()
 await yieldTask()
 const cloud=volume(dst,w,h,d)
 restorable(cloud,async()=>(await expand()).dst)
 cloud.name='Low storm • column density, light paths and dust'
 const n=48,swirl=billows(n)
 const noise=volume(swirl,n,n,n)
 noise.wrapS=noise.wrapT=noise.wrapR=T.RepeatWrapping
 noise.name='Low storm • turbulent displacement'
 await yieldTask()
 return {cloud,noise,solar:columnLight(dst,w,h,d)}
}
// Project the same density that the sky raymarcher will see, along
// the sun. The resulting 256 × 96 image travels with the volume. Two
// optical depths keep dust and water adjustable without another bake.
export function columnLight(data,w,h,d){
 const rise=.149/Math.hypot(.944,.294)
 const out=new Float32Array(256*96*2)
 for(let k=d/2;k<d;k++)for(let j=0;j<96;j++){
  const y=j-15+rise*(k+.5-d*.5)
  const a=Math.floor(y),f=y-a
  if(a<0||a+1>=h)continue
  const first=4*(w*(k*h+a)+(w-256)*.5)
  for(let i=0;i<256;i++){
    const q=first+i*4,r=q+4*w,s=2*(j*256+i)
    const c=data[q]+f*(data[r]-data[q]),b=data[q+3]+f*(data[r+3]-data[q+3])
    out[s]+=.022*c*c;out[s+1]+=.0095*b*b
  }
 }
 const scale=8*Math.hypot(1,rise)/(255*255)
 for(let i=0;i<out.length;i++)out[i]*=scale
 return out
}

export const stormField=/* glsl */`
  uniform highp sampler3D tSquall;
  uniform highp sampler3D tShear;
  uniform vec4 uStorm;
  uniform vec4 uScattering,uSilver;
  uniform float uWind;
  float cloudPhase(float mu,float g){
    float c=max(.008,1.+g*g-2.*mu*g);
    return .07957747*(1.-g*g)/(c*sqrt(c));
  }
  float circle(vec3 p,vec3 d,float radius){
    float e=dot(d.xz,d.xz);
    float f=dot(p.xz,d.xz);
    return (sqrt(max(.0,f*f+e*(radius*radius-dot(p.xz,p.xz))))-f)/max(.001,e);
  }
  vec3 intoCloud(vec3 w){
    const vec2 east=normalize(vec2(.944,.294));
    return vec3(dot(w.xz,east),w.y,dot(w.xz,vec2(east.y,-east.x)));
  }
  vec3 cover(vec3 base,vec3 direction){
    if(uStorm.x<=0.||direction.y<.009||direction.y>.912)return base;
    vec3 d=intoCloud(direction),p=intoCloud(cameraPosition);
    // Broad advection stays inside the weather volume even during a long
    // session. Fine erosion is transported continuously through the field.
    float clock=uTime*uWind;
    p.x+=.001+257.*sin(.01244*clock);
    p.z+=32.*sin(.01611*clock);
    float t0=max(.0,circle(p,d,452.));
    float t1=min(circle(p,d,1624.),(753.-p.y)/d.y);
    if(t1<=t0)return base;
    const int count=83;
    float width=(t1-t0)/float(count);
    float mu=clamp(dot(direction,uSunDir),-1.,1.);
    float direct=.69*cloudPhase(mu,.674)+.31*cloudPhase(mu,-.28);
    float aureole=.46*cloudPhase(mu,.835)+.38*cloudPhase(mu,.565)+.16*cloudPhase(mu,-.38);
    float scattered=.46*cloudPhase(mu,.423)+.54*.07957747;
    float local=.74*cloudPhase(mu,.71)+.26*cloudPhase(mu,.35);
    vec3 ambient=mix(vec3(.094,.169,.256),vec3(.157,.211,.265),max(mu,0.));
    vec3 colour=vec3(.0);
    float through=1.;
    float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float t=t0+width*(.28+.44*grain);
    for(int i=0;i<count;i++,t+=width){
      vec3 w=p+d*t;
      vec3 scaled=(w+vec3(1664.,8.,1664.))/vec3(3328.,768.,3328.);
      vec4 cell=textureLod(tSquall,scaled,0.);
      float solid=cell.r*cell.r;
      float dust=cell.a*cell.a;
      if(solid+dust<.001)continue;
      // Advect small eroding billows faster than the cloud, with shear
      // between the denser, low mineral front and the cool white tops.
      vec3 flow=w+vec3(1.19,-.69,.51)*clock;
      vec4 noise=textureLod(tShear,flow/658.,0.)-.5;
      vec3 plume=(flow+13.*noise.xyz)/231.;
      vec4 b=textureLod(tShear,plume,0.)-.5;
      vec4 s=textureLod(tShear,plume*2.718+.12*noise.yzw,0.)-.5;
      float turbulence=dot(noise.xyz,vec3(.72,.61,.33))+.47*b.x+.29*s.z;
      // Break the soft voxel boundary into sheared billows. A broad
      // roll lifts the wisps. Finer curls advect away at the front.
      vec4 roll=textureLod(tShear,(flow+28.*noise.yzx+9.*b.zyx)/389.,0.)-.5;
      float cap=roll.a+.59*b.a+.32*s.a+.16*noise.g;
      float rift=clamp((solid+.018)*(1.041+uSilver.x*cap*1.97)+.216*uSilver.x*cap,.0,1.28);
      solid=mix(solid,rift,smoothstep(.002,.084,solid));
      turbulence=mix(turbulence,.63*turbulence+.57*cap,min(1.,uSilver.x));
      float soft=clamp(1.+uStorm.w*turbulence*(1.53-solid),.0,1.87);
      solid*=smoothstep(.04,.36,solid+.14+.34*uStorm.w*turbulence);
      float tau=solid*soft*uStorm.y*.022;
      float muck=dust*uStorm.z*.0095*clamp(1.+b.y*.45+noise.y*1.17,.12,1.75);
      float extinction=tau+muck;
      float attenuation=exp(-width*extinction);
      float mineral=muck/max(.000001,extinction);
      float sun=1.96*(1./max(.05,cell.g)-1.);
      float up=2.08*(1./max(.05,cell.b)-1.);
      // Several orders of increasingly broad scattering. Direct rays are
      // strongly attenuated inside a billow, scattered sky light persists.
      float depth=max(.0,sun+.44*width*extinction+1.32*turbulence);
      // An oblique, optically thin edge admits a narrower cone of
      // sunlight. Broaden the phase function quickly inside the cloud.
      float sheet=cap+.29*noise.x;
      float edge=mix(direct,aureole,uSilver.y*exp(-.311*depth));
      float pocket=1.-smoothstep(.06,.85,solid);
      depth=max(.0,depth*(1.+uSilver.z)+uSilver.w*(1.33*sheet+.39*b.x));
      float lobes=edge*exp(-depth)
           +uScattering.y*(.414*scattered*exp(-.427*depth)+.0161*exp(-.197*depth));
      lobes*=.63+.37*min(1.,solid*2.+.08*sun);
      lobes*=1.-.46*uSilver.z*pocket;
      up=max(0.,up+uSilver.w*(.74*sheet+1.13*roll.b));
      vec3 upper=ambient*(.21+.43*exp(-up*.186)+.56*exp(-up*.715))*uScattering.z;
      vec3 incident=vec3(8.57,3.96,1.424)*uScattering.x;
      vec3 water=incident*lobes+upper+vec3(.023,.012,.008);
      vec3 haze=incident*min(.81,local)*vec3(1.,.855,.57)*
          (.31*exp(-sun*.69)+.164*exp(-sun*.14));
      haze+=vec3(.115,.114,.118)*(.47+.69*cell.b);
      vec3 radiation=mix(water,haze,mineral);
      float air=1.-exp(-.00031*max(0.,t-264.)*uScattering.w);
      vec3 light=mix(radiation,farAir(direction),air);
      colour+=through*(1.-attenuation)*light;
      through*=attenuation;
      if(through<.006)break;
    }
    float transition=smoothstep(.009,.056,d.y)*(1.-smoothstep(.69,.91,d.y));
    return mix(base,colour+base*through,uStorm.x*transition);
  }`
export function setWeather(sky,toggles){
 const u=sky.material.uniforms,q=toggles??{}
 u.uStorm.value.set(q.storm??1,q.condensate??1.07,q.wall??1.556,q.erosion??1.85)
 u.uScattering.value.set(q.breakSun??.658,q.softSky??.309,q.overcast??.491,q.highAir??.31)
 if(u.uSilver)u.uSilver.value.set(q.billows??.671,q.rimLight??.596,q.pocket??.58,q.curlShade??1.33)
 u.uWind.value=q.windSky??1
 const clock=u.uTime.value*u.uWind.value
 const {x:mix,y:mass,z:dust}=u.uStorm.value
 u.uFront.value.set(.001+257*Math.sin(.01244*clock),-4.824*Math.sin(.01611*clock),
   mix*mass,mix*dust)
}
