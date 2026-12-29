// Rig four original Kaurava meshes, preserving every input vertex, normal and colour.
// Usage: cd gow-pipeline-dusk/rigs && node rig.mjs
import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from 'three'
import {insertFace} from '../insert-face.mjs'
const vanguard=process.argv.includes('--vanguard')
const motion=JSON.parse(fs.readFileSync(vanguard?'../native-rig/spears.json':'motion.json'))
const V=(...a)=>new T.Vector3(...a), Q=()=>new T.Quaternion(), M=()=>new T.Matrix4()
const rot=(x=0,y=0,z=0)=>Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const diff=(a,b)=>a.clone().sub(b)
const axis=(a,b)=>Q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())
const sat=t=>Math.max(0,Math.min(1,t))
const smooth=(a,b,t)=>{const u=sat((t-a)/(b-a));return u*u*(3-2*u)}
const Y=V(0,1,0),Z=V(0,0,1),N=V(-.109,1.267,.226),G=V(.27,1.174,.469)
const bowAxis=V(.15,.982,-.108).normalize(),through=G.clone().addScaledVector(bowAxis,.072).add(V(-.013,0,0))
const bowDir=diff(through,N).normalize()
const aimQ=axis(bowDir,Z)
const elbowPoint=(a,b,pole,l,r)=>{
 const d=diff(b,a),h=d.length(); d.normalize()
 const x=(h*h+l*l-r*r)/(2*Math.max(h,.0001)),y=Math.sqrt(Math.max(l*l-x*x,0))
 return a.clone().addScaledVector(d,Math.min(l,x)).addScaledVector(pole.addScaledVector(d,-pole.dot(d)).normalize(),y)
}
// Label the source geometry at construction boundaries. Reject any source version
// mismatch, including reordered body vertices or a changed face template.
function groups(archer,variant,positions){
 const marks=archer?{76:'Foot+',78:'Leg+',95:'Hem',113:'Body',145:'UpperArm+',147:'ForeArm+',148:'Elbow+',149:'Pad+',154:'ForeArm+',157:'Hand+',165:'Neck',169:'Head',232:'Chest',249:'HandL',253:'String',255:'Arrow'}
 :{61:'Foot+',74:'Leg+',90:'Hem',97:'Body',121:'Hem',130:'UpperArm+',134:'ForeArm+',136:'Elbow+',137:'Hand+',138:'Pad+',144:'ForeArm+',147:'UpperArm+',148:'Pad+',153:'HandL',161:'HandR',163:'HandL',167:'Neck',169:'Head',172:'Neck',181:'Head',216:'HandL'}
 const role=archer?'archer':'infantry'
 const parts=[]
 const src=fs.readFileSync('../enemy-'+role+'.mjs','utf8').split('\n').map((line,i)=>{
  if(line.startsWith('import '))return ''
  const mark=marks[i+1]
  const prefix=mark?"mark(P.length/3,'"+mark.replace('+','')+"'"+(mark.endsWith('+')?"+(s<0?'R':'L')":"")+")\n":''
  return prefix+line.replace(/^export /,'')
 }).join('\n')
 const sourceGeometry=new Function('THREE','insertFace','mark','variant',src+'\nreturn '+role+'Geometry(2,variant)')(T,insertFace,(i,name)=>parts.push({i,name}),variant)
 const p=sourceGeometry.attributes.position.array
 assert.equal(p.length,positions.length)
 for(let i=0;i<p.length;i++)assert.ok(Math.abs(positions[i]-p[i])<.00001,'Unexpected source vertex '+i)
 return parts
}
function build(archer,alt){
 const model=(archer?'Archer':'Spearman')+'-'+(alt?'B':'A')
 const buffer=fs.readFileSync('../sources/Enemies/'+model+'.glb'), len=buffer.readUInt32LE(12)
 const g=JSON.parse(buffer.toString('utf8',20,20+len)), data=[buffer.subarray(28+len)]
 let bytes=data[0].length
 const attr=g.meshes[0].primitives[0].attributes
 const accessor=g.accessors[attr.POSITION],view=g.bufferViews[accessor.bufferView]
 const positions=new Float32Array(buffer.buffer,buffer.byteOffset+28+len+(view.byteOffset||0)+(accessor.byteOffset||0),accessor.count*3)
 const parts=groups(archer,alt?1:0,positions)
 function add(type,values,n=3,extra={}){
  const payload=Buffer.from(values.buffer,values.byteOffset,values.byteLength)
  const desc={bufferView:g.bufferViews.length,componentType:values instanceof Uint16Array?5123:5126,type,count:values.length/n,...extra}
  g.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:payload.length})
  data.push(payload); bytes+=payload.length
  return g.accessors.push(desc)-1
 }
 const joints=[],bind={},up={},jointID={},nodeID={},pose={},gRoot=g.nodes[0]
 gRoot.children=[1]
 function node(name,parent,p,bone=true){
  bind[name]=p;up[name]=parent
  const j={name,translation:(parent?diff(p,bind[parent]):p).toArray()}
  const i=g.nodes.push(j)-1
  nodeID[name]=i
  if(bone)jointID[name]=joints.push(i)-1
  ;((parent?g.nodes[nodeID[parent]]:gRoot).children??=[]).push(i)
 }
 node('Hips',null,V(0,.79,0));node('Spine','Hips',V(0,.94,0))
 node('Chest','Spine',V(0,1.16,0));node('Head','Chest',V(0,1.422,.015))
 const stance=alt?1:-1
 const shieldQ=rot(alt?.11:-.102,alt?-.106:.244,alt?-.06:.17)
 const shield=alt?V(.143,1.112,.341):V(.184,1.038,.31)
 const gripL=shield.clone().add(V(0,0,-.076).applyQuaternion(shieldQ))
 for(const side of ['L','R']){
  const s=side==='R'?-1:1, z=archer?.128*s:s*stance*(alt?.092:.125)
  node('Thigh'+side,'Hips',archer?V(.091*s,.805,0):V(.079*s,.782,-.01))
  node('Shin'+side,'Thigh'+side,archer?V(.146*s,.425,z+.027):V(s*(alt?.136:.143),.453,z*.49+.05))
  node('Foot'+side,'Shin'+side,archer?V(.161*s,.076,z):V(s*(alt?.168:.181),.074,z))
  node('UpperArm'+side,'Chest',archer?V(.211*s,1.334,0):V(.202*s,1.329,.022*s*stance))
  node('ForeArm'+side,'UpperArm'+side,archer?(s>0?V(.331,1.105,.173):V(-.341,1.122,-.008)):(s>0?V(.296,1.065,.098):V(-.301,alt?1.03:1.052,-.024*stance)))
  node('Hand'+side,'ForeArm'+side,archer?(s>0?G:N):(s>0?gripL:V(-.32,1.22,.205)))
 }
 if(archer){
  node('String','HandL',N);node('Arrow','HandL',N)
  node('ArrowTip','Arrow',N.clone().addScaledVector(bowDir,.814),false)
 }else{
  g.nodes[2].translation=[0,0,0]
  node('LanceGrip','HandR',bind.HandR,false)
  g.nodes[nodeID.LanceGrip].children=[2]
  node('SpearTip','LanceGrip',bind.HandR.clone().addScaledVector(Y,1.796),false)
  node('SpearTail','LanceGrip',bind.HandR.clone().addScaledVector(Y,-1.078),false)
  node('ShieldBoss','HandL',shield.clone().addScaledVector(Z.clone().applyQuaternion(shieldQ),.083),false)
 }
 const inverse=joints.flatMap(i=>M().makeTranslation(bind[g.nodes[i].name].clone().negate()).toArray())
 g.skins=[{name:model+' Rig',skeleton:nodeID.Hips,joints,inverseBindMatrices:add('MAT4',Float32Array.from(inverse),16)}]
 g.nodes[1].skin=0
 const weights=new Float32Array(accessor.count*4),ids=new Uint16Array(accessor.count*4)
 let pi=0,blended=0
 for(let i=0;i<accessor.count;i++){
  while(parts[pi+1]?.i<=i)pi++
  const key=parts[pi].name,s=key.slice(-1),p=V().fromArray(positions,i*3),{x,y}=p
  let k=i*4
  function w(name,v=1){
   if(v<1e-6)return
   assert.ok(name in jointID,name)
   weights[k]=v;ids[k++]=jointID[name]
  }
  if(key==='Body'){
   const a=smooth(.88,1.065,y),b=smooth(1.08,1.24,y)
   w('Hips',1-a);w('Spine',a-b);w('Chest',b)
  }else if(key==='Hem'){
   const f=.79*(1-smooth(.58,.841,y)),l=smooth(-.102,.102,x)
   w('ThighL',l*f);w('ThighR',(1-l)*f);w('Hips',1-f)
  }else if(key.startsWith('Leg')){
   const a=smooth(.053,.118,y),b=smooth(-.066,.054,y-bind['Shin'+s].y)
   w('Foot'+s,1-a);w('Shin'+s,a-b);w('Thigh'+s,b)
  }else if(key.startsWith('Pad')){
   w('Chest',.73);w('UpperArm'+s,.27)
  }else if(key.startsWith('Elbow')){
   w('UpperArm'+s,.5);w('ForeArm'+s,.5)
  }else if(key==='Neck'){
   const a=smooth(1.38,1.459,y)
   w('Chest',1-a);w('Head',a)
  }else if(key==='String'){
   w(p.distanceTo(N)<.05?'String':'HandL')
  }else w(key)
  if(k>i*4+1)blended++
  assert.ok(k>i*4&&k<=i*4+4)
 }
 attr.JOINTS_0=add('VEC4',ids,4)
 attr.WEIGHTS_0=add('VEC4',weights,4)
 console.log(model,accessor.count,'vertices,',blended,'blended,',joints.length,'bones')

 // Apply rotations in world space. Store exact endpoint offsets as local translations
 // for the wrist and ankle IK targets. This preserves weapon alignment across A/B.
 function put(name,q,p,scale=1){
  const parent=pose[up[name]]
  const rest=parent?diff(bind[name],bind[up[name]]):bind[name].clone()
  const position=p||(parent?rest.clone().applyQuaternion(parent.q).add(parent.p):rest)
  const inverse=parent?parent.q.clone().invert():Q()
  pose[name]={p:position,q,rotation:inverse.clone().multiply(q).normalize().toArray(),translation:(parent?diff(position,parent.p).applyQuaternion(inverse):position).toArray(),scale:[scale,scale,scale]}
 }
 function chain(a,b,c,target,pole,q){
  const parent=pose[up[a]],origin=diff(bind[a],bind[up[a]]).applyQuaternion(parent.q).add(parent.p)
  const u=diff(bind[b],bind[a]),v=diff(bind[c],bind[b])
  const elbow=elbowPoint(origin,target,pole,u.length(),v.length())
  put(a,axis(u,diff(elbow,origin)),origin)
  put(b,axis(v,diff(target,elbow)),elbow)
  put(c,q,target)
 }
 function frame(name,t,duration){
  const guard=name==='Guard',attack=name==='Attack',fall=name==='Fall'
  const phase=t/duration
  const pulse=(a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t))
  const hit=name==='Hit'?pulse(0,.155,.205,.89):0
  const block=name==='Block'?pulse(0,.18,.42,.89):0
  const wind=attack?pulse(.01,.32,.34,.565):0
  const strike=attack?pulse(.338,.60,.625,1.29):0
  const draw=attack?pulse(.018,.487,.702,1.33):0
  const release=attack?pulse(.60,.717,.763,1.28):0
  const recoil=fall?pulse(0,.18,.21,.645):0
  const tumble=fall?smooth(.105,1.04,t):0,land=fall?smooth(.32,1.04,t):0
  const bounce=fall?pulse(1.015,1.132,1.135,1.32):0
  const drop=fall?smooth(.036,.995,t):0
  const flinch=hit+recoil
  const stride=archer?draw*.35:strike
  const breathe=guard?Math.sin(2*Math.PI*phase):0
  const side=alt?1:-1
  const clipName=archer&&guard?'Aim':archer&&attack?(t<=.6?'Draw':'Release'):name
  const clip=motion[clipName].deltas
  const sourceTime=clipName==='Draw'?t/.6:clipName==='Release'?(t-.6)/.75:phase
  const rate=guard?.84:fall?.43:attack?.51:.54
  const gain=(fall?1-smooth(.625,.755,phase):1)*rate*(1-smooth(.68,1,sourceTime))*smooth(0,.075,sourceTime)
  function sample(bone,max=.26){
   const values=clip[bone],f=90*sat(sourceTime),i=Math.floor(f)
   const delta=V(...values[i]).lerp(V(...values[Math.min(i+1,90)]),f-i)
   return delta.multiplyScalar(gain).clampLength(0,max)
  }
  function driven(q,...bones){
   for(const bone of bones){
    const v=sample(bone,bone==='Pelvis'?.177:.143),a=v.length()
    if(a>1e-7)q.multiply(Q().setFromAxisAngle(v.normalize(),a))
   }
   return q.normalize()
  }
  const offset=V(.008*side+.021*breathe+.029*flinch+.025*wind-.026*stride,
   .748+.009*breathe-.042*flinch-.046*block-.035*wind-.055*stride,
   .009-.009*breathe-.091*flinch-.037*block-.065*wind+.073*stride)
  offset.lerp(V(.02,archer?.24:.159,-.593),drop)
  offset.z+=.064*drop*(1-drop)
  offset.y+=.025*bounce+.029*pulse(.78,.973,1.028,1.16)*drop
  const tilt=-1.538*tumble+.071*bounce
  const twist=archer?-.16-.72*draw+.218*release:-.088-.236*wind+.49*strike
  const lean=.09-.43*flinch+.138*block+(archer?-.08*draw:.194*strike-.114*wind)
  const roll=.246*flinch-.089*block+.045*breathe
  const hips=driven(rot(tilt*.92-.075*land+.035*stride,.31*twist*(1-drop),.085*flinch),'Pelvis')
  const spine=driven(rot(tilt+lean*.55*(1-drop),twist*.7*(1-drop),roll*.57),'Spine01','Spine02')
  const chest=driven(spine.clone().multiply(rot(lean*.45*(1-drop),twist*.3*(1-drop),roll*.43)),'Spine03','Spine04')
  const head=driven(rot(tilt+(.017-.613*flinch+.107*block+.035*stride)*(1-drop),(-.132*side-.34*flinch)*(1-drop)+.34*land,.25*flinch-.11*land),'Neck','Head')
  put('Hips',hips,offset);put('Spine',spine);put('Chest',chest);put('Head',head.multiply(rot((archer?.04:-.208)*land,archer?-.38*land:.16*land,0)))
  for(const s of [-1,1]){
   const suffix=s>0?'L':'R',ankle=bind['Foot'+suffix].clone()
   const settle=fall?smooth(.23,.995,t):0
   ankle.lerp(V(s*.183,archer?.084:.082,s*.069+.035),settle)
   ankle.y+=.032*Math.sin(Math.PI*settle)
   const pole=V(.22*s,.12+1.1*settle,1-.87*settle).add(sample(suffix+'_Thigh',.155))
   chain('Thigh'+suffix,'Shin'+suffix,'Foot'+suffix,ankle,pole,rot(-1.365*settle,s*.27*settle,0))
  }
  const r=sample('R_UpperArm',.34),l=sample('L_UpperArm',.34)
  let wrist,other,handQ,leftQ
  if(!archer){
   wrist=V(-.321,.99+.016*breathe,.224)
    .addScaledVector(V(-.047,.057,-.29),wind)
    .addScaledVector(V(-.082,.214,-.061),flinch)
    .addScaledVector(V(-.022,.015,-.097),block)
    .addScaledVector(r,.105).lerp(V(-.23,1.13,.18106),strike)
   other=V(.159,1.086+.031*side+.018*breathe,.322)
    .addScaledVector(V(-.135,.151,.089),block)
    .addScaledVector(V(.21,-.106,-.188),flinch)
    .addScaledVector(V(-.054,.08,.072),wind)
    .addScaledVector(V(.135,.027,-.093),strike)
    .addScaledVector(l,.113)
   let dir=V(-.033,.602,.806).addScaledVector(r,.16)
    .addScaledVector(V(-.34,.211,-.43),flinch)
    .addScaledVector(V(-.13,.12,-.1),block)
    .addScaledVector(V(.167,-.532,.199),wind)
    .normalize().lerp(V(.23,.09,1.77894).normalize(),strike).normalize()
   const settle=fall?smooth(.11,.965,t):0
   wrist.lerp(V(-.533,.078,-.891),settle)
   other.lerp(V(.461,.096,-.858),settle)
   dir.lerp(V(-.126,.02,.991),settle).normalize()
   handQ=axis(Y,dir)
   // Slide the grip back along the shaft as the arm extends for the thrust.
   wrist.addScaledVector(dir,.273*strike)
   leftQ=rot(-.04-.191*block+.23*flinch-.072*strike,.118*side-.16*block+.28*strike,.18*flinch).slerp(rot(-1.54,0,.22).multiply(shieldQ.clone().invert()),settle)
  }else{
   const settle=fall?smooth(.19,.974,t):0
   const nock=V(-.096,1.182+.017*breathe,.215).addScaledVector(r,.11)
     .addScaledVector(V(-.061,.156,.012),block)
     .addScaledVector(V(-.125,-.204,-.074),flinch)
     .lerp(V(-.059,1.39,.145),draw)
     .lerp(V(.157,.157,-.666),settle)
   leftQ=rot(.141+.189*flinch,-.22-.28*block,.12*side-.312*block).slerp(aimQ,draw)
     .slerp(rot(.012,.486,-1.49).multiply(aimQ),settle)
   const arrowAxis=bowDir.clone().applyQuaternion(leftQ)
   other=diff(G,through).applyQuaternion(leftQ).add(nock).addScaledVector(arrowAxis,.403+.119*draw-.093*block-.13*settle)
   wrist=nock.clone().addScaledVector(V(-.169,.01,-.116),release)
     .lerp(V(-.461,.059,-.862),settle)
   handQ=leftQ.clone().slerp(Q(),.65)
   // Respect the fixed reach of each archer's arm, keeping the nock,
   // fletching and bow in contact throughout an interrupted draw.
   if(fall||name==='Hit'){
    for(let i=0;i<4;i++)for(const side of ['L','R']){
     const shoulder=diff(bind['UpperArm'+side],bind.Chest).applyQuaternion(chest).add(pose.Chest.p)
     const end=side==='L'?other:wrist
     const max=.988*(bind['UpperArm'+side].distanceTo(bind['ForeArm'+side])+bind['Hand'+side].distanceTo(bind['ForeArm'+side]))
     const shift=diff(shoulder,end),step=Math.max(0,shift.length()-max)
     if(step>0){
      shift.setLength(step)
      wrist.add(shift);nock.add(shift);other.add(shift)
     }
    }
   }
   pose.nock=nock
   pose.axis=arrowAxis
  }
  const rightPole=(archer?V(-1.33,-.63+.837*draw,-.468):V(-.835,-.413,-1.019)).addScaledVector(r,.58)
  const leftPole=V(.987,-1,-.58).addScaledVector(l,.77)
  rightPole.lerp(V(-1,.17,-.35),tumble);leftPole.lerp(V(1,.14,-.35),tumble)
  chain('UpperArmR','ForeArmR','HandR',wrist,rightPole,handQ)
  chain('UpperArmL','ForeArmL','HandL',other,leftPole,leftQ)
  if(!archer)put('LanceGrip',handQ,wrist.clone().addScaledVector(Y.clone().applyQuaternion(handQ),-.273*strike))
  if(archer){
   const nock=pose.nock
   const snap=attack?pulse(.6,.643,.942,1.248):0
   const hide=attack?pulse(.6,.616,1.208,1.301):0
   put('String',leftQ,nock.clone().addScaledVector(pose.axis,.29*snap))
   put('Arrow',leftQ,nock,Math.max(.00001,1-hide))
  }
 }
 const durations={Guard:2,Attack:1.35,Hit:.90,Block:.90,Fall:1.45}
 g.animations=[]
 for(const [name,duration] of Object.entries(durations)){
  const tracks=[],channels=[],samplers=[]
  const count=Math.round(duration*60)+1
  const times=Float32Array.from({length:count},(_,i)=>i/60)
  const input=add('SCALAR',times,1,{min:[0],max:[times.at(-1)]})
  for(const i of joints){
   const k=g.nodes[i].name
   tracks.push([k,'rotation',4,[]])
   if(/^(Hips|String|Arrow|Hand.|Foot.)$/.test(k))tracks.push([k,'translation',3,[]])
   if(k==='Arrow')tracks.push([k,'scale',3,[]])
  }
  if(!archer)tracks.push(['LanceGrip','translation',3,[]])
  for(let i=0;i<count;i++){
   frame(name,i/60,duration)
   for(const [k,path,n,values] of tracks){
    const value=pose[k][path]
    assert.ok(value.every(Number.isFinite))
    if(i&&path==='rotation'&&value.reduce((sum,f,j)=>sum+f*values[values.length-4+j],0)<0)values.push(...value.map(f=>-f))
    else values.push(...value)
   }
  }
  for(const [k,path,n,values] of tracks){
   const output=add('VEC'+n,Float32Array.from(values),n)
   channels.push({target:{node:nodeID[k],path},sampler:samplers.push({input,output,interpolation:'LINEAR'})-1})
  }
  const sources=archer&&name==='Attack'?['Draw','Release']:[archer&&name==='Guard'?'Aim':name]
  g.animations.push({name,channels,samplers,extras:{contact:name==='Attack'?.6:null,motion:sources.map(key=>motion[key].source)}})
 }
 g.buffers[0].byteLength=bytes
 g.asset.generator='Chakravyuha • Kaurava rig compiler'
 const json=Buffer.from(JSON.stringify(g))
 const pad=Buffer.alloc((4-json.length%4)%4,32)
 const size=28+json.length+pad.length+bytes
 const header=Buffer.from(new Uint32Array([0x46546c67,2,size,json.length+pad.length,0x4e4f534a]).buffer)
 const bin=Buffer.from(new Uint32Array([bytes,0x004e4942]).buffer)
 const out=Buffer.concat([header,json,pad,bin,...data])
 assert.equal(out.length,size)
 fs.writeFileSync('../assets/Enemies/'+(vanguard?'Vanguard-':'')+model+'.glb',out)
}
for(const a of (vanguard?[false]:[false,true]))for(const b of [false,true])build(a,b)

