// Keep the hand socket and the exact authored point. The exterior arc
// carries the sharp edge. Match the distal taper to the measured Indian
// blades, with a little extra width to read across the battlefield.
import * as T from 'three'
import {Forge,metals as m,TAU} from '../champions-forge.mjs'
const V=(...p)=>new T.Vector3(...p)
const {sin,cos}=Math

function hone(src){
 const p=src.attributes.position
 if(p.count!==26*7)throw Error('Unexpected talwar cross section')
 const positions=[],uv=[],faces=[]
 const rows=26
 const profile=[[0,0],[.078,.69],[.096,.832],[.343,2.7],[.57,3.08],[.61,3.23],
   [.632,3.23],[.656,2.54],[.681,2.22],[.715,2.08],[.75,2.25],[.773,2.54],
   [.794,3.12],[.821,3.18],[.845,3.26],[.957,3.29],[.989,3.11],[1,2.994]]
 const section=(i)=>{
   const t=i/(rows-1)
   const center=V(.0201+.031*t+.301*t*t-.06463958*t*t*t,.15+.7798748*t,.0057+.00032594*t)
   const tangent=V(.031+.602*t-.19391874*t*t,.7798748,.00032594).normalize()
   const across=tangent.clone().cross(V(0,0,1)).normalize()
   const norm=across.clone().cross(tangent).normalize()
   const point=Math.min(1,(1-t)*4.92)
   const w=(.0462-.009*t+.004*sin(4.12*t)**2)*Math.sqrt(point)
   const keel=.5-.18*(1-point)
   const edge=center.clone().addScaledVector(across,-w*keel)
   const spine=center.clone().addScaledVector(across,w*(1-keel))
   const taper=i===rows-1?0:1-.44*t-.38*t*t
   if(i===rows-1)spine.addScaledVector(across,.000076)
   return {edge,spine,norm,taper}
 }
 const sections=Array.from({length:rows},(_,i)=>section(i))
 for(const side of [1,-1])for(let i=0;i<rows;i++){
  const {edge,spine,norm,taper}=sections[i]
  for(let j=0;j<profile.length;j++){
   const [u,h]=profile[j]
   const v=edge.clone().lerp(spine,u).addScaledVector(norm,.001*side*h*taper)
   positions.push(...v.toArray());uv.push(u,i/(rows-1))
   if(i&&j){
    const b=positions.length/3-1,a=b-profile.length
    if(side===-1)faces.push(a-1,b,a,a-1,b-1,b)
    else faces.push(a-1,a,b,a-1,b,b-1)
   }
  }
 }
 const stride=profile.length
 // A separate, hard normal for the spine. The keen edge also retains two
 // independent normals instead of averaging into a rounded blue cylinder.
 let first=positions.length/3
 for(let i=0;i<rows;i++){
  for(let j=0;j<2;j++){
   const k=(rows*j+i+1)*stride-1
   positions.push(...positions.slice(k*3,k*3+3));uv.push(1,i/(rows-1))
  }
  const a=first+i*2
  if(i)faces.push(a-2,a-1,a,a,a-1,a+1)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(faces)
 geo.userData.edge=sections.map(s=>s.edge)
 geo.computeVertexNormals()
 return geo
}

// Short koftgari vines surround the unsharpened base. Elide individual
// lines at distance while keeping the wider polished strip on either face.
const polish=/* glsl */`
 {
  vec2 steelUV=vEdge;
  float d=steelUV.x,t=steelUV.y;
  float aa=clamp(fwidth(d),.001,.18);
  float honed=1.-smoothstep(.094-aa,.094+aa,d);
  float channel=1.-smoothstep(.066-aa,.078+aa,abs(d-.714));
  float spine=smoothstep(.953-aa,.977+aa,d);
  float wave=d*16.2+.65*sin(t*49.+d*6.)+.44*cos(t*115.-d*4.)+.63*sin(73.*t+3.6*sin(d*11.));
  float fold=.5+.5*sin(6.283185*wave);
  fold=(fold-.5)*(1.-smoothstep(.15,.7,fwidth(wave)));
  float ground=sin(t*811.+sin(t*251.+d*5.)+d*3.)*(1.-smoothstep(.002,.006,fwidth(t)));
  float line=1.-smoothstep(.006,.009+aa,abs(abs(d-.714)-.113));
  float y=t*10.;
  float stem=min(abs(d-.495+.125*sin(11.*y)), abs(d-.495-.125*sin(11.*y)));
  float leaf=length(vec2((fract(y*1.753+.246)-.5)*.572,d-.495));
  float gold=smoothstep(.014,.03,t)*(1.-smoothstep(.142,.148,t))*
    (1.-smoothstep(.011,.024+aa,min(abs(leaf-.051),stem)));
  gold=max(gold,line*(1.-smoothstep(.65,.81,t)));
  vec3 iron=mix(vec3(.47,.50,.527),vec3(.185,.20,.207),channel);
  iron*=1.+.30*fold+.04*ground;
  iron=mix(iron,vec3(.88,.86,.792),max(spine,honed));
  diffuseColor.rgb=mix(iron,vec3(.83,.423,.096),gold);
  roughnessFactor=clamp(.244+.124*channel-.101*honed+.046*fold+.022*ground+.036*gold,.138,.39);
  metalnessFactor=.947-.18*gold;
 }
`
function steel(m){
 const prev=m.onBeforeCompile,old=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>old+'|watered'
 m.onBeforeCompile=function(s,r){
  prev.call(this,s,r)
  const varying='varying vec2 vEdge;\n'
  s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vEdge=uv;')
  s.fragmentShader=varying+s.fragmentShader.replace('#include <lights_physical_fragment>',polish+'\n#include <lights_physical_fragment>')
 }
}

function hilt(cross){
 const g=new Forge()
 const axis=V(.03301,.19621,.020302).normalize()
 const side=V(.856,-.092,-.509)
 const normal=side.clone().cross(axis).normalize()
 side.crossVectors(axis,normal).normalize()
 const a=V(0,-50,-26)
 const local=(x,y,z)=>{
  // Bring the langets into the same plane as the two blade faces.
  const roll=.542*T.MathUtils.smoothstep(y,96,198)
  const p=a.clone().addScaledVector(axis,y).addScaledVector(side,x*cos(roll)-z*sin(roll)).addScaledVector(normal,z*cos(roll)+x*sin(roll))
  // The tang turns slightly forward where it runs into the shoulder.
  p.x-=.127*Math.max(0,y-96)
  p.z+=.091*Math.max(0,y-96)-.19*Math.max(0,y-194)
  return p.toArray()
 }
 g.bind('Chest',local)
 g.loft([[-145,2,2,m.gold],[-142,7,7,m.light],[-136,11,11,m.gold],
  [-126,8,8,m.black],[-121,14,14,m.gold],[-117,18,18,m.bronze],
  [-111,28,28,m.iron],[-106,44,44,m.black],[-104,52,52,m.gold],[-100,53,53,m.light],
  [-97,51,51,m.gold],[-98,41,41,m.bronze],[-105,28,28,m.black],
  [-100,20,20,m.gold],[-93,17,17,m.iron],[-88,18,18,m.gold],[-83,16,16,m.bronze]],48)
 for(let j=0;j<20;j++){
  const angle=j*TAU/20
  g.tube(Array.from({length:7},(_,k)=>{
   const t=k/6,az=angle+.074*sin(t*TAU),r=17+31*t
   return [r*cos(az),-119+14*t,r*sin(az),1.27]
  }),j%2?m.gold:m.light,1.27,5)
  g.bead([47*cos(angle),-105,47*sin(angle)],2.4,2.2,2.4,m.gold,6)
 }
 g.loft([[80,19,19,m.bronze],[87,25,23,m.gold],[91,25,23,m.light],[93,34,22,m.bronze],
  [104,37,22,m.black],[111,39,21,m.gold],[117,38,17,m.bronze],[132,34,16,m.iron],
  [196,42,9,m.iron],[208,44,8,m.gold],[214,44,7,m.bronze],[218,40,5,m.iron]],38)
 for(const s of [-1,1]){
  g.tube([[18*s,100,0,19,21],[40*s,105,0,15,17],[68*s,107,0,9,11,m.gold],
    [87*s,103,0,8,11,m.gold],[94*s,99,0,10,13,m.black],
    [99*s,92,0,6,8,m.gold],[94*s,85,0,2,3,m.light]],m.bronze,5,12)
  g.tube([[s*18,90,0,5],[s*39,71,0,7,7,m.bronze],[s*55,79,0,6,7,m.iron],
    [s*70,98,0,4,4,m.gold],[s*84,104,0,2]],m.gold,5,9)
  g.bead([0,104,s*21],20,22,6,m.gold,16)
  g.bead([0,104,s*26],12,15,4,m.garnet,16)
  for(let i=-3;i<=3;i++){
   g.tube([[i*7,121,s*15,1.67],[i*9,162+5*cos(i),s*11.5,2.08],
    [i*10,186,s*10,1.4],[i*11,204-3*Math.abs(i),s*7.1,.9]],m.gold,2,6)
  }
  for(let i=0;i<26;i++){
   const u=i*TAU/26
   g.bead([16*cos(u),104+18*sin(u),s*26],1.66,1.6,1.91,m.light,5)
  }
 }
 // Split tongue over each face of the blade.
 for(const s of [-1,1]){
   g.loft([[195,20,8,m.bronze,1,0,s*6],[215,17,4,m.gold,1,0,s*5],
    [218,15,4,m.iron,1,0,s*5],[238,7,2.6,m.iron,1,0,s*4.4],
    [253,4,1.95,m.gold,1,.4,s*4.1],[261,.4,.64,m.light,1,.7,s*3.1]],20)
   g.bead([0,228,8.2*s],3.2,3.2,1.65,m.gold,11)
 }
 g.tube([[89,107,-1,6],[97,91,-3,8],[92,72,-4,5],[83,55,-4,5],
  [82,28,-4,5],[89,6,-5,6],[88,-16,-5,5],[76,-40,-4,4],
  [71,-63,-4,6],[62,-74,-2,6],[54,-69,-2,5],[60,-64,-2,2]],m.gold,5,10)
 const mat=new T.MeshStandardMaterial({name:'Talwar • gold koftgari',vertexColors:true,metalness:.85,roughness:.275,side:T.DoubleSide})
 const holder=new T.Group()
 g.attach(holder,{material:mat},'guard',false).set(false,false)
 cross.geometry.dispose()
 cross.geometry=holder.children[0].geometry
 cross.material=mat
}

export function forgeTalwar(model){
 const steelMesh=model.getObjectByName('GoWTalwarMesh_2')
 if(!steelMesh)return
 const src=steelMesh.geometry
 steelMesh.geometry=hone(src)
 // Preserve the game's original thirteen-section collision envelope. The
 // strike presentation tests the sharper surface of the displayed blade.
 steelMesh.geometry.userData.sweepEnvelope=src.attributes.position
 src.dispose()
 steel(steelMesh.material)
 hilt(model.getObjectByName('GoWTalwarMesh'))
 model.getObjectByName('GoWTalwarMesh_1').visible=false
}
