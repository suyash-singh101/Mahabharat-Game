// Exercise the same ground tessellation along a complete spiral. Use the
// battlefield axes and a known uneven surface to detect accidental gaps.
import * as T from 'three'
import assert from 'node:assert/strict'
import {xs,zs} from './grid.mjs'
import {edge} from './nali.mjs'
import {fields} from './fields.mjs'
const {sin,cos,fround,abs,round,max,min}=Math
const geo=new T.BufferGeometry(),earth=new T.Mesh(geo)
const width=xs.length,size=xs.length*zs.length
const p=new T.BufferAttribute(new Float32Array(3*size),3)
const x0=xs.indexOf(-edge),z0=zs.indexOf(-edge)
const cells=(xs.length-1-2*x0)*(zs.length-1-2*z0)
assert(x0>=0&&z0>=0)
for(let j=0,k=0;j<zs.length;j++)for(let i=0;i<width;i++,k++){
   p.setXYZ(k,xs[i],.058*sin(xs[i]*.73)+.023*cos(.447*zs[j]),zs[j])
}
geo.setAttribute('position',p)
for(const key of ['normal','aSilt'])geo.setAttribute(key,new T.BufferAttribute(new Float32Array(3*size),3))
geo.setIndex(new T.BufferAttribute(new Uint32Array(cells*6),1))
const soil={berm:{value:new T.Vector4()},height:()=>0}
fields(earth,width,edge,soil)
const {select,restore}=earth.userData.terrain
const camera=new T.PerspectiveCamera(58,16/9,.1,750)
const lookup=new Set()
function verify(g,j){
 const {aSeam:f,position:p}=g.attributes
 const seam=[f.getX(j),f.getY(j),f.getZ(j),f.getW(j)]
 const key=g.id+'-'+seam.join('')
 if(lookup.has(key))return
 lookup.add(key)
 const vertex=Array.from({length:p.count},(_,i)=>{
   const a=p.getX(i),b=p.getZ(i)
   const u=(b===0&&seam[2]||b===1&&seam[3])?round(a):a
   const v=(a===0&&seam[0]||a===1&&seam[1])?round(b):b
   return [u,v]
 })
 const ix=g.index.array
 let area=0
 for(let i=0;i<ix.length;i+=3){
   const [x,z]=vertex[ix[i]],[a,b]=vertex[ix[i+1]],[u,v]=vertex[ix[i+2]]
   const w=(u-x)*(b-z)-(v-z)*(a-x)
   assert(w>=0,'inverted road facet')
   area+=w
 }
 assert(abs(area-2)<1.e-8,'lost road area')
}
let tests=0,worst=0,narrow=Infinity,peak=0
const clip={intersectsBox:()=>true}
const behind=()=>earth.children.every(o=>!o.visible)
for(let i=0;i<=370;i++){
 const a=i*.15483,r=154-i*.348
 camera.position.set(r*cos(a),1.856+1.36*sin(a*5),r*sin(a))
 camera.lookAt(camera.position.x+5*sin(a),0,camera.position.z-5*cos(a))
 camera.updateMatrixWorld()
 select(clip,camera.position,.001,{pixelError:0},camera)
 let count=0,triangles=0,regions=0
 for(const {geometry:g,visible} of earth.children){
    if(!visible)continue
    if(!g.isInstancedBufferGeometry){
      count+=min(g.index.count,g.drawRange.count)/6
      continue
    }
    count+=g.instanceCount
    triangles+=g.instanceCount*g.index.count/3
    regions++
    const {aBounds:b,aSeam:s}=g.attributes
    for(let j=0;j<g.instanceCount;j++){
      verify(g,j)
      const x=b.getX(j),z=b.getY(j),u=fround(x+b.getZ(j)),v=fround(z+b.getW(j))
      if(s.getX(j)||s.getY(j)||s.getZ(j)||s.getW(j)){
        const centre=soil.berm.value
        if(s.getX(j))narrow=min(narrow,centre.x-x)
        if(s.getY(j))narrow=min(narrow,u-centre.x)
        if(s.getZ(j))narrow=min(narrow,centre.y-z)
        if(s.getW(j))narrow=min(narrow,v-centre.y)
      }
      tests++
    }
 }
 assert.equal(count,cells)
 peak=max(peak,regions)
 worst=max(worst,triangles)
 restore()
 assert(behind()&&geo.drawRange.count===Infinity)
}
assert(tests>10000)
assert(narrow>6.378)
console.log({cells,tests,partitions:lookup.size,nearestEdge:narrow,peakBatches:peak,maxRefinedTriangles:worst})
