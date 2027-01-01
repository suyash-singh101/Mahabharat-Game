import {gameBytes,volumeSource} from '../delivery/client.mjs'
import {formationStorage} from '../delivery/formations.mjs'
import {yieldTask} from './loading.mjs'
// One matrix palette per outfit, with linear interpolation in time on
// the GPU. Every draw uses the same skinning for opaque, depth and mirror
// passes. Columns are three transposed affine rows. Each row of the atlas
// is a whole pose. Cf. GPU Gems 3, Ch. 2, Animated Crowd Rendering.
import * as T from 'three'
import {yutha} from './yutha.mjs'
import {cohorts} from './cohorts.mjs'
import {footholds} from './bank.mjs'
import {chasing,chasingVaryings} from '../fighter-finish.mjs'
import {metal} from './metal.mjs'
import {broadhead,arrowFinish} from './shara.mjs'

const types={Uint16Array,Float32Array,Uint32Array,Int16Array,Uint8Array}
const v=(...a)=>new T.Vector3(...a)
export async function retinueSource(name='Retinue',formations){
 const url='/gow-pipeline-dusk/assets/Akasha/'+name+'.bin'
 const path=T.DefaultLoadingManager.resolveURL(url)
 if(!formations)return decodeRetinue(await gameBytes(path,true))
 const read=await volumeSource(path)
 const entries=decodeRetinue(await read())
 formations.push(formationStorage(entries,read))
 return entries
}
export function decodeRetinue(data){
 const offset=new DataView(data).getUint32(0,true)
 const entries=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,offset-4)))
 function buffer([start,count,kind]){return new types[kind](data,offset+start,count)}
 for(const e of entries){
  e.poses=new T.DataTexture(buffer(e.atlas),e.bones*3,e.frameCount,T.RGBAFormat,T.HalfFloatType)
  e.poses.name='Phalanx • '+e.id
  e.poses.wrapT=T.RepeatWrapping
  e.poses.magFilter=e.poses.minFilter=T.LinearFilter
  e.poses.needsUpdate=true
  e.geometry=e.levels.map(row=>{
   const attr=(key,size,n=false)=>new T.BufferAttribute(buffer(row[key]),size,n)
   const g=new T.BufferGeometry()
   g.setAttribute('position',attr('points',3))
   g.setAttribute('normal',attr('unit',3,true))
   g.setAttribute('aLink',attr('link',4))
   if(row.maps){
     const {size}=row
     const data=buffer(row.maps)
     const maps=new T.DataArrayTexture(data,size,size,2)
     maps.minFilter=T.LinearMipmapLinearFilter
     maps.magFilter=T.LinearFilter
     maps.generateMipmaps=true
     maps.anisotropy=4
     maps.needsUpdate=true
     g.userData.print=maps
     g.setAttribute('aPage',attr('uv',2,true))
   }else{
     g.setAttribute('aDye',attr('color',4,true))
     g.setAttribute('aAlloy',attr('paint',4,true))
     // The file stores IEEE half floats as raw bits. Reinterpret those
     // bytes for WebGL without walking millions of elements on startup.
     function half(name,size){
       const bits=buffer(row[name])
       if(typeof Float16Array!=='undefined')
         return new T.BufferAttribute(new Float16Array(bits.buffer,bits.byteOffset,bits.length),size)
       const values=new Float32Array(bits.length)
       for(let i=0;i<bits.length;i++)values[i]=T.DataUtils.fromHalfFloat(bits[i])
       return new T.BufferAttribute(values,size)
     }
     g.setAttribute('aRest',half('rest',3))
     g.setAttribute('aPattern',half('local',4))
   }
   g.setIndex(attr('tris',1))
   g.computeBoundingSphere()
   return g
  })
 }
 return entries
}

export const companySkin=/* glsl */`
 uniform highp sampler2D uPoseAtlas;
 attribute vec4 aLink,aCompany;
 attribute vec3 aBank;
 #ifdef GAJA
  attribute vec4 aTread;
  vec3 incline(vec3 p){
    vec2 tilt=aBank.xy;
    float n=inversesqrt(1.+dot(tilt,tilt));
    vec2 axis=-n*tilt;
    float t=dot(axis,p.xz);
    return p+vec3(axis.x*(p.y-t/(1.+n)),p.y*(n-1.)-t,axis.y*(p.y-t/(1.+n)));
  }
 #endif
 mat3x4 rankFrame(float y,float i,float dx){
  return mat3x4(textureLod(uPoseAtlas,vec2((3.*i+0.5)*dx,y),0.),
                textureLod(uPoseAtlas,vec2((3.*i+1.5)*dx,y),0.),
                textureLod(uPoseAtlas,vec2((3.*i+2.5)*dx,y),0.));
 }
 mat3x4 rankSample(float frame){
   vec2 delta=1./vec2(textureSize(uPoseAtlas,0));
   float y=(frame+.5)*delta.y;
   mat3x4 m=rankFrame(y,aLink.x,delta.x);
   if(aLink.z>0.)m+=(rankFrame(y,aLink.y,delta.x)-m)*(aLink.z/255.);
   return m;
 }
 #ifdef ADVANCE
  attribute vec2 aSignal;
  mat3x4 advancePose(float idle,vec2 signal){
    if(signal.y<=0.)return rankSample(idle);
    mat3x4 a=rankSample(signal.x);
    if(signal.y>=1.)return a;
    return a+(rankSample(idle)-a)*(1.-signal.y);
  }
 #endif
 mat3x4 rankMatrix(float t){
  #ifdef ADVANCE
   return advancePose(aCompany.y,aSignal);
  #else
   return rankSample(t*aCompany.x+aCompany.y);
  #endif
 }
 vec3 rankPosition(mat3x4 skin,float t){
   vec3 p=vec4(position,1.)*skin;
   #ifdef GAJA
   float lift=position.z<0.?(position.x<0.?aTread.x:aTread.y):(position.x<0.?aTread.z:aTread.w);
   p=incline(p);
   p.y+=aBank.z+lift*(1.-smoothstep(.12,1.06,position.y));
   #else
   float breeze=t*5.7+aCompany.w*36.+position.z*9.36;
   p+=aLink.w*.000105*vec3(sin(breeze),.39*cos(breeze*1.4),sin(1.27*breeze));
   p.y+=dot(aBank,vec3(p.xz,1.))*(1.-smoothstep(.13,.714,p.y));
   #endif
   return p;
 }
`
const varying=/* glsl */`
 varying vec4 vPlate,vDye;
 varying vec3 vCast;
 varying vec2 vIndividual;
`

export function bind(m,e,time,depth,hammer){
 m.customProgramCacheKey=()=>depth?'retinue:depth':'retinue:chased:'+e.id
 m.onBeforeCompile=shader=>{
  shader.uniforms.uPoseAtlas={value:e.poses}
  shader.uniforms.uChargeTime=time
  const header=companySkin+'uniform float uChargeTime;\n'
  if(depth){
   shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',
    'vec3 transformed=rankPosition(rankMatrix(uChargeTime),uChargeTime);')
   return
  }
  shader.uniforms.uHammer={value:hammer}
  shader.uniforms.uIssue=time.issue??{value:1}
  shader.vertexShader=header+varying+chasingVaryings+'attribute vec3 aRest; attribute vec4 aDye,aAlloy,aPattern;\n'+shader.vertexShader
   .replace('#include <beginnormal_vertex>',`
     mat3x4 stance=rankMatrix(uChargeTime);
     vec3 rawNormal=normal*mat3(stance);
     rawNormal.xz-=rawNormal.y*aBank.xy*(1.-smoothstep(.13,.714,position.y));
     vec3 objectNormal=dot(rawNormal,rawNormal)>.00001?normalize(rawNormal):vec3(0.,1.,0.);
   `)
   .replace('#include <begin_vertex>',`
     vec3 transformed=rankPosition(stance,uChargeTime);
     vPlate=aAlloy;vDye=aDye;
     vCast=position;finishRest=aRest;finishCoord=aPattern;finishMask=aAlloy;
     vIndividual=aCompany.zw;
   `)
  shader.fragmentShader='uniform float uIssue; uniform sampler2D uHammer;\n'+varying+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    {vec3 dyed=vDye.rgb*vDye.rgb;
    float metal=clamp(vPlate.x+vPlate.y,0.,1.);
    float flesh=vPlate.w;
    float cloth=vPlate.z;
    float seed=vIndividual.y;
    float warm=vIndividual.x;
    float lac=smoothstep(.083,.17,dyed.r)*(1.-smoothstep(.15,.37,dyed.g));
    vec3 shift=vec3(.71,.81,.97);
    shift=mix(shift,vec3(1.25,.733,.362),smoothstep(.32,.96,warm));
    vec3 livery=mix(vec3(.043,.054,.106),vec3(.229,.018,.013),smoothstep(.23,.51,seed));
    livery=mix(livery,vec3(.318,.079,.008),smoothstep(.88,.97,seed));
    dyed*=mix(vec3(1.),shift,vPlate.x*.73);
    dyed*=1.+(seed-.55)*.61*vPlate.y;
    dyed=mix(dyed,livery*(.12+.86*sqrt(max(0.,dyed.r*4.))),cloth*lac*.937);
    dyed*=1.+flesh*(warm-.35)*.74;
    vec3 wp=vCast*vec3(27.,49.,41.);
    float shade=sin(wp.x+sin(wp.y))*sin(wp.z-.59*wp.x+cos(wp.y*.77));
    float dust=(1.-smoothstep(.02,.36,vCast.y+.075*shade))*(.09+.061*shade);
    dyed=mix(dyed*(.955+.094*shade),vec3(.14,.067,.032),dust);
    diffuseColor.rgb*=dyed;}
   `)
   .replace('#include <lights_physical_fragment>',`
     {
       vec3 vRest=finishRest;
       float cavity=vDye.a;
       float ridge=.35*smoothstep(.63,.92,cavity);
       ${metal}
       // The front files carry seasoned hide, red lacquer, blackened
       // iron and a few bright household shields. Their convex centres
       // no longer behave like a row of equally polished brass mirrors.
       if(zone==15){
         float lot=fract(vIndividual.y*9.87+vIndividual.x*3.781);
         float rim=length(fLocal.xy);
         float boss=1.-smoothstep(.042,.061,rim);
         float raised=boss+smoothstep(.266,.285,rim);
         float field=1.-clamp(raised*.839,0.,1.);
         float pelt=1.-smoothstep(.592,.698,lot);
         float steel=smoothstep(.645,.668,lot)*(1.-smoothstep(.857,.899,lot));
         vec3 dye=mix(vec3(.062,.023,.014),vec3(.162,.014,.009),smoothstep(.28,.34,lot));
         dye=mix(dye,vec3(.047,.069,.102),1.-smoothstep(.15,.206,lot));
         vec3 scorch=mix(dye,vec3(.11,.127,.146),steel);
         float coat=clamp((pelt+steel)*field*uIssue,0.,1.);
         float detail=dot(diffuseColor.rgb,vec3(.477,.453,.07));
         diffuseColor.rgb=mix(diffuseColor.rgb,scorch*(.38+1.49*sqrt(detail)),coat);
         metalnessFactor=mix(metalnessFactor,mix(.122,.628,steel),coat);
         float age=.56+.44*fract(11.714*vIndividual.x);
         roughnessFactor=min(.81,roughnessFactor+.116*uIssue*age+.137*coat);
       }
     }
     #include <lights_physical_fragment>
   `)
   .replace('#include <opaque_fragment>',`
     outgoingLight*=.207+.833*vDye.a;
     #include <opaque_fragment>
   `)
  chasing(shader,e.id<3?e.id:-1)
 }
 return m
}

const fract=n=>n-Math.floor(n)
const TAU=2*Math.PI
function uniformFor(line){
 const {row,file,flank,index,bow}=line
 const draw=file+row*43+flank*67+index*107
 const seed=fract(Math.sin(draw*259.31+.351)*91451.97)
 if(bow)return 3+(file+row+flank)%2
 return (file+row+flank+index+(seed>.852?1:0))%3
}

// Maintain common timing for each man's bow, the shaft in the string,
// the arrow in flight and its reflected image. Unit speed is frames/s.
export function retinue(library,resources,hammer,plant,elephants=null){
 const time={value:0},missiles=[]
 const tables=library.map(e=>{
  resources.textures.add(e.poses)
  const standard=bind(new T.MeshStandardMaterial({name:'Hastinapura • line',side:T.DoubleSide}),e,time,false,hammer)
  const depth=bind(new T.MeshDepthMaterial(),e,time,true)
  return {e,standard,depth,field:{}}
 })
 async function dress({fresh,formation,soil,index,depth},lines,table){
  for(const [id,{e,standard,depth:shadow,field}] of tables.entries())for(let flank=0;flank<2;flank++){
   const list=lines.filter(a=>a.flank===flank&&uniformFor(a)===id)
   if(!list.length)continue
   const geo=new T.BufferGeometry(),parts=e.geometry[index]
   for(const [k,a] of Object.entries(parts.attributes))geo.setAttribute(k,a)
   geo.setIndex(parts.index)
   const meta=[]
   const copies=list.map(({m,phase,row,file,bow})=>{
     const seed=fract(phase*.541+file*.697+row*.347+flank*.624)
     const hue=fract(phase*2.611+row*.89+index*.664)
     const cycle=bow?28.6+seed*2.44:23.7+7.92*seed
     const frame=bow?
       e.launch.release-((1.53+row*2.08+flank*.873+index*.229+file*.027+seed*.507)*cycle):
       e.frameCount*fract(phase/TAU+seed*.741)
     meta.push(cycle,frame,hue,seed)
     const x=m.x,z=m.z
     const size=(bow?1.025:1.053)*(.48+.52*m.size)
     const yaw=m.yaw+(seed-.5)*.158
     const y=soil(x,z-depth)-(bow?.003:.005)
     if(e.launch)missiles.push({cycle,frame,n:e.frameCount,launch:e.launch,size,x,y,z:z-depth,yaw})
     return {x,y,z,size,yaw}
   })
   geo.setAttribute('aCompany',new T.InstancedBufferAttribute(Float32Array.from(meta),4))
   await yieldTask()
   geo.setAttribute('aBank',new T.InstancedBufferAttribute(footholds(geo,copies,depth,soil,plant),3))
   formation(fresh,'Kuru file • '+id+' / '+flank,geo,standard,copies,index===0)
   const draw=fresh.children.at(-1)
   draw.receiveShadow=true
   draw.customDepthMaterial=shadow
   draw.userData.regiment=e.poses
   // The second bank has five physical rows. Keep the entire nearest
   // bank and all bowmen, so each visible arrow still has a shooter.
   if(index===1&&!e.launch){
     const arena=[]
     for(let i=0;i<list.length;i++)if(list[i].row<2)arena.push(i)
     draw.userData.arenaRows=arena
   }
   draw.userData.fieldDetail=field
   draw.userData.envelope=e.launch?.85:1.47
   if(index===0&&e.geometry[1])draw.userData.lowDetail={geometry:e.geometry[1],distance:10.5}
   draw.boundingSphere.radius+=1.65
   table.push({unit:id<3?'Spearman':'Archer',detail:2-index,variant:id,depth,count:copies.length,triangles:geo.index.count/3})
  }
 }
 function live(root){
   const up=v(0,1,0)
   const material=arrowFinish(new T.MeshStandardMaterial({name:'Flight • vanes',side:T.DoubleSide,vertexColors:true}))
   const flight=new T.InstancedMesh(broadhead(),material,missiles.length)
   const path=new T.InstancedBufferAttribute(new Float32Array(missiles.length*4),4).setUsage(T.DynamicDrawUsage)
   flight.geometry.setAttribute('aFlight',path)
   flight.name='Arrow flight'
   flight.frustumCulled=false
   flight.castShadow=flight.receiveShadow=true
   root.add(flight)
   const obj=new T.Object3D(),vel=v()
   for(const m of missiles){
     const origin=v(m.x,m.y,m.z)
     const d=v(...m.launch.direction).applyAxisAngle(up,m.yaw)
     m.start=v(...m.launch.tip).multiplyScalar(m.size).applyAxisAngle(up,m.yaw).add(origin)
     m.initial=d.multiplyScalar(50+4.21*Math.sin(m.z*12.781+m.x*3.72))
     m.wind=v(-2.87,0,.36)
     m.stop=Math.min(5.26,m.initial.y/5.68)
   }
   return t=>{
    time.value=t
    let k=0
    for(const m of missiles){
     const phase=(t*m.cycle+m.frame-m.launch.release)/m.n
     const age=fract(phase)*m.n/m.cycle
     if(age>m.stop)continue
     const drag=.112
     const integral=(1-Math.exp(-drag*age))/drag
     obj.position.copy(m.start).addScaledVector(m.initial,integral).addScaledVector(m.wind,age-integral)
     obj.position.y-=9.80665*(age-integral)/drag
     vel.copy(m.initial).lerp(m.wind,integral*drag)
     vel.y-=9.80665*integral
     path.setXYZW(k,vel.x,vel.y,vel.z,age)
     obj.quaternion.setFromUnitVectors(up,vel.normalize())
     obj.scale.set(m.size,m.size*1.034,m.size)
     obj.updateMatrix()
     flight.setMatrixAt(k++,obj.matrix)
    }
    flight.count=k
    flight.visible=k>0
    path.needsUpdate=true
    flight.instanceMatrix.needsUpdate=true
   }
 }
 const distant=(root,slices,soil,formation)=>cohorts(root,slices,tables,time,companySkin,resources,soil,formation)
 const mounted=elephants&&((root,beasts,soil,formation)=>yutha(root,beasts,elephants,resources,time,soil,formation,companySkin))
 return {dress,live,distant,mounted}
}
