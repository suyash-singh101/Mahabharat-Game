// An anatomical skin for the two local Kaurava elephant meshes.
import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {elephantGeometry} from './enemy-elephant.mjs'
globalThis.FileReader=class {
 readAsArrayBuffer(blob){blob.arrayBuffer().then(b=>{this.result=b;this.onloadend?.()})}
}
const tau=Math.PI*2,{sin,cos,min,max}=Math
const v=(...p)=>new T.Vector3(...p)
const ease=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
const reports=[]
for(let id=0;id<=1;id++){
 const geo=elephantGeometry(2,id),name='Elephant-'+(id?'B':'A')
 const obj=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({name:'Royal elephant',vertexColors:true,roughness:.674,metalness:.11,side:T.DoubleSide}))
 obj.name=name
 const {regions,trunk}=geo.userData
 delete geo.userData.regions;delete geo.userData.trunk
 const bones=[],rest=[],at=[]
 function joint(label,world,parent){
  const b=new T.Bone()
  b.name=label;b.position.copy(world)
  if(parent!==undefined)b.position.sub(at[parent])
  const index=bones.push(b)-1
  at.push(world.clone());rest.push(b.position.clone())
  ;(parent===undefined?obj:bones[parent]).add(b)
  return index
 }
 const root=joint('Root',v()),spine=joint('Thorax',v(0,2,-.16),root)
 const neck=joint('Neck',v(0,2.35,.78),spine),head=joint('Skull',v(0,2.5,1.16),neck)
 const tail=joint('Tail',v(0,2.37,-1.83),spine)
 const chain=[],ears=[],legs=[],riders=[]
 for(let i=0;i<7;i++)chain.push(joint('Trunk'+i,v(...trunk[i*6]),i?chain[i-1]:head))
 const pos=geo.attributes.position,n=pos.count
 const ids=new Uint16Array(n*4),weights=new Float32Array(n*4)
 const mix=(i,b,c=b,t=0)=>{
  ids[4*i]=b;ids[4*i+1]=c
  weights[4*i]=1-t;weights[4*i+1]=t
 }
 for(let [k,{first,name:part,params}] of regions.entries()){
  const end=regions[k+1]?.first??n
  let main={head,tail,body:spine}[part]
  if(part==='crew'){
   const [x,y,z,driver]=params
   main=joint(driver?'Mahout':'Sentinel',v(x,y,z),spine)
   riders.push(main)
  }
  if(part==='ear'){
   const s=params[0]
   main=joint(s===1?'EarL':'EarR',v(.56*s,2.51,1.421),head);ears.push(main)
  }
  if(part==='leg'){
   const [s,front,x,z,step]=params,suffix=(front?'Fore':'Hind')+(s>0?'L':'R')
   const thigh=joint('Upper'+suffix,v(x,1.997,z),root)
   const shin=joint('Lower'+suffix,v(x+s*.03,1.015,z+step*.46),thigh)
   const pad=joint('Pad'+suffix,v(x+s*.052,.27,z+step),shin)
   legs.push({thigh,shin,pad,front,step,s})
   for(let i=first;i<end;i++){
    const y=pos.getY(i)
    if(y>1.385)mix(i,thigh,spine,ease(1.385,2.1,y))
    else if(y>.61)mix(i,shin,thigh,ease(.73,1.32,y))
    else mix(i,pad,shin,ease(.155,.526,y))
   }
  }else if(part==='trunk'){
   for(let i=first;i<end;i++){
    const f=min(6,Math.floor((i-first)/16)/6),j=Math.floor(f)
    mix(i,chain[j],chain[min(6,j+1)],f-j)
   }
  }else{
    assert(Number.isFinite(main),part)
    for(let i=first;i<end;i++){
     if(part==='ear')mix(i,head,main,ease(.50,.91,Math.abs(pos.getX(i))))
     else if(part==='crew')mix(i,spine,main,ease(params[1]-.01,params[1]+.21,pos.getY(i)))
     else mix(i,main)
    }
  }
 }
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 obj.updateMatrixWorld(true);obj.bind(new T.Skeleton(bones))
 function bake(label,duration){
  const stride=label==='Charge',sweep=label==='Sweep'
  const q=bones.map(()=>[]),p=bones.map(()=>[]),times=[],foot=[]
  for(let j=0;j<=duration*60;j++){
   const t=j/60,phase=t*tau/duration
   times.push(t)
   for(let i=0;i<bones.length;i++){bones[i].position.copy(rest[i]);bones[i].rotation.set(0,0,0)}
   const body= bones[spine]
   const prep=ease(0,.58,t)*(1-ease(.58,1.05,t))
   const lash=sweep?ease(.51,1.00,t)*(1-ease(1.02,1.92,t)):0
   body.position.y+=stride?.07*sin(phase*2-.54):.022*sin(phase*2)
   body.position.z+=sweep?-.136*prep+.151*lash:0
   body.rotation.set(.023*sin(phase*2)+.072*lash,.021*sin(phase),.031*sin(phase))
   bones[neck].rotation.x=.053*sin(phase*2+.12)-.214*lash
   bones[head].rotation.set((stride?.048:.027)*sin(phase*2-.45)-.124*lash,.065*sin(phase-.21)+.18*lash,0)
   for(const [k,b] of ears.entries())bones[b].rotation.y=(k?1:-1)*(.21*sin(phase*(stride?1:3)-.42)+.12)
   bones[tail].rotation.set(.19*cos(phase),0,.29*sin(phase))
   for(const [k,b] of chain.entries())bones[b].rotation.set(-.065*cos(phase+.68*k)-(stride?.079:.009)-(.182-.011*k)*lash,.053*cos(phase+.42*k),.069*sin(phase-.419*k)+.106*(sweep?prep-lash:0))
   for(const [k,b] of riders.entries())bones[b].rotation.set(.11*sin(phase*2+k+.68)+.224*lash,.168*sin(phase+k),-.066*sin(phase))
   for(const {thigh,shin,pad,front,s} of legs){
     const h=((t/duration)+(s<0?.5:0)+(front?.126:.491))%1
     const travel=stride?(h<.5?.78-3.12*h:-.78+1.56*ease(.5,1,h)):0
     const rise=stride&&h>.5?.234*(1-cos(2*tau*(h-.5)))*.5:0
     // Match each stance interval to 3.12 metres of root travel per second.
     // Solve knee bend in the sagittal plane and pin the pad level.
     const curl=(front?-.42:.47)*rise/.234
     bones[thigh].rotation.x=-Math.atan2(travel,1.69)+curl*.64
     bones[shin].rotation.x=-curl*1.32
     const total=bones[thigh].rotation.x+bones[shin].rotation.x
     bones[pad].rotation.x=-total
     const target=at[pad].clone().add(v(0,rise,travel))
     const knee=rest[shin].clone().applyQuaternion(bones[thigh].quaternion).add(at[thigh])
     bones[pad].position.copy(target.sub(knee).applyAxisAngle(v(1,0,0),-total))
   }
   obj.updateMatrixWorld(true)
   foot.push(min(...legs.map(({pad})=>bones[pad].matrixWorld.elements[13]-.27)))
   bones.forEach((b,i)=>{p[i].push(...b.position.toArray());q[i].push(...b.quaternion.toArray())})
  }
  const tracks=[]
  bones.forEach((b,i)=>{
   if(q[i].some((x,k)=>Math.abs(x-q[i][k%4])>1e-6))tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,q[i]))
   if(p[i].some((x,k)=>Math.abs(x-rest[i].getComponent(k%3))>1e-6))tracks.push(new T.VectorKeyframeTrack(b.name+'.position',times,p[i]))
   b.position.copy(rest[i]);b.rotation.set(0,0,0)
  })
  assert(max(...foot.map(Math.abs))<1e-5)
  reports.push({name,label,bones:bones.length,tracks:tracks.length,duration,ground:max(...foot.map(Math.abs))})
  return new T.AnimationClip(label,duration,tracks)
 }
 const clips=[bake('Guard',4),bake('Charge',1),bake('Sweep',2)]
 const scene=new T.Scene();scene.add(obj);scene.updateMatrixWorld(true)
 const bin=await new GLTFExporter().parseAsync(scene,{binary:true,animations:clips,trs:true})
 writeFileSync('assets/Enemies/'+name+'.glb',Buffer.from(bin))
}
writeFileSync('captures/elephant-rig.json',JSON.stringify(reports,null,2))
console.log(reports)

