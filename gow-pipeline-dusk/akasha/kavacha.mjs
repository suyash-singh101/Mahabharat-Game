// The prince's breastplate. The plates are formed over one torso section,
// then rolled, inlaid and riveted before the suit is fitted to the spine.
// Dimensions are in millimetres in the armour bind pose, forward is -Z.
import {buildSteps,finishSteps} from './loading.mjs'
import {indexedNormals} from './cloth-grid.mjs'
import * as T from 'three'
import {shoes} from './shoes.mjs'
import {cuffs} from './cuffs.mjs'
import {tunira} from './tunira.mjs'
import {girth} from './physique.mjs'
import {Forge,metals as metal,TAU} from '../champions-forge.mjs'
const {PI,abs,sin,cos,pow,sqrt,max,min,exp,atan2,hypot}=Math
const {smoothstep,lerp,clamp}=T.MathUtils
const curve=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i))
const paint=(hex,alloy=.85,gilding=0)=>({color:new T.Color(hex),mask:[Math.round(alloy*255),Math.round(gilding*255),0,0]})
const bronze=paint(0x946a3f,.83,.33),brass=paint(0xc59451,.912,.75),gilt=paint(0xffc465,.961,1)
const high=paint(0xfbe1a3,.968,1),inlay=paint(0x684520,.73,.4)
const recess=paint(0x28201b,.55)
const oxide=paint(0x4c4042,.78),body=paint(0x82756b,.833,.18),velvet=paint(0x402115,.067)
const dark=paint(0x352a24,.28),steel=paint(0x414354,.794),black=paint(0x171921,.69),ruby=paint(0x81221a,.16)
const m=metal

// Remove the old, partial sternum piece and stamped rings. Work on
// connected fittings so there are no open edges across the retained trim.
function unpick(mesh,test){
 const g=mesh.geometry,{position:p}=g.attributes,index=g.index
 const parent=Int32Array.from({length:p.count},(_,i)=>i)
 function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
 for(let i=0;i<index.count;i+=3){
  let a=root(index.getX(i))
  for(let k=1;k<=2;k++)parent[root(index.getX(i+k))]=a
 }
 const bounds=new Map()
 const tmp=new T.Vector3()
 for(let i=0;i<p.count;i++){
  const k=root(i)
  if(!bounds.has(k))bounds.set(k,new T.Box3())
  bounds.get(k).expandByPoint(tmp.fromBufferAttribute(p,i).multiplyScalar(1000))
 }
 const removed=new Set()
 for(const [k,b] of bounds)if(test(b.min,b.max))removed.add(k)
 if(removed.size)g.setIndex(Array.from(index.array).filter(i=>!removed.has(root(i))))
 if(!g.index.count)mesh.visible=false
}

// width, front and rear distances measured from the spine at each corslet
// section. Keep enough room for the indigo quilt and the Mail beneath it.
const profiles=[
 [1000,241,188,162],[1112,225,188,163],[1170,220,190,163],
 [1250,224,196,159],[1360,240,204,163],[1435,249,195,173],
 [1490,248,180,176],[1540,241,157,169],[1600,229,121,155],[1680,199,84,115]
]
const cols=[1,2,3]
function dims(y){
 const n=profiles.length
 let j=1
 while(j<n-1&&y>profiles[j][0])j++
 const a=profiles[j-1],b=profiles[j],c=profiles[max(j-2,0)],d=profiles[min(j+1,n-1)]
 const span=b[0]-a[0],t=clamp((y-a[0])/span,0,1)
 return cols.map(i=>{
  const h=(b[i]-c[i])*span/(b[0]-c[0]),k=(d[i]-a[i])*span/(d[0]-a[0])
  return lerp(a[i],b[i],t*t*(3.-2.*t))+t*(1-t)*((1-t)*h-t*k)
 })
}
function form(a,y,raise=0){
 const [w,f,b]=dims(y)
 const s=sin(a),c=cos(a)
 const front=smoothstep(c,.02,.6)
 const swell=exp(-(((y-1446)*.011)**2))*(1+3.3*sin(a*3)**2)
 const line=7.2*exp(-22.*abs(s))*smoothstep(y,1192,1360)
 const x=(w+raise)*s
 const z=(b-f)*.5-((b+f)*.5+raise)*c-front*(line+swell)
 return [x,y,z]
}
function base(a){
 return 1275+69*abs(sin(a))**1.4+18*(1-cos(a))
}
function throat(a){
 const s=abs(sin(a)),c=cos(a)
 const rise=smoothstep(s,.065,.665),arm=smoothstep(s,.66,1.017)
 return 1547+24*(1-c)+66*rise-226*arm
}
const rim=a=>throat(a)-base(a)
function at(a,t,d=0){
 const y=lerp(base(a),throat(a),t)
 return form(a,y,d+11.+4.2*cos(PI*t))
}
function plate(shell){
 shell.grid(160,32,(i,j,u,t)=>{
  const a=TAU*u
  const dist=(1-t)*rim(a),foot=t*rim(a)
  const p=at(a,t,2*sin(PI*t)+1.6*cos(2*a)*sin(PI*t))
  const mat=dist<17||foot<17?bronze:body
  return [p,mat,.77+.22*sin(PI*t)+.11*cos(a*5)]
 },true,true)
 // Rolled bead, tendon line and dark padded inner return along both openings.
 for(const top of [false,true]){
  const seam=(a,y=0,d=0)=>at(a,top?1-y/rim(a):y/rim(a),d)
  shell.grid(160,7,(i,j,u,t)=>{
   const a=TAU*u
   return [seam(a,3*t,-20*t),t<.28?brass:t<.48?recess:velvet,.91-.4*t]
  },true,top)
  for(const [edge,width,coat,z] of [[0,5.35,brass,0],[2,1.71,gilt,4.1],[8,1.14,recess,1],[19.5,1.61,gilt,1.82],[23,1.28,inlay,2.36]]){
   shell.tube(curve(214,u=>[...seam(u*TAU,edge,z),width]),coat,width,7)
  }
  // A double row of hand-punched lozenge and seed motifs.
  for(let j=0;j<68;j++){
   const a=TAU*(j+.5)/68
   if(rim(a)<64)continue
   const pos=seam(a,13.6,2.16)
   shell.bead(pos,2.28,2.28,2.28,j%4===0?high:gilt,7)
   for(const s of [-1,1]){
    shell.tube(curve(5,t=>{
     const arg=a+TAU/68*(t-.5)
     return [...seam(arg,13.6+s*4.34*sin(t*PI),2.13),.96]
    }),j%3?brass:gilt,1.,4)
   }
  }
 }
 // Articulated courses. Each overlaps the pivot of the following strip.
 const line=(a,r)=>lerp(base(a),1122+12*sin(a)**2,r/3)
 for(let k=1;k<=3;k++){
  const rimPoint=(a,z,off=0)=>form(a,line(a,k)+z,13.2+off-9*smoothstep(z,0,48))
  shell.grid(144,13,(i,j,u,t)=>{
   const a=TAU*u,z=t*(line(a,k-1)-line(a,k)+12)
   const mat=j===0?inlay:j<3?bronze:k===3?oxide:body
   return [rimPoint(a,z),mat,1.07-.32*t]
  },true,true)
  shell.grid(144,4,(i,j,u,t)=>[rimPoint(u*TAU,t*2,-t*11),j<2?bronze:recess,.9-.56*t],true)
  for(const [z,w,c] of [[0,3.35,brass],[4,1.59,gilt],[12,1.13,inlay],[15,.93,brass]]){
   shell.tube(curve(158,t=>[...rimPoint(t*TAU,z,1),w]),c,w,6)
  }
  for(let j=0;j<26;j++){
   const a=TAU*(j+(k%2)*.5)/26
   const p=rimPoint(a,24,1.1)
   shell.bead(p,5.1,5.1,5.1,oxide,8)
   shell.bead(rimPoint(a,24,2.3),3.96,3.96,3.96,gilt,8)
   if(k===3||rim(a)<64)continue
   for(const s of [-1,1]){
    shell.tube(curve(6,t=>{
     const arg=a+s*(.022+.066*t)
     return [...rimPoint(arg,22+4.5*t+3.15*sin(t*PI),1.13),.82+1.22*sin(PI*t)**2]
    }),brass,.84,5)
   }
  }
 }
}


// Eight spokes and a chased flower at the heart of the wheel. Sink a dark
// annulus into the disc so its silhouette holds up in the long shot.
function wheel(g){
 const a0=.212,y0=1458
 function medal(x,y,h){
  const a=a0+x/237
  // Match the fitted plate's horizontal scale so the wheel stays round.
  return form(a,y0+y*girth,h+19.+.025*x)
 }
 function radial(a,r,h){return medal(r*cos(a),r*sin(a),h)}
 g.grid(92,9,(i,j,u)=>{
  const [r,h,c]=[[.1,4,oxide],[19,5,oxide],[38,4,black],[45,5,black],[50,7,bronze],
    [57,7,bronze],[60,5,inlay],[66,3,dark],[67,-9,oxide]][j]
  return [radial(u*TAU,r,h),c]
 },true)
 for(const [r,w,d,c] of [[64,2,3,gilt],[58,3.5,7,brass],[51,2,8,high],[47,1.47,6,brass],
   [18.26,2.3,9,gilt],[12,3,12,brass],[9,1.1,15,high]]){
  g.tube(curve(74,u=>[...radial(u*TAU,r,d),w]),c,w,8)
 }
 for(let k=0;k<8;k++){
  const a=k*TAU/8+.112
  const stick=[[12,9,8,gilt],[21,10,6.3,gilt],[25,10,5.9,bronze],[28,10,4,gilt],
   [36,10,3.73,gilt],[40,10,6,brass],[45,9,5.5,high],[51,9,5.1,brass]]
  g.tube(stick.map(([r,h,w,c])=>[...radial(a,r,h),w,w*.91,c]),brass,5,9)
  g.tube(curve(10,t=>[...radial(a+PI/8,18+t*18,6.1),.93+1.8*sin(t*PI)**2]),
   brass,1.3,6)
 }
 g.bead(medal(0,0,14.9),9.84,9.84,7.2,ruby,24)
 for(let k=0;k<32;k++)g.bead(radial((k+.5)*TAU/32,54.5,8.5),1.81,1.81,1.81,high,6)
}

function chased(g){
 // Lotus sprays spring from the lower lip. The stems follow the compound
 // curvature of the plate. Alternate the long and short leaves.
 for(const side of [0,PI])for(const sign of [-1,1]){
  function point(x,y,d=3){
   const a=side+sign*x
   return at(a,y/rim(a),d)
  }
  for(let j=0;j<5;j++){
   const start=j*.222,scale=.79+.21*sin(1.717*j+.33)
   const amp=min(rim(start+side)-57,66+56*sin(.87*j+.84))*scale
   const center=start+.12
   // A gold stem with a terminal curl and a pair of embossed leaves.
   g.tube(curve(26,t=>{
    const x=start+.112*t+.076*sin(t*3.95)
    const y=27.+amp*t
    return [...point(x,y),1.46-.71*t]
   }),brass,1.2,5)
   const snout=center+.076*sin(3.95)-.008
   g.tube(curve(21,t=>{
    const r=(1.-t*.89)
    const a=t*PI*1.74
    return [...point(snout+.042*(1-cos(a)*r),27+amp+9*sin(a)*r),.85+t*.37]
   }),gilt,1.24,5)
   for(const s of [-1,1]){
    const area=.31+(s===-1?.2:0)
    const x0=start+.112*area+.076*sin(area*3.95),y0=27+amp*area
    const w=.75+scale*.26
    g.grid(5,12,(i,row,u,t)=>{
     const across=2*u-1
     const x=x0+s*t*.101+sin(t*PI)*(.033*s+across*.0185*w)
     const y=y0+t*32-s*across*sin(t*PI)*3.24
     const depth=2.46+(1-abs(across))*1.96*sin(t*PI)
     return [point(x,y,depth),s===1?brass:gilt,.85+.43*(1-abs(across))]
    },false,sign<0)
   }
   const drop=point(center+.068,32,4)
   g.bead(drop,3.64,3.64,3.64,j%2===0?brass:gilt,7)
  }
  // Three rolled fastenings on each return.
  for(let j=0;j<3;j++){
   const a=side+sign*1.235,t=.23+j*.261
   g.bead(at(a,t,3),7.46,7.46,7.46,inlay,9)
   g.bead(at(a,t,7),5.02,5.02,5.02,brass,9)
  }
 }
}

// The abdominal lames articulate with the lumbar joints. The upper piece
// and the full wheel stay together on the main thoracic joint.
function fit(g,body){
 const lookup=n=>body.skeleton.bones.findIndex(b=>b.name===n)
 const joints=['joPelvis1','JOBack1','JOBack2','JOBack3'].map(lookup)
 if(joints.some(i=>i<0))throw Error('Incomplete armour binding')
 const {skinIndex:j,skinWeight:w,position:p}=g.attributes
 for(let i=0;i<p.count;i++){
  const h=p.getY(i)*1000
  const a=smoothstep(h,1031,1188),b=smoothstep(h,1125,1324),c=smoothstep(h,1212,1448)
  j.setXYZW(i,...joints)
  w.setXYZW(i,1-a,a*(1-b),a*b*(1-c),a*b*c)
 }
}

// Place the old, tailored silk over the convex shell. Preserve the thickness
// of its piping rather than projecting every point onto the same surface.
function overcloth(o){
 const g=o.geometry,{position:p,skinWeight:skin,skinIndex:ids}=g.attributes
 const lookup=n=>o.skeleton.bones.findIndex(b=>b.name===n)
 const spine=lookup('JOBack2'),thorax=lookup('JOBack3')
 for(let i=0;i<p.count;i++){
  let x=p.getX(i)*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000
  const west=smoothstep(abs(z),.6,90),front=z<0
  const fall=smoothstep(y,1210,1343)*(1.-smoothstep(y,1510,1636))
  if(front){
   y-=57.*fall*west
   x-=28.*fall*west
  }
  const reach=max(smoothstep(x,40,176),1.-smoothstep(y,1411,1599))
  const [w,f,b]=dims(y)
  const cz=(b-f)*.5,rz=(f+b)*.5
  const r=hypot(x/w,(z-cz)/rz)
  const orbit=atan2(x/w,(cz-z)/rz)
  const shoulder=front?1.-smoothstep(y,1434,1608):1.-smoothstep(y,1389,1592)
  const room=front?25:22
  const depth=room+clamp((r-1.117)*93.,-4.,22.)
  const target=form(orbit,y,max(24,depth))
  const fitAmount=clamp(.64*reach+.36*shoulder,0,1)
  x=lerp(x,target[0],fitAmount);z=lerp(z,target[2],fitAmount)
  const relaxed=smoothstep(y,1399,1552)*(1.-smoothstep(x,-.14,50))
  const load=skin.getZ(i)*relaxed,arm=skin.getW(i)*relaxed
  const balance=(1-load-arm)*(1.-smoothstep(y,1212,1448))
  ids.setX(i,thorax);ids.setY(i,spine)
  skin.setXYZW(i,1.-balance-load-arm,balance,load,arm)
  p.setXYZ(i,x*.001,y*.001,z*.001)
 }
 indexedNormals(g)
}

export const kavacha=model=>finishSteps(suit(model))
export const dressPrince=model=>buildSteps(suit(model))
function* suit(model){
 const source=model.getObjectByName('Indigo_quilt')
 if(!source?.skeleton||!model.getObjectByName('JOBack3'))return
 tunira(model)
 yield
 const g=new Forge(source)
 g.bind('JOBack3')
 const skins=[]
 model.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)})
 for(const o of skins){
   yield
   // The mesh under the mail includes a second pair of bare deltoids
   // which otherwise break the shoulder line as soon as he lifts a sword.
   if(o.name==='heroa00_0_part230_1')o.visible=false
   if(o.name==='Regalia_hide'){
    unpick(o,(lo,hi)=>lo.y>1200&&hi.y<1360&&(lo.x>510||hi.x<-510))
   }
   if(o.name==='Regalia_riveted_mail'){
    // The inner sleeveless liner repeats the bare torso geometry. Keep
    // the continuous chain shirt and the actual sleeves at the armholes.
    unpick(o,(lo,hi)=>lo.x>-320&&hi.x<320&&hi.y>1570&&hi.x-lo.x<354)
    const p=o.geometry.attributes.position
    for(let i=0;i<p.count;i++){
     const inner=(1-smoothstep(abs(p.getX(i)),.134,.193))*smoothstep(p.getY(i),1.416,1.531)
     const z=p.getZ(i)
     if(z<0)p.setZ(i,z+.051*inner)
    }
   }
   if(o.name==='Regalia_tempered_steel'||o.name==='Regalia_gold_damascene'){
    unpick(o,(lo,hi)=>hi.x<237&&lo.x>-237&&lo.y>(o.name.includes('gold')?1155:1120)&&hi.y<1417)
   }
   if(/^Kavacha_•_(kesari_silk|zari)$/.test(o.name))overcloth(o)
 }
 yield
 plate(g);yield
 wheel(g);yield
 chased(g);yield
 const material=new T.MeshStandardMaterial({name:'MAT_Metal_Lotus cuirass',roughness:.427,metalness:.86,
  side:T.DoubleSide,vertexColors:true})
 const wear=material.userData.battleWear={value:0}
 material.onBeforeCompile=s=>{
  s.uniforms.battleWear=wear
  const v='varying vec2 gradeMetal; varying vec3 platePoint; uniform float battleWear;\n'
  s.vertexShader=v+'attribute vec4 finishPaint;\n'+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n gradeMetal=finishPaint.xy; platePoint=position;')
  s.fragmentShader=v+s.fragmentShader.replace('#include <lights_physical_fragment>',`
    metalnessFactor=gradeMetal.x;
    roughnessFactor+=.085*(1.-gradeMetal.x)-.07*gradeMetal.y;
    if(battleWear>0.){
      // Directional scrapes stay in the plate's rest frame through skinning.
      vec3 u=platePoint*1000.;
      float grain=sin(dot(u,vec3(.47,.81,-.31)))*sin(dot(u,vec3(.25,.24,.92)));
      float soot=smoothstep(-.58,.86,sin(u.y*.061+.33*sin(u.x*.29))+sin(.042*u.x-.072*u.z)+grain*.61);
      float score=abs(fract((u.y-.56*u.x+.35*u.z+.6*grain)/57.)-.5);
      float scuff=(1.-smoothstep(.008,.054,score))*soot;
      float wear=battleWear*(.25+.75*soot);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.25,.21),wear);
      diffuseColor.rgb+=battleWear*scuff*vec3(.49,.396,.297);
      roughnessFactor+=.228*wear-.18*scuff*battleWear;
      metalnessFactor*=1.-.35*wear;
    }
    #include <lights_physical_fragment>
  `)
 }
 const name='Hastinapura • chasing and plates'
 g.attach(source.parent,{skeleton:source.skeleton,bindMatrix:source.bindMatrix,material},name).set(false,false)
 const mesh=source.parent.getObjectByName(name)
 yield
 fit(mesh.geometry,source)
 yield
 cuffs(source,material)
 yield
 shoes(model)
}
