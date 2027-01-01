// The original and revised formations share all placement decisions.
// Deterministic groups draw instances by weapon, silhouette and range.
import * as T from 'three'
import {flank as course} from './akasha/deployment.mjs'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {infantryGeometry} from './enemy-infantry.mjs'
import {archerGeometry} from './enemy-archer.mjs'
import {elephantGeometry} from './enemy-elephant.mjs'
const {cos,sin,PI}=Math
function spear(){
 const parts=[]
 function ring(a,b,r,s,c,n=9){
  const p=new T.CylinderGeometry(s,r,b-a,n).translate(0,(a+b)*.5,0)
  const tint=new T.Color(c),count=p.attributes.position.count,rgb=new Float32Array(3*count)
  for(let i=0;i<count;i++)tint.toArray(rgb,i*3)
  p.setAttribute('color',new T.BufferAttribute(rgb,3))
  parts.push(p)
 }
 ring(-1.069,1.459,.018,.014,0x774123)
 ring(-1.078,-.988,.020,.020,0x945527)
 ring(-.16,.182,.021,.021,0x39191a)
 for(const t of [-.165,.174,1.14,1.162,1.344,1.40])ring(t,t+.012,.023,.023,0xe3a94c)
 ring(1.198,1.343,.022,.022,0x921e1c)
 ring(1.344,1.424,.023,.023,0x8b5d36)
 ring(1.422,1.49,.028,.053,0xd9b05b,6)
 ring(1.49,1.561,.084,.057,0xbcb5a3,4)
 ring(1.561,1.796,.057,.001,0xd9d9cf,4)
 for(const p of parts.slice(-2))p.scale(1,1,.31)
 return mergeGeometries(parts)
}
export const geometryFor=(kind,d,v=0)=>({Spearman:infantryGeometry,Archer:archerGeometry,Elephant:elephantGeometry,Lance:spear})[kind](d,v)
export function material(kind,time){
 const m=new T.MeshStandardMaterial({name:'Kaurava '+kind,vertexColors:true,roughness:.606,metalness:.148,side:T.DoubleSide})
 const body=kind==='soldiers',animal=kind==='elephants',weapon=kind==='pikes'
 // A single phase per soldier, including the hand and lance. The feet
 // and the lower legs stay planted, even when the camera is next to them.
 const move=body||weapon||animal
 // In the moving foreground the soldiers supply a separate skin/bronze
 // hook in fighter-finish. The two active tuskers retain this one.
 const hide=animal||kind==='fighters'
 const key='kurukshetra-ranks-'+kind
 const vertex=move?`
   float cycle=enemyTime*(1.82+.38*fract(phase*35.47))+phase;
   float shift=.0062*sin(cycle)+.0042*sin(.367*cycle+1.5);
   ${animal?`
    float topMass=smoothstep(.81,2.36,position.y);
    transformed.x+=topMass*shift*2.8;
    transformed.y+=topMass*.008*sin(.76*cycle);
    transformed.x+=sin(cycle*.49)*.09*(1.-smoothstep(.55,1.73,position.y))*smoothstep(1.46,2.12,position.z);
   `: `
    float upper=${weapon?'1.':'smoothstep(.52,1.18,position.y)'};
    transformed.x+=shift*upper;
    transformed.y+=.0041*cos(cycle)*upper;
    transformed.z+=.006*sin(.836*cycle)*upper;
    ${weapon?'transformed.x+=.012*position.y*sin(.85*cycle);':''}
   `}
 `:''
 const header='uniform float enemyTime; attribute float phase; varying vec3 bindPos;\n'
 m.customProgramCacheKey=()=>key
 m.onBeforeCompile=s=>{
  s.uniforms.enemyTime=time
  s.vertexShader=header+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bindPos=position;\n'+vertex)
  s.fragmentShader=`varying vec3 bindPos;
   float patinaHash(vec3 p){
    p=fract(p*vec3(.141,.124,.157));
    p+=dot(p,p.zyx+29.4);
    return fract(p.x*(p.y+p.z));
   }
   float patina(vec3 p){
    vec3 q=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    vec2 u=vec2(0.,1.);
    return mix(mix(mix(patinaHash(q),patinaHash(q+u.yxx),f.x),mix(patinaHash(q+u.xyx),patinaHash(q+u.yyx),f.x),f.y),
    mix(mix(patinaHash(q+u.xxy),patinaHash(q+u.yxy),f.x),mix(patinaHash(q+u.xyy),patinaHash(q+u.yyy),f.x),f.y),f.z)-.5;
   }
   `+s.fragmentShader.replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    vec3 col=diffuseColor.rgb;
    float trim=smoothstep(.064,.234,col.g)*smoothstep(.035,.144,col.r-col.b)*smoothstep(.25,.43,col.g/(col.r+.0001));
    float mail=(1.-smoothstep(.060,.16,col.b))*smoothstep(.003,.031,col.b-col.r);
    float faceSkin=smoothstep(.115,.26,col.r)*(1.-smoothstep(.13,.23,col.g))*smoothstep(.105,.22,col.g/(col.r+.001));
    float steel=smoothstep(.195,.36,col.b)*smoothstep(.19,.44,col.g);
    float metal=max(max(steel,trim),.78*mail);
    float detail=1.-smoothstep(.0013,.005,length(fwidth(bindPos)));
    vec3 thread=bindPos*vec3(1570.,1940.,1360.);
    float grain=sin(thread.x+thread.z)*cos(thread.y-thread.z*.36);
    float plate=sin(thread.z*.147+thread.y*.093)*sin(thread.x*.061+thread.y*.21);
    float oxide=patina(bindPos*38.);
    float pit=patina(bindPos*133.);
    float worn=patina(bindPos*vec3(31.,516.,61.));
    float stipple=patina(bindPos*510.);
    float cut=smoothstep(.22,.36,worn+pit*.19);
    float dent=smoothstep(.16,.34,pit+.39*oxide);
    float clarity=1.-smoothstep(.003,.017,length(fwidth(bindPos)));
    float luma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(vec3(luma),diffuseColor.rgb,.81);
    diffuseColor.rgb*=.948+(1.-.38*faceSkin)*(.39*oxide*clarity+.33*pit*clarity+detail*(grain*.21+plate*.10+.35*stipple)+metal*clarity*(cut*.49-dent*.39));
    roughnessFactor=clamp(roughnessFactor-.297*metal+detail*(.067*grain+.065*plate),.25,.74);
    metalnessFactor=mix(.046,.77,metal);
    roughnessFactor=clamp(roughnessFactor+.087*oxide+.11*pit+.12*stipple*detail-.205*metal*cut*clarity,.213,.83);
    ${hide?`
    // Slate pigment, including the amber near the ear margins. Isolate it
    // in linear vertex colour so ivory, leather and howdah stay distinct.
    float sat=(max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b)))/max(.01,col.r);
    float hideMask=(1.-smoothstep(.36,.54,sat))*smoothstep(.023,.048,col.g)*(1.-smoothstep(.185,.28,col.g));
    float ear=smoothstep(.51,.74,abs(bindPos.x))*smoothstep(.97,1.33,bindPos.z)*smoothstep(1.62,1.97,bindPos.y);
    float trunk=smoothstep(1.98,2.33,bindPos.z)*(1.-smoothstep(.22,.42,abs(bindPos.x)));
    hideMask=max(hideMask,ear*(1.-smoothstep(.61,.75,sat))*smoothstep(.024,.053,col.r));
    vec3 hideP=bindPos;
    float scatter=patina(hideP*4.7);
    float broad=patina(hideP*10.6);
    float flow=patina(hideP*vec3(6.,14.,5.));
    float dry=patina(hideP*vec3(27.,81.,31.)+vec3(.3,flow*.94,.1));
    float footFade=1.-smoothstep(.26,1.43,bindPos.y);
    float powder=1.-smoothstep(.07,.74,bindPos.y+scatter*.30+broad*.27+oxide*.15);
    float pink=smoothstep(.07,.34,.64*dry+.57*broad+pit*.74+scatter*.82)*clamp(.21+ear*1.47+trunk,0.,1.);
    float fadeHide=1.-smoothstep(.006,.026,length(fwidth(hideP)));
    float arc=sin(123.*(hideP.y+.14*hideP.x+.079*hideP.z)+13.*flow+oxide*2.);
    float fold=pow(smoothstep(.05,1.,arc),3.)*fadeHide*(.19+.32*footFade+.60*trunk);
    float cracks=pow(1.-smoothstep(.0,.11,abs(.73*oxide+.17*flow+.29*dry)),2.)*fadeHide;
    vec3 dustTint=vec3(.165,.104,.06)*(1.+scatter*.77+oxide*.32);
    vec3 hideTint=col*vec3(.749,.707,.616);
    hideTint=mix(hideTint,vec3(.237,.111,.069),pink*.61);
    hideTint*=1.+.48*scatter+.32*broad+fadeHide*(.49*dry+.34*oxide+.41*pit-.61*fold-.31*cracks);
    // The underbelly and the inner surfaces of the legs receive less skylight.
    hideTint*=.94-.33*(1.-smoothstep(.18,.68,abs(bindPos.x)))*(1.-smoothstep(.8,1.3,abs(bindPos.z)));
    diffuseColor.rgb=mix(diffuseColor.rgb,hideTint,hideMask);
    diffuseColor.rgb=mix(diffuseColor.rgb,dustTint,.62*powder);
    float skinOrSand=max(hideMask,powder);
    roughnessFactor=mix(roughnessFactor,.845+.097*oxide,skinOrSand);
    metalnessFactor*=1.-skinOrSand;
    metal*=1.-skinOrSand;
    float pore=(.56*dry+.61*oxide-.58*fold-.23*cracks+.3*pit)*fadeHide*hideMask;
    `:''}
  `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 eDx=dFdx(-vViewPosition),eDy=dFdy(-vViewPosition);
    float relief=pit+.48*stipple+.32*grain;
    vec3 dN=eDx*inversesqrt(dot(eDx,eDx)+1e-19)*dFdx(relief)+eDy*inversesqrt(dot(eDy,eDy)+1e-19)*dFdy(relief);
    normal=normalize(normal-.129*(.4+.6*metal)*clarity*dN);
    ${hide?`
    vec3 leatherSlope=normalize(eDx+vec3(1.e-10))*dFdx(pore)+normalize(eDy+vec3(1.e-10))*dFdy(pore);
    normal=normalize(normal-.36*leatherSlope);`:''}
  `).replace('#include <opaque_fragment>',`
    vec3 toSky=mat3(viewMatrix)*normalize(vec3(-.64,.78,.5));
    float skyExposure=clamp(dot(toSky,normal)*.84+.16,0.,1.);
    vec3 highSpot=normalize(toSky+normalize(vViewPosition));
    float sheen=pow(max(0.,dot(highSpot,normal)),mix(12.,49.,metal));
    vec3 skyColor=vec3(.31,.39,.56);
    outgoingLight+=skyColor*diffuseColor.rgb*skyExposure*(.71+.36*faceSkin)${hide?'*(1.-.72*hideMask)':''};
    outgoingLight+=vec3(.87,.955,1.03)*sheen*(.021+${kind==='horizon'?'.16':'.35'}*metal)*(.79+pit*.96)${hide?'*(1.-.80*hideMask)':''};
    #include <opaque_fragment>
  `)
 }
 return m
}
export function buildArmy(company){
 const time={value:0},cache=new Map(),materials=new Map(),views={},sets=[],table=[]
 const pick=(k,d,v)=>{
  const key=[k,d,v].join('-')
  if(!cache.has(key)){
    const geo=geometryFor(k,d,v)
    if(!geo?.isBufferGeometry||!geo.attributes.position||!geo.attributes.color)throw Error('Invalid '+key)
    geo.computeBoundingSphere()
    if(!Number.isFinite(geo.boundingSphere.radius))throw Error(key+' has invalid coordinates')
    cache.set(key,geo)
  }
  return cache.get(key)
 }
 function shot(name,m,depth,delta,range,h,raise=.16){
   const yaw=m.yaw+delta
   const target=[m.x,m.y+m.size*h,m.z-depth]
   const k=Math.max(.94,m.size)*range
   views[name]={target,pos:[target[0]+k*sin(yaw),target[1]+raise,target[2]+k*cos(yaw)]}
 }
 async function populate({old,fresh,index,depth,rows,files,line,weapons,beasts,lance,shadow,formation,soil}){
  sets.push({old,fresh})
  const groups=new Map(),lines=[]
  function reserve(k,d,v,copy,phase){
   const key=[k,d,v].join('-')
   const set=groups.get(key)||{k,d,v,copies:[],phase:[]}
   groups.set(key,set)
   set.copies.push(copy)
   set.phase.push(phase)
  }
  for(let i=0;i<line.length;i++){
   const file=i%files,row=Math.floor(i/files)%rows,flank=Math.floor(i/(files*rows))
   const m={...line[i],y:line[i].y+.033}
   if(index===0&&row===0&&file===2){
    m.z+=.288
    m.yaw=flank?-.25:.19
    m.y=soil(m.x,m.z-depth)-.012
   }
   const mark=course(index,flank?1:-1).wall[i%(files*rows)]
   if(company){
     m.x=mark.x;m.z=mark.z+depth;m.y=soil(mark.x,mark.z)-.007;m.yaw=mark.yaw
   }
   const phase=2*PI*((i*.618033+index*.232)%1)
   const high=index===0&&row===0
   const d=high&&file<6?2:index===0||index===1&&row===0?1:0
   const bow=index<2&&((file===2&&row===0)||(row&&((file+3*row+flank)%5===1))||(file===9&&index===0))
   const variant=d===2?(file+flank)%2:0
   if(high&&file===0&&flank===0){
    shot('spearman',m,depth,.134,2.18,1.165,.074)
    shot('shieldwall',m,depth,-.09,4.85,1.28,.48)
   }
   if(high&&file===2&&flank===0)shot('archer',m,depth,-.555,2.503,1.053,.138)
   if(company)lines.push({m,row:mark.turn,file,flank,index,bow,phase})
   else if(bow)reserve('Archer',d,variant,m,phase)
   else{
    reserve('Spearman',d,variant,m,phase)
    reserve('Lance',index===0?2:0,0,{...weapons[i],y:weapons[i].y+.033},phase)
   }
  }
  await company?.dress({fresh,formation,soil,index,depth},lines,table)
  for(let i=0;i<beasts.length;i++){
   const m={...beasts[i]}
   if(index===1&&i%3===0){
    // Give the lead tuskers a clear pass in front of the second rank.
    m.z=5.68
    m.y=soil(m.x,m.z-depth)-.022
    m.yaw=-Math.sign(m.x)*.51
   }
   if(company&&index===1){
    const spot=course(index,Math.sign(m.x)).elephants[i%3]
    m.x=spot.x;m.z=spot.z+depth;m.yaw=spot.yaw;m.y=soil(spot.x,spot.z)-.022
    m.size=.60+.40*m.size
   }
   reserve('Elephant',index===1?2:1,index===1?i%2:0,m,PI*i*.813+index)
   if(index===1&&i===0)shot('elephant',m,depth,-.44,8.828,2.517,.546)
  }
  for(const [key,{k,d,v,copies,phase}] of groups){
   const source=k==='Lance'&&!d?lance:pick(k,d,v)
   const id=d===0?'horizon':k==='Elephant'?'elephants':k==='Lance'?'pikes':'soldiers'
   if(!materials.has(id))materials.set(id,material(id,time))
   // Per-draw phases have to be different even if vertex/index data is shared.
   const geo=new T.BufferGeometry()
   if(source.index)geo.setIndex(source.index)
   for(const [name,attr] of Object.entries(source.attributes))geo.setAttribute(name,attr)
   geo.setAttribute('phase',new T.InstancedBufferAttribute(Float32Array.from(phase),1))
   formation(fresh,'Kaurava '+key,geo,materials.get(id),copies,shadow)
   table.push({unit:k,detail:d,variant:v,depth,count:copies.length,triangles:(geo.index?.count||geo.attributes.position.count)/3})
  }
 }
 return {populate,views,select(upgraded){
   for(const {old,fresh} of sets){old.visible=!upgraded;fresh.visible=upgraded}
 },tick(t){time.value=t},report:()=>({table,views,revised:sets[0].fresh.visible})}
}



