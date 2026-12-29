// Reed, steel socket and lacquered bindings. Local +Y points along the
// flight vector, with the tip at the origin for the contact solver.
// A buried shaft uses exactly the same geometry rotated into the earth.
import * as T from 'three'
const {sin,cos,PI,max,min,pow}=Math
const reed=0xa97444,warp=0xb59469,wood=0x774424,scorch=0x41241a
const lacquer=0x8b2521,black=0x281c1b,gold=0xde9944,bone=0xb9a579
const iron=0x636878,bright=0xc4c5c2
const C=new T.Color()
export function broadhead(buried=false){
 const p=[],c=[],uv=[],idx=[]
 function mark(x,y,z,hex,kind,u=0,v=0,light=1){
  const i=p.length/3
  C.setHex(hex)
  p.push(x*.001,-y*.001,z*.001)
  c.push(C.r*light,C.g*light,C.b*light)
  uv.push(u,v,kind)
  return i
 }
 function strip(a,b,d,e){idx.push(a,b,d,b,e,d)}
 function sleeve(stack,N=12,x=0,sx=1){
  let row
  for(const [y,r,t,kind=0] of stack){
    const start=p.length/3
    for(let j=0;j<=N;j++){
      const a=j/N*2*PI
      mark(x+sx*r*cos(a),y,r*sin(a),t,kind,a,y,1+.11*sin(3*a)+.06*cos(a*7))
      if(row!=null&&j)strip(row+j-1,row+j,start+j-1,start+j)
    }
    row=start
  }
 }
 sleeve([[51,3.66,scorch],[82,4.29,wood],[116,4.25,reed],[178,3.99,warp],
  [248,4.12,reed],[254,4.36,wood],[255,4.27,warp],[298,4.02,reed],[420,3.77,warp],
  [486,3.91,reed],[491,4.23,wood],[493,4,reed],[554,3.81,reed],[577,3.88,scorch],
  [584,3.94,lacquer],[741,3.81,lacquer],[754,4.19,black],[776,4.1,bone],[778,.03,scorch]])
 // Slotted horn nock. Widen the tips of both ears around the string.
 for(const s of [-1,1])sleeve([[770,2.13,black],[774,4.07,bone],[780,3.84,warp],
  [784,4.28,bone],[786,3.71,bone],[787,.08,wood]],9,s*3.017,.488)
 for(const y of [83,579,741]){
  const width=y===83?4.49:4.17
  sleeve([[y-8,width-.59,black],[y-7.2,width,black],[y-6.86,width+.28,gold,1],
   [y-5.4,width+.34,gold,1],[y-4.7,width+.32,scorch],[y-3.9,width+.36,lacquer],
   [y+6.68,width+.37,lacquer],[y+7.34,width+.32,black],[y+7.74,width+.31,gold,1],
   [y+8.72,width+.3,gold,1],[y+9.18,width,black],[y+9.35,width-.46,scorch]])
 }
 for(const [y,dy,col] of [[93,1,wood],[573,-1,scorch],[751,1,scorch]]){
  for(let j=0;j<8;j++){
   const x=y+j*.788*dy,w=y===93?4.39:4.02
   sleeve([[x-.39,w-.1,col],[x,w+.21,j%2?warp:reed],[x+.394,w-.09,col]],10)
  }
 }
 sleeve([[39,1.73,iron,1],[53,4.6,iron,1],[59,4.68,black,1],[60,4.87,bright,1],
  [71,4.96,iron,1],[73,5.25,bright,1],[75.86,4.97,iron,1],[77.54,4.11,iron,1]])
 for(const s of [-1,1])for(const v of [-1,1]){
   const stations=[[.04,.028,.024],[27,8.4,2.4],[46,14.21,3.18],[51,15.2,3.68],[62,16.78,1.55]]
   let a
   for(const [y,w,d] of stations){
    const base=y===62?51:y
    const b=mark(.0,base,d*v,iron,1)
    mark(s*w*.72,base+(y-base)*.64,d*v*.47,iron,1)
    mark(s*w,y,0,bright,1)
    if(a!==undefined){
     strip(a,a+1,b,b+1)
     strip(a+1,a+2,b+1,b+2)
    }
    a=b
   }
 }

 let next=345618
 const random=()=>((next=Math.imul(next,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<3;i++){
  const a=i*PI*2/3
  const N=83
  const dye=i===1?0x993729:0xddd0b5
  const bar=i===1?0x511c19:0x514037
  const vane=(u,w,size,tone,light,jitter)=>{
    const reach=3.59+w*size
    const twist=a+.19*(u-.5)+.086*w+.021*w*sin(u*14.7+i)
    const h=587+136*u+15.4*w+.41*sin(u*3.8+i)
    return mark(reach*cos(twist),h,reach*sin(twist),tone,2,u,w,light*(1.+jitter*w))
  }
  // The parted tips are small gaps in the vane, without alpha blending.
  const height=u=>1.72+14.67*T.MathUtils.smoothstep(u,-.041,.476)*(1.-.16*u)
  for(let j=0;j<N;j++){
   const u=j/N
   const wear=.019+random()*.11+(random()<.087?.336*random():0)
   const fray=j===42||j===66?.31:.062*random()
   const tone=sin(21.8*u+.4*sin(24*u)+i*.31)>.67?bar:dye
   const rgb=.724+random()*.486
   const size=height(u)*(1.-fray)
   let before
   for(const t of [0,.17,.76,1]){
    const v=t===0?.54:t<.5?.93:t===1?1.148:1
    const id=vane(u,t,size,tone,rgb*v,-.051)
    vane((j+1.02-wear*t)/N,t,size-.26,tone,rgb*v,.106)
    if(t>0)strip(before,before+1,id,id+1)
    before=id
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setIndex(idx)
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.setAttribute('aQuill',new T.Float32BufferAttribute(uv,3))
 if(buried)g.rotateX(PI).translate(0,-.092,0)
 g.computeVertexNormals()
 return g
}

export function arrowFinish(material){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey
 const prefix=key.call(material)
 material.customProgramCacheKey=()=>prefix+'|lacquer-and-feather'
 material.onBeforeCompile=function(shader,renderer){
   compile.call(material,shader,renderer)
   shader.vertexShader='attribute vec3 aQuill; varying vec3 vQuill;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvQuill=aQuill;')
   shader.fragmentShader='varying vec3 vQuill;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
     #include <color_fragment>
     float steel=1.-smoothstep(.18,.64,abs(vQuill.z-1.));
     float feather=step(1.5,vQuill.z);
     float fibre=sin(29.*vQuill.x+.42*cos(7.*vQuill.x+vQuill.y*.356)+.048*vQuill.y);
     float tone=sin(vQuill.x*73.+.043*vQuill.y+.96*cos(vQuill.x*5.+vQuill.y*.097));
     float featherBarb=cos(1226.*vQuill.x-7.35*vQuill.y);
     float aa=1.-smoothstep(.001,.0034,fwidth(vQuill.x));
     diffuseColor.rgb*=1.+(1.-feather)*(.117*fibre+.088*tone)+feather*.147*featherBarb*aa;
    `).replace('#include <metalnessmap_fragment>',`
     float metalnessFactor=.9*steel;
     roughnessFactor=mix(.636+.079*tone,.33,steel);
    `)
 }
}

