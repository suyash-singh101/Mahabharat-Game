// Bake the additive fields once against the live, fitted geometry. Offset
// buffers belong to this instance. The source geometry, rig and authored shape
// deltas remain shared and read-only. Shadows see the same deformed positions.
import {BufferAttribute,BufferGeometry,DataTexture,DynamicDrawUsage,FloatType,RGBAFormat} from 'three'
import {positions} from './filament-data.mjs'
import {dentition} from './dentition.mjs'
import {pads,contactSolve} from './contact.mjs'
import {transmission} from './tissue.mjs'
import {sculpt} from './anatomy.mjs'
import {clamp} from './math.mjs'

const {abs,sqrt,sign}=Math
const cache=new WeakMap()
const gpuBeardCache=new WeakMap()
const skinCsrCache=new WeakMap()
const gpuFieldTextures=new Set()
const required=new Set(['face','brows','eyebrows','contact','cilia','lashes','beard','oral'])

function buildSkinCsr(source,bank){
 let perBank=skinCsrCache.get(source)
 if(!perBank){perBank=new WeakMap();skinCsrCache.set(source,perBank)}
 let csr=perBank.get(bank)
 if(csr)return csr
 const vCount=source.attributes.position.count
 const deg=new Uint16Array(vCount)
 let total=0
 for(let k=0;k<bank.length;k++){
   const ids=bank[k].ids
   for(let j=0;j<ids.length;j++){deg[ids[j]]++;total++}
 }
 let activeCount=0
 for(let v=0;v<vCount;v++)if(deg[v])activeCount++
 const vIdx=new Uint32Array(activeCount)
 const vOff=new Uint32Array(activeCount+1)
 const vSlot=new Int32Array(vCount).fill(-1)
 let acc=0
 for(let v=0,m=0;v<vCount;v++){
   const d=deg[v]
   if(!d)continue
   vSlot[v]=m
   vIdx[m]=v*3
   vOff[m]=acc
   acc+=d
   m++
 }
 vOff[activeCount]=acc
 const cursor=vOff.slice(0,activeCount)
 const tBank=new Uint16Array(total)
 const tData=new Float32Array(total*6)
 for(let k=0;k<bank.length;k++){
   const {ids,xyz,norm}=bank[k]
   for(let j=0,j3=0;j<ids.length;j++,j3+=3){
     const m=vSlot[ids[j]]
     const t=cursor[m]++
     tBank[t]=k
     const o=t*6
     tData[o]=xyz[j3];tData[o+1]=xyz[j3+1];tData[o+2]=xyz[j3+2]
     if(norm){tData[o+3]=norm[j3];tData[o+4]=norm[j3+1];tData[o+5]=norm[j3+2]}
   }
 }
 csr={activeCount,vIdx,vOff,tBank,tData}
 perBank.set(bank,csr)
 return csr
}

export function refreshFieldTextures(){
 for(const t of gpuFieldTextures)t.needsUpdate=true
}

function buildBeardGpu(source,bank){
 let entry=gpuBeardCache.get(source)
 if(entry)return entry
 const follicle=source.attributes.follicle
 let maxFol=-1
 for(let i=0;i<follicle.count;i++){
   const f=Math.round(follicle.getX(i))
   if(f>maxFol)maxFol=f
 }
 const nFol=maxFol+1
 const buckets=Array.from({length:nFol},()=>[])
 for(let bIdx=0;bIdx<bank.length;bIdx++){
   const {ids,xyz}=bank[bIdx]
   for(let k=0,j=0;k<ids.length;k++,j+=3){
     const f=Math.round(follicle.getX(ids[k]))
     buckets[f].push(xyz[j],xyz[j+1],xyz[j+2],bIdx)
   }
 }
 let totalSlots=0,maxSlots=1
 for(let f=0;f<nFol;f++){
   const c=buckets[f].length>>2
   totalSlots+=c
   if(c>maxSlots)maxSlots=c
 }
 const spanRows=Math.max(1,Math.ceil(nFol/1024))
 const spanData=new Float32Array(spanRows*1024*4)
 const deltaRows=Math.max(1,Math.ceil(Math.max(1,totalSlots)/1024))
 const deltaData=new Float32Array(deltaRows*1024*4)
 let cursor=0
 for(let f=0;f<nFol;f++){
   const list=buckets[f],c=list.length>>2
   spanData[f*4]=cursor
   spanData[f*4+1]=c
   if(c){
     deltaData.set(list,cursor*4)
     cursor+=c
   }
 }
 const spanTex=new DataTexture(spanData,1024,spanRows,RGBAFormat,FloatType)
 spanTex.needsUpdate=true
 const deltaTex=new DataTexture(deltaData,1024,deltaRows,RGBAFormat,FloatType)
 deltaTex.needsUpdate=true
 gpuFieldTextures.add(spanTex)
 gpuFieldTextures.add(deltaTex)
 entry={spanTex,deltaTex,maxSlots,numWeights:Math.max(1,bank.length)}
 gpuBeardCache.set(source,entry)
 return entry
}

function bindBeardGpu(obj,source,bank){
 const gpu=buildBeardGpu(source,bank)
 const origMat=obj.material
 const mat=origMat.clone()
 const weights=new Float32Array(gpu.numWeights)
 mat.uniforms={
   ...origMat.uniforms,
   shape:{value:obj.morphTargetInfluences},
   height:{value:origMat.uniforms?.height?.value??1080},
   flFieldSpan:{value:gpu.spanTex},
   flFieldDelta:{value:gpu.deltaTex},
   flFieldW:{value:weights},
 }
 mat.defines={...(origMat.defines||{}),FL_MAX_SLOTS:gpu.maxSlots,FL_NUM_WEIGHTS:gpu.numWeights}
 const anchor='vec4 p=modelViewMatrix*vec4(transformed,1.);'
 if(mat.vertexShader.includes(anchor)){
   mat.vertexShader=`uniform highp sampler2D flFieldSpan,flFieldDelta;\nuniform float flFieldW[FL_NUM_WEIGHTS];\n`+
     mat.vertexShader.replace(anchor,`{
     int flId=int(follicle+.5);
     vec2 flSp=texelFetch(flFieldSpan,ivec2(flId&1023,flId>>10),0).xy;
     int flS=int(flSp.x+.5),flC=int(flSp.y+.5);
     for(int flK=0;flK<FL_MAX_SLOTS;flK++){
      if(flK>=flC)break;
      int flIx=flS+flK;
      vec4 flD=texelFetch(flFieldDelta,ivec2(flIx&1023,flIx>>10),0);
      float flW=flFieldW[int(flD.w+.5)];
      if(flW!=0.)transformed+=flD.xyz*flW;
     }
    }
    `+anchor)
 }
 const origOnBefore=origMat.onBeforeRender
 mat.onBeforeRender=(renderer,scene,camera,geo,o)=>{
   mat.uniforms.shape.value=o?.morphTargetInfluences??obj.morphTargetInfluences
   mat.uniforms.height.value=renderer.getRenderTarget()?.height??renderer.domElement.height
   mat.uniformsNeedUpdate=true
 }
 const keys=bank.map(b=>b.key)
 function pose(controls){
   if(obj.material!==mat)obj.material=mat
   for(let k=0;k<bank.length;k++)weights[k]=controls[bank[k].key]||0
 }
 function restore(){if(obj.material===mat)obj.material=origMat}
 function dispose(){restore();mat.dispose()}
 return {pose,restore,dispose,keys,gpu:true,mutated:false}
}

// First variation of the area vector of every triangle. For edges u,v and
// displacements du,dv, d(u × v) = du × v + u × dv. Project onto the tangent
// plane of the authored vertex normal so that a constant offset causes no
// shading change. UV seam and pore normals remain the artist's own.
function frame(p,N,index){
 const area=new Float32Array(p.length/3)
 const accum=new Float32Array(p.length)
 const delta=new Float32Array(p.length)
 for(let j=0;j<index.length;j+=3){
   const a=index[j]*3,b=index[j+1]*3,c=index[j+2]*3
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const i=p[c]-p[a],k=p[c+1]-p[a+1],l=p[c+2]-p[a+2]
   const nx=y*l-z*k,ny=z*i-x*l,nz=x*k-y*i
   const w=sqrt(nx*nx+ny*ny+nz*nz)
   area[a/3]+=w;area[b/3]+=w;area[c/3]+=w
 }
 return (indices,d)=>{
   delta.fill(0)
   accum.fill(0)
   for(let j=0;j<indices.length;j++){
     const a=indices[j]*3,b=j*3
     delta[a]=d[b];delta[a+1]=d[b+1];delta[a+2]=d[b+2]
   }
   for(let j=0;j<index.length;j+=3){
     const a=index[j]*3,b=index[j+1]*3,c=index[j+2]*3
     const x=delta[b]-delta[a],y=delta[b+1]-delta[a+1],z=delta[b+2]-delta[a+2]
     const i=delta[c]-delta[a],k=delta[c+1]-delta[a+1],l=delta[c+2]-delta[a+2]
     if(x===0&&y===0&&z===0&&i===0&&k===0&&l===0)continue
     const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2]
     const r=p[c]-p[a],s=p[c+1]-p[a+1],t=p[c+2]-p[a+2]
     const nx=y*t-z*s+v*l-w*k,ny=z*r-x*t+w*i-u*l,nz=x*s-y*r+u*k-v*i
     accum[a]+=nx;accum[b]+=nx;accum[c]+=nx
     accum[a+1]+=ny;accum[b+1]+=ny;accum[c+1]+=ny
     accum[a+2]+=nz;accum[b+2]+=nz;accum[c+2]+=nz
   }
   const normal=new Float32Array(d.length)
   for(let j=0;j<indices.length;j++){
     const v=indices[j],a=3*v,r=3*j
     const nx=N[a],ny=N[a+1],nz=N[a+2]
     const x=accum[a],y=accum[a+1],z=accum[a+2],dot=x*nx+y*ny+z*nz
     const dx=x-dot*nx,dy=y-dot*ny,dz=z-dot*nz
     const s=1/Math.max(area[v],sqrt(dx*dx+dy*dy+dz*dz)*1.48,1e-12)
     normal[r]=dx*s;normal[r+1]=dy*s;normal[r+2]=dz*s
   }
   return normal
 }
}

function compile(obj,id){
 const g=obj.geometry,{position:p,normal:n,fibre,follicle}=g.attributes
 const part=obj.userData.portraitPiece==='oral'?(/tongue/i.test(obj.name)?'tongue':'teeth'):obj.userData.portraitPiece
 const native=part==='face'&&obj.isSkinnedMesh&&obj.skeleton.bones.some(b=>b.name==='JoHead1')
 // The combat socket is turned through pi and the armour fit is 108.5%.
 const sy=native?.001085:.001,sx=native?-sy:sy
 // The live portrait can have a socket-local dental fitting. Rotate the
 // placed arch about the same condyle as the surrounding tissue.
 const appliance=part==='teeth'||part==='tongue'?obj.position:null
 const ox=part==='face'?2:0,oy=part==='face'?1570.71:1655.71,oz=part==='face'?9:0
 const py=native?.111765703:0,pz=native?-.010651681:0
 const sourceShapes=positions(obj)
 const morph=k=>sourceShapes?.[obj.morphTargetDictionary?.[k]]
 const cry=morph('Cry'),blink=morph('Blink')
 const beard=part==='beard'
 const follicles=beard?obj.material.uniforms.follicles.value.image.data:null
 const shapeIndex=beard?(obj.material.defines.EXPRESSIONS??obj.material.defines.GROWN):0
 const banks=new Map()
 const data={x:0,y:0,z:0}
 const names=beard?{Blink:0,BrowFurrow:1,Guard:2,Flinch:3,Cry:4,Breath:5,Brace:6,Vigil:7,Squint:8,Release:9,Settle:10}:obj.morphTargetDictionary
 function source(key){
   const i=names?.[key]
   const attr=sourceShapes?.[i]
   if(beard&&i!=null){
     const j=4*(follicle.getX(a)*shapeIndex+i)
     data.x=1000*follicles[j];data.y=-1000*follicles[j+1];data.z=1000*follicles[j+2]
   }else if(attr){
     data.x=attr.getX(a)/sx;data.y=-attr.getY(a)/sy;data.z=attr.getZ(a)/sx
   }else data.x=data.y=data.z=0
   return data
 }
 const point={part,id,source}
 let a=0,end=0
 function emit(key,x,y,z){
   if(abs(x)+abs(y)+abs(z)<.0025)return
   let row=banks.get(key)
   if(!row){row={key,ids:[],xyz:[],ends:[]};banks.set(key,row)}
   row.ids.push(a)
   row.xyz.push(x*sx,-y*sy,z*sx)
   if(fibre)row.ends.push(end)
 }
 for(a=0;a<p.count;a=end){
   end=a+1
   if(fibre)while(end<p.count&&(follicle?follicle.getX(end)===follicle.getX(a):end%2===1||fibre.getW(end)>0))end++
   const x=p.getX(a)/sx-ox,y=oy-(p.getY(a)-py)/sy,z=(p.getZ(a)-pz)/sx-oz
   if(part==='face'&&(z<9||y< -70||y>175))continue
   point.x=x;point.y=y;point.z=z
   point.shout=beard?-1000*follicles[4*(follicle.getX(a)*shapeIndex+4)+1]:cry?-cry.getY(a)/sy:0
   point.blink=blink?-blink.getY(a)/sy:0
   sculpt(point,emit)
   transmission(point,emit)
   if(part==='teeth'&&point.shout>=.01&&appliance){
     const dy=-1000*appliance.y,dz=1000*appliance.z
     emit('placedSin',0,dz,-dy)
     emit('placedCos',0,dy,dz)
   }
   if(part==='face')pads(point,emit)
   if(blink&&abs(point.blink)>.002){
     // A small onset offset between the two eyelids. Preserve the profile
     // already baked into the contact strip and lash roots.
     emit(x<0?'offsetR':'offsetL',blink.getX(a)/sx,point.blink,blink.getZ(a)/sx)
   }
 }
 const normals=part==='face'&&g.index&&n?frame(p.array,n.array,g.index.array):null
 const dense=[]
 for(const row of banks.values()){
   const ids=Uint32Array.from(row.ids),xyz=Float32Array.from(row.xyz)
   dense.push({key:row.key,ids,xyz,norm:normals?.(ids,xyz),ends:fibre?Uint32Array.from(row.ends):null})
 }
 return dense
}

function fields(obj,id){
 const g=obj.geometry
 const slot=obj.userData.portraitPiece
 const k=slot==='brows'||slot==='eyebrows'?id:slot==='oral'?obj.position.toArray().join(','):0
 if(!cache.has(g))cache.set(g,new Map())
 const variants=cache.get(g)
 if(!variants.has(k))variants.set(k,compile(obj,id))
 return variants.get(k)
}

function bufferCopy(src){
 const a=new BufferAttribute(src.array.slice(),src.itemSize,src.normalized)
 a.setUsage(DynamicDrawUsage)
 return a
}
function makeView(src,skin,part,obj){
 const g=new BufferGeometry()
 g.name=src.name+' • performance'
 g.userData.bindPosition=src.attributes.position
 g.index=src.index
 g.attributes={...src.attributes,position:bufferCopy(src.attributes.position)}
 if(skin){
   g.attributes.normal=bufferCopy(src.attributes.normal)
   g.attributes.faceRest=src.attributes.position
 }
 if(part==='cilia'&&src.attributes.fibreAxis){
   g.attributes.fibreAxis=bufferCopy(src.attributes.fibreAxis)
   // Source diameters and opacity can change independently of the
   // geometry. Identify the moving bank by its morph direction.
   const {fibre}=src.attributes,blink=positions(obj)[obj.morphTargetDictionary.Blink]
   const bank=new Float32Array(2*fibre.count)
   let scale=1,density=1
   for(let i=0;i<fibre.count;i++){
     if(fibre.getW(i)<.0001){
       const top=blink.getY(i)<-.00024,v=fibre.getZ(i)
       const diameter=top?.000097+.000019*v:.000057+.000021*v
       scale=diameter/Math.max(.00004,2*Math.abs(fibre.getX(i)))
       density=top?.743+.168*v:.379+.173*v
     }
     bank[i*2]=scale;bank[i*2+1]=density
   }
   g.attributes.lashScale=new BufferAttribute(bank,2)
 }
 if(part==='contact'&&src.attributes.normal)g.attributes.normal=bufferCopy(src.attributes.normal)
 g.morphAttributes=src.morphAttributes
 g.morphTargetsRelative=src.morphTargetsRelative
 g.groups=src.groups
 g.drawRange=src.drawRange
 g.boundingBox=src.boundingBox
 g.boundingSphere=src.boundingSphere
 return g
}
function accumulate(pos,n,b,w){
 if(w>-1e-6&&w<1e-6)return
 const {ids,xyz,norm,ends}=b,len=ids.length
 if(ends){
   for(let k=0,j=0;k<len;k++,j+=3){
     const x=xyz[j]*w,y=xyz[j+1]*w,z=xyz[j+2]*w
     const end=ends[k]*3
     for(let a=ids[k]*3;a<end;a+=3){pos[a]+=x;pos[a+1]+=y;pos[a+2]+=z}
   }
 }else if(norm&&n){
   for(let k=0,j=0;k<len;k++,j+=3){
     const i=ids[k]*3
     pos[i]+=xyz[j]*w;pos[i+1]+=xyz[j+1]*w;pos[i+2]+=xyz[j+2]*w
     n[i]+=norm[j]*w;n[i+1]+=norm[j+1]*w;n[i+2]+=norm[j+2]*w
   }
 }else{
   for(let k=0,j=0;k<len;k++,j+=3){
     const i=ids[k]*3
     pos[i]+=xyz[j]*w;pos[i+1]+=xyz[j+1]*w;pos[i+2]+=xyz[j+2]*w
   }
 }
}

export function bindFields(obj,id,override=null){
 if(!override&&obj.userData.portraitPiece==='oral'){
   const source=obj.geometry
   const regular=bindFields(obj,id,source)
   let smooth,bank
   function pose(p,force,detailed=false){
     if(!detailed){regular.pose(p,force);return}
     if(!smooth){
       bank=dentition(source,!/tongue/i.test(obj.name),obj.morphTargetDictionary.Cry)
       smooth=bindFields(obj,id,bank.mesh)
     }
     smooth.pose(p,force)
   }
   const restore=()=>{regular.restore();smooth?.restore();if(obj.geometry===bank?.mesh)obj.geometry=source}
   return {pose,restore,keys:regular.keys,mutated:/tongue/i.test(obj.name),dispose(){restore();regular.dispose();smooth?.dispose();bank?.release()}}
 }
 if(!required.has(obj.userData.portraitPiece))return null
 const piece=obj.userData.portraitPiece
 const skin=piece==='face'
 const mutated=skin||piece==='cilia'||piece==='contact'||(piece==='oral'&&/tongue/i.test(obj.name))
 const source=override||obj.geometry,rest=source.attributes
 const bank=fields(override?{name:obj.name,position:obj.position,userData:obj.userData,geometry:source,morphTargetDictionary:obj.morphTargetDictionary}:obj,id)
 // Evaluate grown beard field offsets directly in the vertex shader (0 ms CPU, 0 bufferSubData).
 if(piece==='beard'&&obj.material?.isShaderMaterial&&source.attributes.follicle&&bank.length&&
    obj.material.vertexShader?.includes('vec4 p=modelViewMatrix*vec4(transformed,1.);')){
   return bindBeardGpu(obj,source,bank)
 }
 const g=makeView(source,skin,piece,obj)
 const {position,normal}=g.attributes
 const old=new Float32Array(bank.length).fill(NaN)
 const solve=skin?contactSolve(source,obj,obj.isSkinnedMesh&&obj.skeleton.bones.some(b=>b.name==='JoHead1')):null
 const pads=skin?bank.filter(b=>b.key.startsWith('rim')):null
 const csr=skin&&bank.length?buildSkinCsr(source,bank):null
 let lastContact=0
 function pose(controls,force=false){
   if(obj.geometry!==g)obj.geometry=g
   let changed=force
   for(let k=0;k<bank.length;k++){
     const raw=controls[bank[k].key]||0
     const w=skin?Math.fround(raw):Math.round(raw*250)/250
     if(old[k]!==w){changed=true;old[k]=w}
   }
   if(!changed){if(skin)controls.contactLoad=lastContact;return}
   const xyz=position.array,n=skin?normal.array:null
   xyz.set(rest.position.array)
   for(const name of ['fibreAxis','normal']){
     const a=g.attributes[name]
     if(a&&a!==rest[name]&&!skin){a.array.set(rest[name].array);a.needsUpdate=true}
   }
   if(n)n.set(rest.normal.array)
   if(csr&&n){
     const {activeCount,vIdx,vOff,tBank,tData}=csr
     for(let m=0;m<activeCount;m++){
       const i=vIdx[m]
       let px=xyz[i],py=xyz[i+1],pz=xyz[i+2]
       let nx=n[i],ny=n[i+1],nz=n[i+2]
       const end=vOff[m+1]
       for(let t=vOff[m];t<end;t++){
         const w=old[tBank[t]]
         if(w===0)continue
         const o=t*6
         px+=tData[o]*w;py+=tData[o+1]*w;pz+=tData[o+2]*w
         nx+=tData[o+3]*w;ny+=tData[o+4]*w;nz+=tData[o+5]*w
       }
       xyz[i]=px;xyz[i+1]=py;xyz[i+2]=pz
       n[i]=nx;n[i+1]=ny;n[i+2]=nz
     }
   }else{
     for(let k=0;k<bank.length;k++)if(old[k])accumulate(xyz,n,bank[k],old[k])
   }
   if(solve){
     const d=solve(controls,xyz,obj.morphTargetInfluences)
     for(const b of pads){
       const w=d[+b.key.slice(3)]
       if(w)accumulate(xyz,n,b,w)
     }
     lastContact=controls.contactLoad
   }
   position.needsUpdate=true
   if(n)normal.needsUpdate=true
 }
 // Project only the remaining seam error on top of the physical response.
 function seal(p){
   if(!solve)return
   const load=p.contactLoad
   const d=solve(p,position.array,obj.morphTargetInfluences)
   for(const b of pads){
     const w=d[+b.key.slice(3)]
     if(w)accumulate(position.array,normal.array,b,.872*w)
   }
   p.contactLoad=clamp(load+p.contactLoad)
 }
 function restore(){if(obj.geometry===g)obj.geometry=source}
 function dispose(){
   restore()
   // The view never owns the index, static attributes or source deltas.
   // Leave shared GPU buffers resident for their original geometry.
   g.index=null
   g.attributes=skin?{position,normal,...(g.attributes.facePad?{facePad:g.attributes.facePad}:{}),...(g.attributes.faceLid?{faceLid:g.attributes.faceLid}:{}),...(g.attributes.faceStress?{faceStress:g.attributes.faceStress}:{})}:{position,...Object.fromEntries(['normal','fibreAxis','lashScale'].filter(k=>g.attributes[k]!==rest[k]).map(k=>[k,g.attributes[k]]))}
   g.dispose()
 }
 return {pose,seal,restore,dispose,mutated,keys:bank.map(b=>b.key)}
}
