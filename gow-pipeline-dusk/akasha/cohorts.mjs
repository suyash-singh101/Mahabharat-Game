// Each soldier stays at one address on the plain. The colour, mirror and
// shutter views independently gather visible addresses into size classes.
// Poses and the material response are shared with the duel's front ranks.
import * as T from 'three'
import {salvo} from './salvo.mjs'
const {cos,sin,round,floor,sqrt,hypot,min,max}=Math
const clamp=(v,a,b)=>min(b,max(v,a))
const fract=v=>v-floor(v)
const cuts=[.00436,.00981,.01827,.03441,.06914]
const grade=[0,2,3,4,5,6]
export function printedSkin(table,source,time,companySkin){
 const {e}=table
 const mat=new T.MeshStandardMaterial({name:e.mounted?'Yutha • outer companies':'Kuru • campaign dress',side:T.DoubleSide})
 if(e.mounted)mat.defines={...mat.defines,GAJA:1}
 mat.customProgramCacheKey=()=>'cohort-print-v1'
 mat.onBeforeCompile=s=>{
  s.uniforms.uPoseAtlas={value:e.poses}
  s.uniforms.uChargeTime=time
  s.uniforms.uInks={value:source.userData.print}
  const vary='varying mat3 vJoints;varying vec4 vPage;varying float vSole;\n'
  s.vertexShader=companySkin+vary+'uniform float uChargeTime; attribute vec2 aPage;\n'+s.vertexShader
    .replace('#include <beginnormal_vertex>',`
     mat3x4 stance=rankMatrix(uChargeTime);
     vPage=vec4(aPage,aCompany.zw);
     vSole=position.y;
     mat3 basis=mat3(instanceMatrix);
     #ifdef GAJA
     basis*=mat3(incline(vec3(1.,0.,0.)),incline(vec3(0.,1.,0.)),incline(vec3(0.,0.,1.)));
     #endif
     vJoints=normalMatrix*(basis*inversesqrt(dot(basis[0],basis[0])))*transpose(mat3(stance));
     vec3 objectNormal=normalize(normal*mat3(stance));
     #ifdef GAJA
       objectNormal=incline(objectNormal);
     #endif
    `)
    .replace('#include <begin_vertex>','vec3 transformed=rankPosition(stance,uChargeTime);')
  s.fragmentShader=vary+'uniform highp sampler2DArray uInks;\n'+s.fragmentShader
   .replace('#include <color_fragment>',`
    vec4 ink=texture(uInks,vec3(vPage.xy,0.));
    vec4 enamel=texture(uInks,vec3(vPage.xy,1.));
    vec3 dyed=ink.rgb*ink.rgb;
    float silk=max(0.,2.*enamel.a-1.);
    float face=max(0.,1.-2.*enamel.a);
    float metal=ink.a;
    float gold=metal*smoothstep(.072,.29,dyed.r-dyed.b);
    float warm=vPage.z,seed=vPage.w;
    vec3 shift=mix(vec3(.71,.81,.97),vec3(1.25,.733,.362),smoothstep(.32,.96,warm));
    vec3 livery=mix(vec3(.043,.054,.106),vec3(.229,.018,.013),smoothstep(.23,.51,seed));
    livery=mix(livery,vec3(.318,.079,.008),smoothstep(.88,.97,seed));
    float lac=smoothstep(.083,.17,dyed.r)*(1.-smoothstep(.15,.37,dyed.g));
    dyed*=mix(vec3(1.),shift,(metal-gold)*.73);
    dyed*=1.+(seed-.55)*.61*gold;
    dyed=mix(dyed,livery*(.12+.86*sqrt(max(.0,dyed.r*4.))),silk*lac*.937);
    dyed*=1.+face*(warm-.35)*.74;
    #ifdef GAJA
    float dust=(1.-smoothstep(.014,.56,vSole))*.238;
    dyed*=vec3(.96,.979,1.022);
    #else
    float dust=(1.-smoothstep(.02,.36,vSole))*.103;
    #endif
    diffuseColor.rgb*=mix(dyed*(.932-.14*gold),vec3(.14,.067,.032),dust);
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 raw=2.*enamel.rgb-1.;
    float norm2=dot(raw,raw);
    vec3 apparel=vJoints*raw;
    vec3 toward=normalize(vViewPosition);
    vec3 outward=dot(apparel,toward)>=0.?apparel:-apparel;
    normal=normalize(mix(normal,outward,.943*smoothstep(.021,.71,norm2))+.0001*toward);
   `)
   .replace('#include <lights_physical_fragment>',`
    // Variance in the filtered surface normal broadens the reflected disc.
    float variance=.18*saturate(1.-norm2);
    float finish=mix(.734,.397,metal)-.082*face;
    roughnessFactor=clamp(sqrt(finish*finish+variance),.33,.917);
    metalnessFactor=.838*metal;
    #include <lights_physical_fragment>
   `)
 }
 return mat
}

function timing(p,e){
 const {ring,row,unit,file,x,z}=p
 const seed=fract(9824.15713*sin(196.231*x-21.13*z))
 const dye=fract(3543.731*cos(751.741*unit+39.13*ring))
 const finish=fract(723.191*sin(37.37*z+21.19*x))
 const call=fract(88.034*cos(3.14159*unit+.51*ring))
 // The officer starts the signal. A small delay per file, a slower reply
 // from the rear, then independent breathing and changes of guard.
 if(e.launch){
   const period=8.342+.22*finish+.26*call
   const rate=e.frameCount/period
   const wave=5.71+.391*ring+.267*row+file*.044+call*1.343+.239*seed
   return [rate,e.launch.release-rate*wave,.21+.79*finish,.487+seed*.371]
 }
 const lag=(file*.063+.166*row)+.93*seed
 const rate=e.frameCount/(9.56+.947*finish+.381*call)
 const u=(2.65+.42*e.id)/(2*Math.PI)+.183*ring+call-.71
 return [rate,e.frameCount*u-rate*lag,.71*finish+.29*dye,.56*seed+.44*dye]
}

function slope(p,soil){
 const {size,yaw,x,z}=p
 const c=.252*cos(yaw)*size,s=.252*sin(yaw)*size
 const ax=clamp((soil(x+c,z-s)-soil(x-c,z+s))/(size*.504),-.31,.31)
 const az=clamp((soil(x+s,z+c)-soil(x-s,z-c))/(size*.504),-.31,.31)
 return [ax,az,-.008]
}

export function cohorts(host,slices,tables,time,shader,resources,soil,formation){
 const ranks=[[],[],[],[],[]],order=[]
 // Keep whole companies near each other, with spearmen shielding the
 // outer flanks. The red entrance formation is densest at the cut in the
 // seven turns and opens up in staggered files towards its edges.
 for(const groups of slices)for(const list of groups)for(const p of list){
   const a=Math.atan2(p.x,-p.z)-.301
   const angle=Math.atan2(sin(a),cos(a))
   const r=fract(sin(p.ring*41.27+p.unit*12.08)*875.341)
   const f=fract(cos(p.row*13.17+p.unit*62.+p.file*6.09)*379.66)
   const screen=p.row===0&&Math.abs(angle)>.33?.71:.0
   order.push({p,angle,f,key:Math.abs(angle)+.63*r+.24*f+screen})
 }
 order.sort((a,b)=>a.key-b.key)
 for(let i=0;i<order.length;i++){
   const {p,f,angle}=order[i]
   if(i<10000){
     p.yaw=Math.PI-.301-angle*.66+.37*(f-.5)
     ranks[3+(p.file+p.unit+p.ring+p.row)%2].push(p)
   }else{
     const key=fract(77.31*cos(p.x*42.871-p.z*19.47))
     const id=(p.file+p.row+p.unit+floor(2.63*key))%3
     ranks[id].push(p)
   }
 }
 const flocks=[]
 for(let id=0;id<ranks.length;id++){
  const table=tables[id],e=table.e,copies=ranks[id]
  const total=copies.length
  const orders=new Float32Array(total*4),slopes=new Float32Array(total*3)
  // On foot the shield line hides the backs of the companies. The
  // first two turns keep a staggered second row. The next two need
  // only a silhouette. Beyond them the standards and volleys still
  // rise above the haze. Keep original instance IDs for road changes.
  const arena=[]
  for(const [i,p] of copies.entries()){
    if(p.ring<4&&p.row<(p.ring<2?2:1))arena.push(i)
    p.size*=e.launch?1.013:1.037
    p.y=soil(p.x,p.z)
    p.color=undefined
    orders.set(timing(p,e),i*4)
    slopes.set(slope(p,soil),i*3)
  }
  const rows=[]
  for(const [i,level] of grade.entries()){
    const source=e.geometry[level]
    const row=new T.BufferGeometry()
    for(const [name,a] of Object.entries(source.attributes))row.setAttribute(name,a)
    row.setIndex(source.index)
    row.boundingSphere=new T.Sphere(new T.Vector3(0,1.21,.21),2.38)
    const root=level===5
    row.setAttribute('aCompany',new T.InstancedBufferAttribute(root?orders:new Float32Array(orders.length),4))
    row.setAttribute('aBank',new T.InstancedBufferAttribute(root?slopes:new Float32Array(slopes.length),3))
    if(source.userData.print)resources.textures.add(source.userData.print)
    const mat=level===0?table.standard:printedSkin(table,source,time,shader)
    // Let the front ranks use this same atlas, palette and surface
    // when a fighter is too small to resolve the chased armour.
    if(level===2){table.field.geometry=source;table.field.material=mat}
    let draw
    if(root){
     formation(host,'Lances • '+id+' / column',row,mat,copies,false)
     draw=host.children.at(-1)
    }else{
     draw=new T.InstancedMesh(row,mat,total)
     draw.name='Kuru • file '+id+' / '+level
     draw.visible=false;draw.count=0
     host.add(draw)
    }
    draw.customDepthMaterial=table.depth
    draw.receiveShadow=true
    draw.frustumCulled=false
    draw.userData.tier=level
    if(i<2)draw.userData.closeRanks=e.poses
    rows.push(draw)
  }
  const source=rows[4]
  for(const o of rows)o.boundingSphere=source.boundingSphere.clone()
  source.userData.envelope=1.76
  source.userData.collect=()=>column(source,rows,null,arena)
  if(e.launch)flocks.push(salvo(source,e,time))
 }
 return flocks
}


function packCohort(src,dst,ids,n,size){
 if(size===16){
  for(let i=0,b=0;i<n;i++,b+=16){
   const a=ids[i]*16
   dst[b]=src[a];dst[b+1]=src[a+1];dst[b+2]=src[a+2];dst[b+3]=src[a+3]
   dst[b+4]=src[a+4];dst[b+5]=src[a+5];dst[b+6]=src[a+6];dst[b+7]=src[a+7]
   dst[b+8]=src[a+8];dst[b+9]=src[a+9];dst[b+10]=src[a+10];dst[b+11]=src[a+11]
   dst[b+12]=src[a+12];dst[b+13]=src[a+13];dst[b+14]=src[a+14];dst[b+15]=src[a+15]
  }
 }else if(size===4){
  for(let i=0,b=0;i<n;i++,b+=4){
   const a=ids[i]*4
   dst[b]=src[a];dst[b+1]=src[a+1];dst[b+2]=src[a+2];dst[b+3]=src[a+3]
  }
 }else if(size===3){
  for(let i=0,b=0;i<n;i++,b+=3){
   const a=ids[i]*3
   dst[b]=src[a];dst[b+1]=src[a+1];dst[b+2]=src[a+2]
  }
 }else{
  for(let i=0,b=0;i<n;i++){
   const a=ids[i]*size
   for(let q=0;q<size;q++)dst[b++]=src[a+q]
  }
 }
}

export function column(source,rows,support=null,arena=null){
 const centre=support?.centre??1.27,bound=support?.radius??2.309,steps=support?.cuts??cuts
 const c0=steps[0]*steps[0],c1=steps[1]*steps[1],c2=steps[2]*steps[2],c3=steps[3]*steps[3],c4=steps[4]*steps[4]
 const total=source.count
 const keys=source.geometry.attributes.aTread
  ?[null,'aCompany','aBank','aTread']
  :[null,'aCompany','aBank']
 const selectAttrs=o=>keys.map(k=>k===null?o.instanceMatrix:o.geometry.attributes[k])
 const input=selectAttrs(source)
 const matrix=input[0].array
 const records=input.map(attr=>attr.array)
 const sizes=input.map(attr=>attr.itemSize)
 const makeSlot=(mesh,reuseOwn)=>keys.map((k,j)=>{
  if(reuseOwn){
   const attr=k===null?mesh.instanceMatrix:mesh.geometry.attributes[k]
   attr.setUsage(T.DynamicDrawUsage)
   return attr
  }
  const src=input[j]
  const attr=new T.InstancedBufferAttribute(new src.array.constructor(src.array.length),src.itemSize,src.normalized)
  attr.name=src.name
  attr.gpuType=src.gpuType
  attr.setUsage(T.DynamicDrawUsage)
  return attr
 })
 const bindAttrs=(mesh,attrs)=>{
  const ga=mesh.geometry.attributes
  for(let j=0;j<keys.length;j++){
   const k=keys[j]
   if(k===null)mesh.instanceMatrix=attrs[j]
   else ga[k]=attrs[j]
  }
 }
 const batches=rows.map(mesh=>{
  const slot0Attrs=makeSlot(mesh,mesh!==source)
  const slot1Attrs=makeSlot(mesh,false)
  const slots=[
   {attrs:slot0Attrs,arrays:slot0Attrs.map(a=>a.array),lastIds:new Uint32Array(total),lastKept:-1,baseVersions:new Int32Array(input.length).fill(-1)},
   {attrs:slot1Attrs,arrays:slot1Attrs.map(a=>a.array),lastIds:new Uint32Array(total),lastKept:-1,baseVersions:new Int32Array(input.length).fill(-1)},
  ]
  return {mesh,slots,ids:new Uint32Array(total),n:0,enabled:false}
 })
 const primaryPlanes=new Float32Array(30)
 const primaryVersions=new Int32Array(input.length).fill(-1)
 let primaryEyeX=NaN,primaryEyeY=NaN,primaryEyeZ=NaN,primaryScale=NaN,primaryFixed=undefined
 let primaryValid=false,primaryArena=false
 let active=false
 function samePrimary(planes,eye,scale,fixed){
  if(!primaryValid||eye.x!==primaryEyeX||eye.y!==primaryEyeY||eye.z!==primaryEyeZ||scale!==primaryScale||fixed!==primaryFixed)return false
  for(let j=0;j<input.length;j++)if(input[j].version!==primaryVersions[j])return false
  for(let j=0;j<30;j++)if(planes[j]!==primaryPlanes[j])return false
  return true
 }
 function select(planes,shadow,layers,eye,pitch,options,unit){
  if(!source.visible)return
  active=true
  let any=false
  for(let bIdx=0;bIdx<batches.length;bIdx++){
   const b=batches[bIdx]
   b.n=0
   b.enabled=b.mesh.layers.test(layers)
   if(b.enabled)any=true
  }
  if(!any)return
  const mainLayer=layers.isEnabled(0)
  const scale=unit*((support?options.herdError:options.rankError)??1)*(shadow||!mainLayer?1.:1.16)
  const fixed=support?options.herdLevel:options.rankLevel
  const reduced=!!(arena&&options.innerArena&&fixed==null)
  // The motion pass on layer 8 uses the exact same jittered camera and tier
  // scale as the main pass; reuse the already-packed slot-0 GPU buffers directly.
  if(!mainLayer&&reduced===primaryArena&&samePrimary(planes,eye,scale,fixed)){
   for(let bIdx=0;bIdx<batches.length;bIdx++){
    const b=batches[bIdx],slot=b.slots[0],n=b.enabled&&slot.lastKept>0?slot.lastKept:0
    b.mesh.count=n
    b.mesh.visible=n>0
    if(n)bindAttrs(b.mesh,slot.attrs)
   }
   return
  }
  const slotIdx=shadow&&mainLayer?0:1
  const p0=planes[0],p1=planes[1],p2=planes[2],p3=planes[3]
  const p5=planes[5],p6=planes[6],p7=planes[7],p8=planes[8]
  const p10=planes[10],p11=planes[11],p12=planes[12],p13=planes[13]
  const p15=planes[15],p16=planes[16],p17=planes[17],p18=planes[18]
  const p20=planes[20],p21=planes[21],p22=planes[22],p23=planes[23]
  const p25=planes[25],p26=planes[26],p27=planes[27],p28=planes[28]
  const ex=eye.x,ey=eye.y,ez=eye.z
  const scaleSq=scale*scale
  const hasFixed=fixed!=null
  const fixedIdx=hasFixed?clamp(round(fixed),0,5):0
  // The poses are expressed in world metres. Use the torso for projected
  // size and a separate full swept lance sphere for conservative clipping.
  const count=reduced?arena.length:total
  for(let j=0;j<count;j++){
   const i=reduced?arena[j]:j,k=i*16
   const s5=matrix[k+5],size=s5<0?-s5:s5
   const x=matrix[k+12],y=matrix[k+13]+size*centre,z=matrix[k+14],r=bound*size
   if(y<-22.)continue
   if(p0*x+p1*y+p2*z+p3+r<0)continue
   if(p5*x+p6*y+p7*z+p8+r<0)continue
   if(p10*x+p11*y+p12*z+p13+r<0)continue
   if(p15*x+p16*y+p17*z+p18+r<0)continue
   if(p20*x+p21*y+p22*z+p23+r<0)continue
   if(p25*x+p26*y+p27*z+p28+r<0)continue
   let k0=fixedIdx
   if(!hasFixed){
    const dx=x-ex,dy=y-ey,dz=z-ez
    const q=scaleSq*(dx*dx+dy*dy+dz*dz)/(size*size)
    k0=q<=c0?0:q<=c1?1:q<=c2?2:q<=c3?3:q<=c4?4:5
   }
   const b=batches[k0]
   if(b.enabled)b.ids[b.n++]=i
  }
  if(slotIdx===0){
   primaryArena=reduced
   primaryPlanes.set(planes)
   primaryEyeX=ex;primaryEyeY=ey;primaryEyeZ=ez;primaryScale=scale;primaryFixed=fixed
   for(let j=0;j<input.length;j++)primaryVersions[j]=input[j].version
   primaryValid=true
  }
  for(let bIdx=0;bIdx<batches.length;bIdx++){
   const {mesh,n,slots,ids}=batches[bIdx]
   const slot=slots[slotIdx]
   mesh.count=n
   mesh.visible=n>0
   if(!n){
    slot.lastKept=0
    continue
   }
   let same=n===slot.lastKept
   if(same){
    const bv=slot.baseVersions
    for(let j=0;j<input.length;j++){
     if(input[j].version!==bv[j]){same=false;break}
    }
   }
   if(same){
    const prev=slot.lastIds
    for(let i=0;i<n;i++){
     if(ids[i]!==prev[i]){same=false;break}
    }
   }
   bindAttrs(mesh,slot.attrs)
   if(same)continue
   slot.lastIds.set(ids.subarray(0,n))
   slot.lastKept=n
   for(let j=0;j<records.length;j++){
    slot.baseVersions[j]=input[j].version
    packCohort(records[j],slot.arrays[j],ids,n,sizes[j])
    const attr=slot.attrs[j]
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,n*sizes[j])
    attr.needsUpdate=true
   }
  }
 }
 function restore(){
  if(!active)return
  active=false
  for(let i=0;i<rows.length;i++){
   const mesh=rows[i]
   mesh.visible=mesh===source
   mesh.count=mesh===source?total:0
  }
  bindAttrs(source,input)
 }
 return {select,restore}
}

