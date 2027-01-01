import {gameBytes} from '../delivery/client.mjs'
// One scalar address per vertex. The same sample supplies color, motion,
// pole shadows and the exact silhouette in the pond.
import * as T from 'three'
import {buildSteps,finishSteps} from './loading.mjs'
import {cuts,vertices as width} from './silk-cut.mjs'
export const windTextures={
 tSilkMotion:{value:null},tSilkNormal:{value:null},
 uBreeze:{value:new T.Vector4(1,1,1,1)}
}
const {min,max,sqrt,round}=Math
const half=T.DataUtils.toHalfFloat
export const restoreSilk=bytes=>finishSteps(silkSteps(bytes))
function* silkSteps(bytes){
 const frames=bytes.length/(width*6)
 if(frames!==180)throw Error('Wrong flag cache or silk cut')
 const size=frames*width
 const shape=new Uint16Array(4*size)
 const light=new Uint8Array(4*size)
 const history=new Float32Array(width*3)
 const packs=cuts.flat()
 // The projected normal is weighted by triangle area. Opposed normals
 // indicate a hard crease. Reconstruct it along warp and weft
 // at load, keeping the on-disk cache down to a single position stream.
 for(let f=0;f<frames;f++){
  if(f%8===0)yield
  const base=f*width
  for(let c=0;c<3;c++){
   let left=0
   for(let i=0;i<width;i++){
    const k=3*(base+i)+c
    const q=bytes[k]|bytes[k+3*size]<<8
    left+=(q>>>1)^-(q&1)
    const x=(history[3*i+c]+=left)/8192
    shape[4*(base+i)+c]=half(x)
   }
  }
  const p=history
  for(const {nx,ny,offset} of packs){
   const stride=3*(nx+1)
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const k=offset+i+(nx+1)*j,h=3*k,d=4*(base+k)
    const r=i===nx?h:h+3,l=i?h-3:h,a=j===ny?h:h+stride,b=j?h-stride:h
    const x=p[r]-p[l],y=p[r+1]-p[l+1],z=p[r+2]-p[l+2]
    const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2]
    const dx=v*z-w*y,dy=w*x-u*z,dz=u*y-v*x
    const sc=127/max(1e-8,sqrt(dx*dx+dy*dy+dz*dz))
    light[d]=round(128+dx*sc);light[d+1]=round(128+dy*sc);light[d+2]=round(128+dz*sc)
   }
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const d=4*(base+offset+i+(nx+1)*j)
    const r=i===nx?d:d+4,l=i?d-4:d,a=j===ny?d:d+4*(nx+1),b=j?d-4*(nx+1):d
    let spread=0
    for(let k=0;k<3;k++){
     const dn=4*light[d+k]-light[r+k]-light[l+k]-light[a+k]-light[b+k]
     spread+=dn*(light[d+k]-128)
    }
    const curve=sqrt(min(1,max(0,spread/83555)))
    light[d+3]=round(255*curve)
    shape[d+3]=half(.52*curve)
   }
  }
 }
 const texture=(array,type,label)=>{
  const t=new T.DataTexture(array,width,frames,T.RGBAFormat,type)
  t.minFilter=t.magFilter=T.LinearFilter
  t.wrapT=T.RepeatWrapping
  t.name='Dhvaja • '+label
  t.needsUpdate=true
  return t
 }
 return [texture(shape,T.HalfFloatType,'wind'),texture(light,T.UnsignedByteType,'folds')]
}
export async function raiseStandards(resources){
 const data=new Uint8Array(await gameBytes(T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Vayu.bin'),true))
 const [shape,light]=await buildSteps(silkSteps(data))
 resources.textures.add(shape);resources.textures.add(light)
 windTextures.tSilkMotion.value=shape
 windTextures.tSilkNormal.value=light
}

export const flutter=/* glsl */`
  attribute float aLoom;
  uniform highp sampler2D tSilkMotion;
  uniform highp sampler2D tSilkNormal;
  uniform vec4 uBreeze;
  vec2 windAt(float clock){
    float phase=0.,speed=1.28;
    #ifdef USE_INSTANCING
     vec3 pole=instanceMatrix[3].xyz;
     float size=length(instanceMatrix[0].xyz);
     phase=dot(pole.xz,vec2(.041,.015))+.18*sin(pole.x*.516+pole.z*.193+pole.y);
     speed=clamp(inversesqrt(size),.714,1.113)*(.952+.071*cos(pole.z*7.32+pole.x));
    #endif
    vec2 extent=vec2(textureSize(tSilkMotion,0));
    return vec2(aLoom+.5,phase*extent.y+.5+clock*36.*speed*uBreeze.x)/extent;
  }
  vec4 silkPosition(float t){
    vec4 loom=textureLod(tSilkMotion,windAt(t),0.);
    loom.xyz=mix(position,loom.xyz,uBreeze.y);
    return loom;
  }
  vec3 silkNormal(float t){
    vec3 v=textureLod(tSilkNormal,windAt(t),0.).xyz-vec3(128./255.);
    v=mix(normal,v*2.,uBreeze.y);
    return dot(v,v)>.00001?normalize(v):normal;
  }
`
export const standardWind=/* glsl */`
   vec4 weave=silkPosition(uGowTime);
   vec3 transformed=weave.xyz;
   vSilkFold=-weave.w;
`
