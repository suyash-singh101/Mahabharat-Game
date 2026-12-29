// Build-time helpers for posed geometry. Keep skinning, appearance and
// binary attributes identical across the foot and elephant companies.
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {MeshoptSimplifier as simplify,MeshoptEncoder as encoder} from 'meshoptimizer'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {placement,sculpt} from './mould.mjs'
import {pieceKey} from './identity.mjs'
import assert from 'node:assert/strict'

const {min,max,exp,sqrt,hypot,sin,cos,abs,floor,round}=Math
const {smoothstep,clamp}=T.MathUtils
const V=(...xyz)=>new T.Vector3(...xyz),mat=()=>new T.Matrix4()
const decoder=new GLTFLoader().register(parser=>{
 parser.json.materials=parser.json.materials.map(({name})=>({name}))
 return {name:'GeometryOnly'}
})
export const loader={async loadAsync(path){
 const data=readFileSync(path.replace(/^\/gow-pipeline-dusk\//,''))
 return decoder.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
}}

// Convert the embedded base colour from sRGB before sampling the skin.
export async function pigment(path,filter=/^(MAT_Skin_Head|MAT_Eye_Cornea|Vanguard )/){
 const buf=readFileSync(path),n=buf.readUInt32LE(12)
 const json=JSON.parse(buf.toString('utf8',20,20+n))
 const samplers=new Map()
 for(const m of json.materials){
  if(!filter.test(m.name)||!m.pbrMetallicRoughness?.baseColorTexture)continue
  const p=m.pbrMetallicRoughness,texture=json.textures[p.baseColorTexture.index]
  const view=json.bufferViews[json.images[texture.source].bufferView]
  const begin=28+n+(view.byteOffset||0)
  const img=await loadImage(buf.subarray(begin,begin+view.byteLength))
  const {width:w,height:h}=img,ctx=createCanvas(w,h).getContext('2d')
  ctx.drawImage(img,0,0)
  const {data}=ctx.getImageData(0,0,w,h)
  const lin=Array.from({length:256},(_,i)=>i<11?i/3294.6:((i/255+.055)/1.055)**2.4)
  const [r,g,b]=p.baseColorFactor||[1,1,1]
  samplers.set(m.name,(i,uv,col)=>{
   const u=uv.getX(i),v=uv.getY(i)
   const k=4*(floor(w*(u-floor(u)))+w*floor(h*(v-floor(v))))
   col.set(lin[data[k]]*r,lin[data[k+1]]*g,lin[data[k+2]]*b)
  })
 }
 return samplers
}

export async function workshop(){
const prince='assets/Abhimanyu.glb',portrait=(await loader.loadAsync(prince)).scene
let face
const features=[]
portrait.traverse(o=>{
 if(!o.isMesh)return
 const tag=o.userData.portraitPiece
 if(tag==='face')face=o
 else if(tag==='brows'||tag==='eye'||tag==='oral'||tag==='cavity')features.push(o)
})
const file=readFileSync('assets/Akasha/Visibility.bin')
const base=4+file.readUInt32LE()
const ambient=JSON.parse(file.toString('utf8',4,base))

const inks=new Map([...await pigment(prince),...await pigment('assets/Enemies/Vanguard-Einherjar.glb')])

function head(rig,id,j=id<3?id:id+2){
 const socket=placement(j)
 rig.node('Head').add(socket)
 const mask=new T.Mesh(sculpt(face,j),face.material)
 mask.position.set(-.002,.085,-.009)
 mask.name='Veteran'
 mask.userData.piece='face'
 socket.add(mask)
 for(const src of features){
  const part=new T.Mesh(src.geometry,src.material)
  part.userData.piece=src.userData.portraitPiece
  part.name='Veteran • '+part.userData.piece
  part.position.copy(src.position);part.quaternion.copy(src.quaternion);part.scale.copy(src.scale)
  socket.add(part)
 }
}
const bell=(v,w)=>exp(-v*v/(w*w))
function stubble(p,n,id,out){
 const x=abs(p.x-.002)*1000,y=1570.71-p.y*1e3
 const grain=.86+.29*sin(x*10+y*5.8)
 const front=smoothstep(p.z,.036,.074)
 const jaw=smoothstep(y+max(0,x-16)*1.11,68,82)*smoothstep(y,28,69)*front
 const lip=bell(y-48-.015*x*x,5.79)*(1-smoothstep(x,20,31))*front
 const brow=bell(y+18+(x-34)*.23,5.3)*smoothstep(x,8,17)*(1-smoothstep(x,42,50))*front
 const beard=max(jaw*(id===3?.36:1),lip)
 out.multiplyScalar(max(.029,1-.952*max(beard,brow)*grain))
 if(id===1)out.addScalar(max(0,grain-.89)*jaw*.119)
 const length=[.008,.021,.011,.002,.014][id]
 p.addScaledVector(n,beard*grain*length*.47)
 p.y-=jaw*length*.78
}
const blue=V(.02,.023,.036),oxide=V(.048,.026,.018)
function colorSample(o,id){
 const g=o.geometry,a=g.attributes,kind=o.userData.piece
 const name=o.material.name,sample=inks.get(name)
 const ref=ambient[pieceKey(g)],start=ref==null?-1:base+ref
 const c=V(),m=new T.Vector4()
 return (k,p,n,attr)=>{
  c.set(.048,.028,.013);m.set(0,0,0,0)
  if(a.color)c.fromBufferAttribute(a.color,k)
  if(sample)sample(k,a.uv,c)
  if(a.finishPaint)m.fromBufferAttribute(a.finishPaint,k)
  const luma=c.x*.24+c.y*.67+c.z*.09
  if(kind==='face'){
    stubble(p,n,id,c)
    c.multiply(V(.72,.65,.588));m.w=1
  }else if(kind==='brows')c.set(.007,.004,.002)
  else if(kind==='eye')c.multiplyScalar(.48)
  else if(kind==='cavity'||kind==='oral')c.set(.021,.006,.004)
  else if(name==='Vanguard Arms and hands'){
    c.set(.217,.103,.058).multiplyScalar(clamp(sqrt(luma/.019),.31,1.48));m.w=1
  }else if(name==='Vanguard Legs and boots'){
    c.copy(blue).lerp(oxide,1-smoothstep(p.y,.244,.45)).multiplyScalar(clamp(sqrt(luma/.00102),.29,2.4))
  }else if(name.startsWith('Vanguard ')){
    c.set(.075,.039,.023).multiplyScalar(clamp(sqrt(luma/.00073),.23,2.7))
  }else if(o.name.startsWith('Archer_')){
    // Preserve the old bowman's winding and hand weights. Identify gold
    // and flesh separately so weathering doesn't turn the skin into metal.
    let r=c.x,g=c.y,b=c.z
    if(g>b*1.54&&g>.12){m.y=.87;c.multiplyScalar(1.06)}
    else if(b>r*1.47&&b<.17){m.x=.611;c.multiplyScalar(.777)}
    else if(r>.107&&g>.027&&r>1.41*g&&p.y>1.01&&p.y<1.59){m.w=1;c.multiplyScalar(.743)}
    else if(r>2.86*g&&p.y>.45){m.z=1;c.multiply(V(1.21,.77,.73))}
  }else if(o.name==='Reed')m.x=a.aQuill.getZ(k)===1?.89:0
  const r=start+3*k
  const ao=start<0?1:.259+.38*file[r]/255+.361*(file[r+1]/255)**1.68
  const ridge=start<0?0:file[r+2]/255
  const wear=1+ridge*(m.x+m.y)*.4
  const j=k*8
  attr[j]=sqrt(clamp(c.x*wear,0,1));attr[j+1]=sqrt(clamp(c.y*wear,0,1));attr[j+2]=sqrt(clamp(c.z*wear,0,1))
  attr[j+3]=ao;attr[j+4]=m.x;attr[j+5]=m.y;attr[j+6]=m.z;attr[j+7]=m.w
 }
}

return {head,colorSample,inks}
}

// Skin in the displayed, posed frame. This puts the reduction error in
// metres even across equipment with independent rest transforms. Use
// the strongest two joints after collapsing curled fingers to the wrist.
export function parts(f,id,palette,colorSample){
 const ids=new Map(),list=[]
 const wrist=new Map()
 if(f.bone)for(const side of ['Left','Right']){
  const o=f.bone('JO'+side+'Wrist1')
  o.traverse(b=>{if(b!==o&&!b.name.startsWith('Kaurava_')&&!b.name.includes('Lance'))wrist.set(b,o)})
 }
 function row(b){
  if(wrist.has(b))b=wrist.get(b)
  if(!ids.has(b)){
   ids.set(b,palette.length)
   palette.push({o:b,rest:b.matrixWorld.clone().invert()})
  }
  return ids.get(b)
 }
 f.group.traverseVisible(o=>{
  if(!o.isMesh||o.layers.mask===0)return
  const g=o.geometry,{position:p,normal:n,skinWeight:w,skinIndex:j}=g.attributes
  if(!p?.count||!g.drawRange.count)return
  const N=p.count,raw=g.index?.array||Uint32Array.from({length:N},(_,i)=>i)
  const {start,count}=g.drawRange
  const index=Uint32Array.from(raw.subarray(start,start+count))
  if(!index.length)return
  const pos=new Float32Array(N*3),norm=new Float32Array(N*3)
  const surface=new Float32Array(N*8),link=new Uint8Array(N*4)
  const skin=o.isSkinnedMesh?o.skeleton:null
  let joint
  if(!skin){
   joint=o.userData.piece?o.parent.parent:o.name.startsWith('Brocade')?f.bone('joPelvis1'):
    o.name==='Forged pike'?f.node('LanceGrip'):o.name==='Reed'?f.node('Arrow'):o
  }
  const rigid=joint?row(joint):null
  const transforms=skin?.bones.map((b,i)=>mat().multiplyMatrices(b.matrixWorld,skin.boneInverses[i]).multiply(o.bindMatrix))
  const paint=colorSample(o,id)
  const a=V(),b=V(),out=V(),up=V(),temp=V()
  for(let i=0;i<N;i++){
    a.fromBufferAttribute(p,i)
    b.fromBufferAttribute(n,i).normalize()
    paint(i,a,b,surface)
    let u=0,v=0,A=0,B=0
    if(!skin){
      out.copy(a).applyMatrix4(o.matrixWorld)
      up.copy(b).transformDirection(o.matrixWorld)
      A=rigid;B=A;u=1
    }else{
      out.setScalar(0);up.setScalar(0)
      for(let k=0;k<4;k++){
       const weight=w.getComponent(i,k)
       if(!weight)continue
       const slot=j.getComponent(i,k)
       const matrix=transforms[slot],key=row(skin.bones[slot])
       out.addScaledVector(temp.copy(a).applyMatrix4(matrix),weight)
       up.addScaledVector(temp.copy(b).transformDirection(matrix),weight)
       if(A===key&&u)u+=weight
       else if(B===key&&v)v+=weight
       else if(weight>u){B=A;v=u;A=key;u=weight}
       else if(weight>v){B=key;v=weight}
      }
    }
    out.toArray(pos,i*3)
    up.normalize().toArray(norm,i*3)
    if(v<.032){B=A;v=0}
    assert(u+v>0&&A<256&&B<256,'Invalid joints on '+o.name)
    link.set([A,B,round(v*255/(u+v)),a.y>1.76&&g.attributes.finishFrame?.getW(i)===18?round(255*smoothstep(a.y,1.76,1.96)):0],i*4)
  }
  assert(pos.every(Number.isFinite)&&norm.every(Number.isFinite)&&surface.every(Number.isFinite),o.name+' has invalid samples')
  // An isolated normal at a reduced point can seed a NaN in a whole
  // roughness level of the lighting probe. Borrow an incident face.
  for(let k=0;k<index.length;k+=3){
   for(let j=0;j<3;j++){
    const i=index[k+j]
    if(up.fromArray(norm,i*3).lengthSq()>.1)continue
    out.fromArray(pos,i*3)
    a.fromArray(pos,index[k+(j+1)%3]*3).sub(out)
    b.fromArray(pos,index[k+(j+2)%3]*3).sub(out)
    up.crossVectors(a,b).normalize().toArray(norm,i*3)
   }
  }
  list.push({name:o.name,pos,norm,surface,link,index,pattern:g.attributes.finishFrame,rest:g.attributes.position})
 })
 return list
}

export function reduce(parts,lod,sections,budget,settings={}){
 let offset=0
 const sizes=[],tri=[],p=[],n=[],j=[],c=[],m=[],local=[],relief=[]
 for(const {name,pos,norm,surface,link,index,pattern,rest} of parts){
   const target=(budget[name]||[15000,4633])[lod]
   if(!target)continue
   // reorderMesh rewrites the given index stream in place, including
   // parts below the reduction threshold. Each level starts independently.
   let small=index.slice()
   if(target*3<index.length){
    const count=pos.length/3
    const attributes=new Float32Array(count*9)
    const factor=name.startsWith('Veteran')?.49:1
    for(let i=0;i<count;i++){
     const k=i*9
     attributes[k]=norm[i*3];attributes[k+1]=norm[i*3+1];attributes[k+2]=norm[i*3+2]
     for(let m=0;m<6;m++)attributes[k+3+m]=surface[i*8+m]
    }
    const weights=[.0016,.0016,.0016,.0062,.0076,.0054,.0017,.0013,.0019].map(w=>w*factor)
    const [smaller]=simplify.simplifyWithAttributes(index,pos,3,attributes,9,weights,null,target*3,
     settings.error??(lod?.071:.023),[...(name.startsWith('Brocade')||settings.preserve?.includes(name)?[]:['Prune']),'Permissive','ErrorAbsolute','RegularizeLight'])
    small=smaller
   }
   if(!small.length&&settings.allowDrop)continue
   assert(small.length,'Mesh reduction removed '+name)
   const [remap,unique]=encoder.reorderMesh(small,true,true)
   const rev=new Uint32Array(unique)
   remap.forEach((i,k)=>{if(i!==0xffffffff)rev[i]=k})
   for(const k of rev){
     p.push(pos[k*3],pos[k*3+1],pos[k*3+2])
     for(let i=0;i<3;i++){
       const v=rest.getComponent(k,i)
       relief.push(T.DataUtils.toHalfFloat(v))
       local.push(T.DataUtils.toHalfFloat(pattern?.getComponent(k,i)??v))
     }
     local.push(T.DataUtils.toHalfFloat(pattern?.getW(k)??0))
     for(let i=0;i<3;i++)n.push(round(norm[k*3+i]*32767))
     for(let i=0;i<4;i++){
       j.push(link[k*4+i]);c.push(round(surface[k*8+i]*255));m.push(round(surface[k*8+i+4]*255))
     }
   }
   for(const k of small)tri.push(k+offset)
   offset+=unique
   sections.push({name,start:offset-unique,n:unique,faces:small.length/3})
   sizes.push(name+' '+small.length/3)
 }
 if(process.env.VERBOSE)console.log(sizes.join(' | '))
 assert(p.every(Number.isFinite)&&n.every(Number.isFinite)&&c.every(Number.isFinite))
 assert(tri.every(k=>k>=0&&k<p.length/3))
 return {points:Float32Array.from(p),unit:Int16Array.from(n),link:Uint8Array.from(j),
   color:Uint8Array.from(c),paint:Uint8Array.from(m),local:Uint16Array.from(local),rest:Uint16Array.from(relief),
   tris:(offset<65536?Uint16Array:Uint32Array).from(tri)}
}

export function archive(){
const entries=[],blocks=[]
let bytes=0
function store(a){
 const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength)
 const pad=(4-(b.length&3))&3
 blocks.push(b,Buffer.alloc(pad))
 const start=bytes
 bytes+=b.length+pad
 return [start,a.length,a.constructor.name]
}
function packageLibrary(){
 const headJSON=Buffer.from(JSON.stringify(entries))
 const offset=(headJSON.length+7)&~3
 const header=Buffer.alloc(offset,32)
 header.writeUInt32LE(offset)
 headJSON.copy(header,4)
 return Buffer.concat([header,...blocks])
}
return {entries,store,packageLibrary}
}
