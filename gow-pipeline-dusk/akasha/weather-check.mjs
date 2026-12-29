// Compare the filtered weather atlas against an independent integration
// through the high-frequency base volume. The sky adds erosion at draw time.
import * as T from 'three'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {columnLight,unpackWeather,setWeather} from './squall.mjs'
import {packWeather} from './shelf.mjs'

const raw=gunzipSync(readFileSync(new URL('../assets/Akasha/Squall.bin',import.meta.url)))
const {dst,w,h,d}=unpackWeather(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
const solar=columnLight(dst,w,h,d)
const atlas=new T.Data3DTexture(new Uint16Array(12*6*108*4),12,6,108)
const grid=packWeather(atlas,solar)
const uniforms={uStorm:{value:new T.Vector4()},uScattering:{value:new T.Vector4()},
 uWind:{value:1},uTime:{value:0},uFront:{value:new T.Vector4()}}
const setup={material:{uniforms}}
const {hypot,exp,min,max,abs,floor,sin,cos}=Math
const m=.149/hypot(.944,.294)
const linear=(a,b,u)=>a+u*(b-a)
function column(x,y){
 const {x:a,y:b,z:k,w:g}=uniforms.uFront.value
 const j=(x+a)/8+128,i=(y+b*1.01128)/8+16
 const tx=floor(j/64),ty=floor(i/32)
 const f=j-64*tx+.5+66,l=i-32*ty+.5
 const p=4*(floor(f)+132*(floor(l)+34*(grid.w+tx+4*ty)))
 const read=i=>k*T.DataUtils.fromHalfFloat(atlas.image.data[i])+g*T.DataUtils.fromHalfFloat(atlas.image.data[i+1])
 const row=i=>linear(read(i),read(i+4),f-floor(f))
 return exp(-linear(row(p),row(p+4*132),l-floor(l)))
}
function trace(x,y){
 const t=uniforms.uTime.value
 const shift=32*sin(.01611*t)
 const cloud=uniforms.uStorm.value
 const sx=x+.001+257*sin(.01244*t)
 let depth=0
 for(let i=0;i<1056;i++){
   const z=(i+.5)*d/2112
   const a=sx/8+w*.5-.5,b=(y-shift*m)/8+z*m+.5,c=z+d*.5-.5
   if(b<0||b+1>=h||c+1>=d)continue
   const index=4*(floor(a)+w*(floor(b)+h*floor(c)))
   const read=q=>linear(dst[q],dst[q+4],a-floor(a))/255
   const lerpY=q=>linear(read(q),read(q+4*w),b-floor(b))
   const plane=q=>linear(lerpY(q),lerpY(q+4*w*h),c-floor(c))
   depth+=.022*cloud.y*plane(index)**2+.0095*cloud.z*plane(index+3)**2
 }
 return exp(-depth*8*hypot(1,m)*d/2112)
}
const errors=[],hero=[]
for(let i=0;i<=500;i++){
 uniforms.uTime.value=i
 setWeather(setup)
 for(const [x,y] of [[0,1.6],[175*cos(i*.722),17+32*sin(i*.221)],[503*sin(i*1.463),57+60*cos(i*.1805)]]){
  const local=column(x,y),ray=trace(x,y)
  assert(Number.isFinite(local)&&local>=0&&local<=1)
  errors.push(abs(local-ray))
  if(!x&&y===1.6){
   hero.push(local)
   if(i<=90&&!(i%10))console.log(i,local.toFixed(3),ray.toFixed(3))
  }
 }
}
errors.sort((a,b)=>a-b)
const p99=errors[floor(.99*errors.length)]
console.log({n:errors.length,mean:errors.reduce((s,q)=>s+q,0)/errors.length,p99,worst:errors.at(-1),min:min(...hero),max:max(...hero)})
assert(p99<.05)
assert(errors.at(-1)<.11)
assert(min(...hero)<.45&&max(...hero)>.88)
atlas.dispose()
