// Seven continuous turns with open chariot tracks between them. The file,
// weapon angle, dyed tunic and activity of each company are repeatable. Split
// the line into sectors so a ground camera sees just its own arc of the host.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {cutSilk} from './silk-cut.mjs'
export {cutSilk}
import {settle} from './files.mjs'
import {finishSteps,buildSteps} from './loading.mjs'
import {reconcile} from './deployment.mjs'
import {geometryFor} from '../enemy-line.mjs'
const {sin,cos,PI,abs,floor,round,min,max}=Math,TAU=2*PI
export const pitch=19.3,theta0=.41,r0=22.8
function rand(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}
export function course(t){
 const a=theta0+t*TAU
 return r0+pitch*t+1.16*sin(3*a+1.041*t)+.66*sin(7*a-.58*t)+.36*cos(a*15+t)
}

// The head of a spear is wider than its shaft. Keep those few pixels alive
// when the distant glint is smaller than a pixel and still writing depth.
function unit(variant,mid){
 const soldier=geometryFor('Spearman',mid?1:0,variant)
 const pieces=[soldier]
 const length=variant?1.52:1.99
 const shaft=(a,b,r,s,tint,n,flat=1)=>{
  const g=new T.CylinderGeometry(s,r,b-a,n,1,true)
  g.scale(1,1,flat).translate(-.32,1.22+(a+b)*.5,.205)
  const color=new T.Color(tint)
  const data=new T.Float32BufferAttribute(new Float32Array(3*g.attributes.position.count),3)
  for(let i=0;i<data.count;i++)data.setXYZ(i,color.r,color.g,color.b)
  g.deleteAttribute('uv');g.setAttribute('color',data);pieces.push(g)
 }
 shaft(-1.1,length-.38,.024,.017,0x68402a,5)
 shaft(length-.38,length-.31,.018,.029,0xefad50,5)
 shaft(length-.31,length-.22,.027,.082,0x967750,4,.44)
 shaft(length-.22,length,.082,.002,0xe1dad1,4,.44)
 const kit=mergeGeometries(pieces)
 const id=new T.Float32BufferAttribute(new Float32Array(kit.attributes.position.count),1)
 id.array.fill(1,soldier.attributes.position.count)
 kit.setAttribute('lance',id)
 return kit
}

function regiment(time){
 const mat=new T.MeshStandardMaterial({name:'Host • iron',vertexColors:true,roughness:.54,metalness:.27,side:T.DoubleSide})
 mat.customProgramCacheKey=()=> 'regiment.1'
 mat.onBeforeCompile=s=>{
  s.uniforms.march=time
  s.vertexShader='uniform float march; attribute float lance; varying float burnish;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 loc=instanceMatrix[3].xyz;
   float seed=fract(dot(loc.xz,vec2(24.754,-68.413)));
   float turn=fract(seed*57.83);
   float stepTime=march*(1.61+.71*seed)+turn*6.2832;
   float pulse=sin(stepTime)*.027+.021*cos(stepTime*.66);
   float reach=smoothstep(.54,1.34,position.y);
   float body=sin(stepTime*.66+1.05)*.038;
   float command=sin(.817*march+dot(loc.xz,vec2(.351,-.153))+seed*1.12);
   float drive=smoothstep(.64,1.,command)*(.78+.22*cos(stepTime));
   if(lance>.5){
    float run=position.y-1.22;
    vec2 tilt=vec2((turn-.5)*.47+sin(stepTime)*.055, .04+.28*seed+drive*.57);
    transformed.xz+=run*tilt;
    transformed.y-=run*.415*dot(tilt,tilt);
    transformed.y+=drive*.10;
    reach=1.;
   }
   transformed.xyz+=vec3(pulse+.031*drive,body*.45-.073*drive,body+.088*drive)*reach;
   burnish=lance>.5?smoothstep(2.36,2.74,position.y):smoothstep(1.47,1.67,position.y);
  `)
  s.fragmentShader='varying float burnish;\n'+s.fragmentShader.replace('#include <lights_physical_fragment>',`
   float trim=smoothstep(.22,.47,diffuseColor.g+burnish*.36);
   diffuseColor.rgb*=.82-.13*(1.-burnish);
   roughnessFactor=.69-.398*trim;
   metalnessFactor=.09+.71*trim;
   #include <lights_physical_fragment>
  `)
 }
 return mat
}

export function spiral(parent,soil,{formation,staff,banner,ranks,time,distant,mounted}){
 const host=new T.Group()
 host.name='Chakravyuha • seven turns'
 parent.add(host)
 const rng=rand(762937)
 const range=(a,b)=>a+(b-a)*rng()
 const men=[],beasts=[],flags=[],camps=[]
 const count=16
 const slices=Array.from({length:count},()=>[[],[],[],[]])
 const tally=Array.from({length:7},()=>0)
 const colors=[0xffefdc,0xe1b595,0x978991,0xdcc1a5,0xe1e0e4,0x9b675b,0xb09fa3]
 const dyes=[0x981b16,0xc17312,0x7a120c,0x223451,0xc54c16,0x8d2917,0xa7371b]
 const company=(x,z,yaw,size)=>({x,z,y:soil(x,z)-.031,yaw,size})
 for(let ring=0;ring<7;ring++){
  const files=round(TAU*(r0+pitch*(ring+.5))/.817)
  const n=round(files/24)
  for(let unit=0;unit<n;unit++){
   const start=round(unit*files/n),end=round((unit+1)*files/n)-1
   const variant=rng()<.52?1:0
   const depth=4+floor(4*rng())
   const fly=round(range(1,5))
   const size=range(.94,1.04)
   const bias=rng()<.4?range(-.89,-.11):range(-.41,.42)
   const delay=range(-.61,.76)
   const arch=range(-.88,.6)
   const tallyHue=colors[floor(rng()*colors.length)]
   const troop=floor(range(0,6))
   const charge=rng()<.22
   const gap=ring===0?.037:.012
   for(let i=start;i<end;i++){
    const t=ring+i/files,a=theta0+TAU*t
    const gate=abs(Math.atan2(sin(a-.301),cos(a-.301)))
    if(gate<gap+(ring===0?.062:.012))continue
    const u=(i-start)/(end-start)
    const r=course(t)+arch*4*u*(1-u)+delay
    const yaw=-a+bias
    // Short, staggered ranks facing inwards. Break the mathematical curve
    // at company boundaries and clear the lane to the surviving horizon.
    for(let j=0;j<depth;j++){
     const ang=a+(.283*(j%2)+range(-.142,.142))/r
     const dist=r+.947*j+range(-.185,.184)
     const x=sin(ang)*dist,z=-cos(ang)*dist
     if(dist<42&&z<-23&&abs(x)<23.7&&z>-31.6)continue
     if(j===0&&charge&&i%3===0)continue
     const p=company(x,z,yaw+range(-.327,.327),size*range(.897,1.111))
     if(distant)Object.assign(p,{ring,row:j,unit,file:i-start})
     p.color=rng()<.67?colors[floor(rng()*colors.length)]:tallyHue
     const kind=variant+(ring===0&&j<2?2:0)
     slices[floor((ang/TAU%1)*count)][kind].push(p)
     tally[ring]++
    }
    if(i===start+fly&&gate>.16&&rng()<.93){
     const b=company((r+1.78)*sin(a),-(r+1.78)*cos(a),range(-.48,.19),range(.96,1.59))
     b.size*=ring<=1?.9:1.11
     flags.push({...b,dye:dyes[(unit+ring)%dyes.length],type:troop})
     if(unit%7===3)flags.push({...b,x:b.x+cos(a)*1.72,z:b.z+sin(a)*1.72,dye:0x821608,type:3,size:b.size*.75})
    }
    if(i===end-6&&rng()<.83&&gate>.153){
     const d=r+depth*.96+1.78
     const p=company(d*sin(a),-d*cos(a),-a+range(-.62,.62),range(.87,1.18))
     if(p.z>-21||abs(p.x)>24||d>42)beasts.push({...p,color:colors[floor(rng()*colors.length)]})
    }
    if(i===end-3&&rng()<.215)camps.push([r*sin(a),-r*cos(a)])
   }
  }
 }
 reconcile(slices,soil)
 const uniforms=distant?null:regiment(time)
 const kits=distant?null:[unit(0,false),unit(1,false),unit(0,true),unit(1,true)]
 const add=(n,g,m,list)=>{
  if(!list.length)return
  formation(host,n,g,m,list,false)
  const mesh=host.children.at(-1)
  mesh.receiveShadow=true
  mesh.userData.envelope=n.startsWith('Lances')?2.23:n.includes('silk')?1.29:.01
 }
 let flights
 if(distant){
  flights=distant(host,slices,soil,formation)
  men.push(...tally)
 }else slices.forEach((groups,i)=>groups.forEach((list,k)=>{
  if(!list.length)return
  men.push(list.length)
  add('Lances • '+i+' / '+k,kits[k],uniforms,list)
 }))
 if(mounted)mounted(host,beasts,soil,formation)
 else for(let i=0;i<2;i++){
  const group=beasts.filter((p,k)=>k%2===i)
  add('Elephant company '+i,geometryFor('Elephant',1,i),ranks,group)
 }
 // Pair the gate standards at each crossing of Drona's formation.
 // These are tied to the cut in the file, independent of the road offset.
 for(let turn=1;turn<=7;turn++){
   const r=course(turn+(.301-theta0)/TAU)+1.4
   for(const side of [-1,1]){
    const a=.301+side*(turn===1?.078:.013+2.63/r)
    const post=company(r*sin(a),-r*cos(a),-.143*side+.254*cos(turn*3.84),turn===1?2.12:1.94+.156*cos(turn*.94+side))
    flags.push({...post,dye:side>0?0xb81413:0xa20f08,type:6})
   }
 }
 add('Guidons • shafts',staff,ranks,flags)
 for(let i=0;i<7;i++){
  const tops=flags.filter(p=>p.type===i).map(p=>({...p,y:p.y+4.27*p.size,color:p.dye}))
  add('Guidons • silk '+i,cutSilk(i,i!==6),banner,tops)
 }
 host.userData.outer=true
 const report={rings:tally,infantry:men.reduce((a,b)=>a+b,0),tuskers:beasts.length,standards:flags.length}
 if(flights)report.bowmen=flights.reduce((k,f)=>k+f.count,0)
 const initial=host.children.find(o=>o.name.startsWith('Lances'))?.instanceMatrix.version
 let seating
 function ground(run=finishSteps){
   if(seating)return seating
   const changed=host.children.find(o=>o.name.startsWith('Lances'))?.instanceMatrix.version!==initial
   seating=run(settle(host,soil,changed,theta0,pitch,r0))
   return seating
 }
 return {host,report,camps,flights,ground,prepareGround:()=>ground(buildSteps)}
}
