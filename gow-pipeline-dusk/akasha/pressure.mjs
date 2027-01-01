import {yieldTask,sliceBudget} from './loading.mjs'
// Shared, deformable alluvium. Store one world-space pressure image for
// both vertex displacement and planted-foot IK. Each new stamp touches only
// a few dozen scanlines. Never synchronise with the GPU during gameplay.
import * as T from 'three'
import {surfaceHeight,contactCeiling} from './bed.mjs'
export const size=3072,span=36,centre=-4
const px=size/span,byte=1/255
const {floor,ceil,sin,cos,abs,min,max,pow,round,hypot}=Math
const {smoothstep:smooth}=T.MathUtils
function hash(i,j){
 let n=Math.imul(i,0x31c56f2d)^Math.imul(j,0x175013af)
 n=Math.imul(n^(n>>>15),0x705d0617)
 return ((n^(n>>>13))>>>0)/2147483648-1
}
function noise(x,z){
 const i=floor(x),j=floor(z)
 const a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b)
 return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v
}
function bin(axis,v){
 let a=0,b=axis.length-1
 while(b-a>1){
  const i=(a+b)>>1
  if(axis[i]<=v)a=i
  else b=i
 }
 return a
}
const u=x=>floor((x+span*.5)*px)
const v=z=>floor((z-centre+span*.5)*px)

export function pressure(xs,zs){
 const pixels=new Uint8Array(size*size*4)
 const tex=new T.DataTexture(pixels,size,size,T.RGBAFormat,T.UnsignedByteType)
 tex.magFilter=tex.minFilter=T.LinearFilter
 tex.name='Traces of the host'
 tex.needsUpdate=true
 const pending=[],enabled={value:1},freshness={value:1}
 let seeds=[],reset=true,initialized=false,bed,p,base,ceiling,revision=0
 // Keep the original 32 x 32 texels the first time a boot or wheel
 // touches a tile. Repeated and overlapping prints share one snapshot.
 const tile=32,side=size/tile
 const original=new Map(),left=new Uint16Array(size).fill(size),right=new Uint16Array(size)
 const words=new Uint32Array(pixels.buffer)
 function remember(x0,z0,x1,z1){
   for(let z=floor(z0/tile);z<=floor(z1/tile);z++)for(let x=floor(x0/tile);x<=floor(x1/tile);x++){
     const key=z*side+x
     if(original.has(key))continue
     const patch=new Uint32Array(tile*tile)
     for(let j=0,k=(z*size+x)*tile;j<tile;j++,k+=size)patch.set(words.subarray(k,k+tile),j*tile)
     original.set(key,patch)
   }
 }
 function undo(){
   let first=size,last=-1
   for(const [key,patch] of original){
     const x=key%side*tile,z=floor(key/side)*tile
     for(let j=0;j<tile;j++){
       const row=z+j
       words.set(patch.subarray(j*tile,(j+1)*tile),row*size+x)
       left[row]=min(left[row],x)
       right[row]=max(right[row],x+tile)
     }
     first=min(first,z)
     last=max(last,z+tile-1)
   }
   // All neighbours must be restored before recomputing bilinear samples.
   for(const key of original.keys()){
     const x=(key%side+.5)*tile/px-span*.5,z=(floor(key/side)+.5)*tile/px+centre-span*.5
     lift(x,z,(tile*.5+1)/px)
   }
   original.clear()
   for(let j=first;j<=last;j++)if(right[j]){
     tex.addUpdateRange(4*(j*size+left[j]),4*(right[j]-left[j]))
     left[j]=size
     right[j]=0
   }
 }
 function fit(attribute){
   base=attribute
   p=attribute.clone()
   bed=surfaceHeight(p,xs.length)
   ceiling=contactCeiling(p,xs.length)
 }
 function add(x,z,a,kind,power=1){
   if(abs(x)>18.42||abs(z-centre)>18.42)return
   pending.push({x,z,a,kind,power})
 }
 function heightAt(i){
  return (-.031*pixels[i*4]+.014*pixels[i*4+1])*byte
 }
 // Match the GL linear sampler at the corners of each displaced triangle.
 function imprint(x,z){
  if(abs(x)>16.48||abs(z-centre)>14.8)return 0
  const X=(x+span*.5)*px-.5,Z=(z-centre+span*.5)*px-.5
  const i=floor(X),j=floor(Z),a=X-i,b=Z-j,k=i+j*size
  return (1-b)*(heightAt(k)*(1-a)+heightAt(k+1)*a)+b*(heightAt(k+size)*(1-a)+heightAt(k+size+1)*a)
 }
 function lift(x,z,r){
   const i0=bin(xs,x-r),i1=bin(xs,x+r)+1,j0=bin(zs,z-r),j1=bin(zs,z+r)+1
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
     const k=j*xs.length+i
     p.setY(k,base.getY(k)+imprint(base.getX(k),base.getZ(k)))
   }
 }
 function stamp({x,z,a,kind,power},initial=false){
   const r=kind===2?.186:kind?.139:.421
   const x0=max(u(x-r),0),x1=min(u(x+r),size-1)
   const z0=max(v(z-r),0),z1=min(v(z+r),size-1)
   if(x0>x1||z0>z1)return
   if(!initial)remember(x0,z0,x1,z1)
   const S=sin(a),C=cos(a)
   for(let j=z0;j<=z1;j++){
     if(initialized)tex.addUpdateRange(4*(j*size+x0),4*(x1-x0+1))
     const Z=(j+.5)/px+centre-span*.5
     for(let i=x0;i<=x1;i++){
       const X=(i+.5)/px-span*.5
       const l=C*(X-x)+S*(Z-z),t=C*(Z-z)-S*(X-x)
       if(abs(l)>(kind?.112:.233)||abs(t)>(kind===2?.169:kind?.112:.356))continue
       const clod=noise(X*4.5,Z*4.5)
       const crumb=noise((X*.8-Z*.6)*10.5+7.3,(X*.6+Z*.8)*10.5+7.3)
       const grit=noise(X*23+19.1,Z*23+19.1),fibre=noise(X*61+6,Z*61-8.1)
       const scatter=.46*clod+.31*crumb+.17*grit+.06*fibre
       let cut,rim,tread
       if(kind===2){
         const X=l*15.7,Y=t*7.9
         const toe=hypot(X,(Y+.39)*1.39),heel=hypot(X*1.18,(Y-.61)*2.13)
         const instep=hypot(X*1.46,(Y-.16)*1.74)
         const d=min(toe,heel,instep)+.154*scatter+.035*fibre
         const seam=abs(d-.8-.028*grit)
         // Leather sole, a narrow stitched welt, and the raised inner arch.
         const welt=.145*pow(1-smooth(seam,0,.17),1.33)
         cut=(1-smooth(d,.837,1.131))*(.322+.082*clod+welt+.039*grit)*power
         rim=.334*(1-smooth(abs(d-1.17),.01,.49))*(1+.43*grit+.16*fibre)*power
         tread=.79+.083*cos(Y*18)+.081*fibre
       }else if(kind===1){
         const Y=t/.072,X=l/.055*(1+.1*Y)
         const d=hypot(X,Y)+.159*scatter+.066*grit
         const wall=smooth(d,.22,.66)*(1-smooth(Y-.6*abs(X),.20,.74))
         const frog=smooth(Y,-.55,.1)*(1-smooth(abs(X)-.2*Y,.08,.4))
         cut=(1-smooth(d,.72,1.16))*(.32+.48*wall-.19*frog)
         rim=(1-smooth(abs(d-1.14),0,.38))*smooth(Y+.65*abs(X),-.95,.32)*(.38+.23*scatter+.13*grit)
         tread=.72+.19*wall+.09*grit
       }else{
         const L=abs(l)/(1+.24*max(-1,min(1,1.6*scatter)))
         const along=1-smooth(abs(t),.22,.345)
         const d=hypot(L,max(abs(t)-.205,0))
         cut=(1-smooth(d,.041,.13))*(.8+.14*clod+.135*crumb+.109*grit)
         const shoulder=abs(L-.13-.025*crumb)
         const debris=smooth(.35*clod+.55*crumb+.35*grit,-.42,.44)
         rim=along*(1-smooth(shoulder,0,.056))*(.1+.78*debris)
         tread=.68+.12*clod-.14*crumb+.16*grit
       }
       const k=4*(j*size+i)
       pixels[k]=min(255,max(pixels[k],round(cut*255)))
       pixels[k+1]=min(255,max(pixels[k+1],round(rim*255)))
       pixels[k+2]=min(255,max(pixels[k+2],round(Math.sqrt(max(0,cut))*(.86+.14*tread)*255)))
       pixels[k+3]=min(255,max(pixels[k+3],round(cut*tread*255)))
     }
   }
   if(initialized)lift(x,z,r+.039)
 }
 // Paint the sealed wheel tracks once, in order, before a live frame.
 async function prime(){
   if(initialized)return
   const budget=sliceBudget()
   for(let i=0;i<pending.length;i++){
     stamp(pending[i],pending[i]===seeds[i])
     if(budget())await yieldTask()
   }
   pending.length=0
   update(0)
 }
 function update(dt,options){
   const on=options?.groundTrails===false?0:1
   if(on!==enabled.value)revision++
   enabled.value=on
   freshness.value*=Math.exp(-.055*max(0,dt))
   if(!enabled.value||!(pending.length||reset))return
   revision++
   if(reset&&initialized)undo()
   for(let i=0;i<pending.length;i++)stamp(pending[i],!initialized&&pending[i]===seeds[i])
   if(!initialized){
     lift(0,centre,span*.55)
     initialized=true
     seeds=[]
   }
   pending.length=0
   tex.needsUpdate=true
   freshness.value=1
   reset=false
 }
 return {fit,enabled,freshness,update,prime,revision:()=>revision,trailUniform:{value:tex},
  ceiling:(x,z)=>enabled.value&&ceiling?ceiling(x,z,revision):Infinity,
  foot:(x,z,flat)=>enabled.value&&bed?bed(x,z):flat(x,z),
  stampWheelPair(x,z,a=0){
   const dx=cos(a)*.78,dz=sin(a)*.78
   add(x-dx,z-dz,a,0);add(x+dx,z+dz,a,0)
  },
  stampFootstep(x,z){add(x,z,.44*sin(7.73*x+4.13*z),1)},
  restore(){
   pending.length=0
   // A held camera or preview can change rounds before a single heel
   // lands. Repainting 3072² texels would only recreate the same bed.
   if(initialized&&!original.size){freshness.value=1;return}
   reset=true
   if(!initialized)pending.push(...seeds)
  },
  seal(){seeds=pending.slice()},
  sole:(x,z,a,power)=>add(x,z,a,2,power),
  dispose(){tex.dispose()}
 }
}

// Test-only readback. Render one texel per actual terrain vertex with the
// same GLSL sampling code as the game, independent of the CPU sampler.
// Rebuild a frozen surface to compare against the skinned contact points.
export function measurePressure(renderer,pres,geom,width,source){
 const position=geom.attributes.position
 const rows=position.count/width
 const uv=new Float32Array(position.count*2)
 for(let i=0;i<position.count;i++){
  uv[i*2]=position.getX(i)
  uv[i*2+1]=position.getZ(i)
 }
 const coords=new T.DataTexture(uv,width,rows,T.RGFormat,T.FloatType)
 coords.needsUpdate=true
 const rt=new T.WebGLRenderTarget(width,rows,{depthBuffer:false})
 const pixels=new Uint8Array(position.count*4)
 const s=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const box=new T.PlaneGeometry(2,2)
 const material=new T.ShaderMaterial({
  glslVersion:T.GLSL3,depthTest:false,depthWrite:false,blending:T.NoBlending,
  uniforms:{tXY:{value:coords},uTrailTex:pres.trailUniform,uTrailsEnabled:pres.enabled},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:source+`
    uniform sampler2D tXY;
    out vec4 result;
    void main(){
      vec2 xz=texelFetch(tXY,ivec2(gl_FragCoord.xy),0).xy;
      vec2 aff=trailSample(trailUV(xz)).rg;
      result=vec4(floor(aff*255.)/255.,fract(aff*255.));
    }
  `
 })
 const mesh=new T.Mesh(box,material)
 mesh.frustumCulled=false;s.add(mesh)
 function read(){
  const old=renderer.getRenderTarget(),p=position.clone()
  try{
   renderer.setRenderTarget(rt)
   renderer.render(s,camera)
   renderer.readRenderTargetPixels(rt,0,0,width,rows,pixels)
  }finally{
   renderer.setRenderTarget(old)
  }
  for(let i=0;i<p.count;i++){
    const k=4*i
    p.setY(i,p.getY(i)+byte*(-.031*(pixels[k]+byte*pixels[k+2])+.014*(pixels[k+1]+byte*pixels[k+3])))
  }
  return surfaceHeight(p,width)
 }
 return {read,dispose(){coords.dispose();rt.dispose();box.dispose();material.dispose()}}
}
