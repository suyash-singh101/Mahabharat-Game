import fs from 'node:fs'
import * as T from 'three'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {execFileSync} from 'node:child_process'
const V=(...a)=>new T.Vector3(...a)
const dims=330,h=280, cols=5
const W=dims*cols,H=h*4
const pixels=Buffer.alloc(W*H*3),depth=new Float32Array(W*H)
depth.fill(-100)
for(let i=0;i<W*H;i++)pixels.set(i%W%dims===0||Math.floor(i/W)%h===0?[122,103,83]:Math.floor(i/W)%h>h-36?[81,76,64]:[37,41,43],i*3)
const frames=[['Guard',0],['Attack',.32],['Attack',.6],['Hit',.18],['Fall',1.444]]
function render(mesh,row,col){
 const p=mesh.geometry.attributes.position,colors=mesh.geometry.attributes.color
 const yaw=col===0?.23:col===1?-1.1:col===2?-1.47:col===3?.78:-1.22
 const zoom=col===4?117:col===2&&row<2?104:125
 const aim=V(0,.858,col===4?-.65:col===2&&row<2?.44:0)
 const right=V(Math.cos(yaw),0,-Math.sin(yaw)),toward=V(Math.sin(yaw),.18,Math.cos(yaw)).normalize(),up=toward.clone().cross(right)
 const proj=[],c=[]
 const point=V()
 for(let i=0;i<p.count;i++){
  mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).sub(aim)
  proj.push(V(dims*(col+.5)+point.dot(right)*zoom,h*(row+.5)-point.dot(up)*zoom,point.dot(toward)))
  c.push(V().fromBufferAttribute(colors,i))
 }
 const indices=mesh.geometry.index.array
 const ba=V(),ca=V(),n=V(),sun=V(-.39,-.6,.63).normalize()
 for(let f=0;f<indices.length;f+=3){
  const i=indices[f],j=indices[f+1],k=indices[f+2],a=proj[i],b=proj[j],g=proj[k]
  ba.subVectors(b,a);ca.subVectors(g,a)
  const area=ba.x*ca.y-ca.x*ba.y
  if(Math.abs(area)<.01)continue
  // Convert the projected normal to the direction of the light.
  ba.z*=zoom;ca.z*=zoom;n.crossVectors(ba,ca).normalize()
  const light=.39+.96*Math.max(0,n.dot(sun)*(area<0?-1:1))
  const x0=Math.max(col*dims,Math.floor(Math.min(a.x,b.x,g.x))),x1=Math.min((col+1)*dims-1,Math.ceil(Math.max(a.x,b.x,g.x)))
  const y0=Math.max(row*h,Math.floor(Math.min(a.y,b.y,g.y))),y1=Math.min((row+1)*h-1,Math.ceil(Math.max(a.y,b.y,g.y)))
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const v=((x-a.x)*ca.y-(y-a.y)*ca.x)/area,w=(ba.x*(y-a.y)-ba.y*(x-a.x))/area,u=1-v-w
   if(v<0||w<0||u<0)continue
   const z=u*a.z+v*b.z+w*g.z,o=y*W+x
   if(depth[o]>=z)continue
   depth[o]=z
   for(let d=0;d<3;d++)pixels[o*3+d]=Math.min(255,255*Math.sqrt(light*(c[i].getComponent(d)*u+c[j].getComponent(d)*v+c[k].getComponent(d)*w)))
  }
 }
}
const stats={}
for(const [row,model] of ['Spearman-A','Spearman-B','Archer-A','Archer-B'].entries()){
 const file=fs.readFileSync('../assets/Enemies/'+model+'.glb')
 const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
 const s=gltf.scene,mixer=new T.AnimationMixer(s),meshes=[],summary=stats[model]={}
 s.traverse(o=>{if(o.isMesh)meshes.push(o)})
 const at=key=>s.getObjectByName(key).getWorldPosition(V())
 const fmt=p=>p.toArray().map(v=>+v.toFixed(4))
 const body=meshes.find(m=>m.isSkinnedMesh)
 assert.ok(body);for(const b of body.skeleton.bones)b.userData.restLength=b.position.length()
 for(const clip of gltf.animations){
  const action=mixer.clipAction(clip).setLoop(T.LoopOnce,1)
  action.clampWhenFinished=true;action.play()
  function seek(t){
   action.paused=true;action.time=t;mixer.update(0);s.updateMatrixWorld(true);body.skeleton.update()
  }
  for(const [col,[name,t]] of frames.entries()){
   if(clip.name!==name)continue
   seek(t); for(const mesh of meshes)render(mesh,row,col)
  }
  if(clip.name==='Attack'){
   seek(.60)
   const track=row<2?['SpearTip','SpearTail','HandR','ShieldBoss']:['ArrowTip','HandR','HandL']
   summary.contact=Object.fromEntries(track.map(k=>[k,fmt(at(k))]))
  }
  let maxReach=1,minFloor=1,minBody=1,peak=0,prev=null,feet=null,footSlide=0,peakBody=0
  const p=V()
  for(let f=0;f<=Math.round(clip.duration*60);f++){
   seek(f/60)
   const positions=[]
   body.skeleton.bones.forEach(b=>{
    const position=b.getWorldPosition(V())
    if(prev){
     const speed=position.distanceTo(prev[positions.length]);peak=Math.max(peak,speed)
     if(!['Arrow','String'].includes(b.name))peakBody=Math.max(peakBody,speed)
    }
    positions.push(position)
    assert.ok(position.toArray().every(Number.isFinite))
    if(/^(Hand|Foot).$/.test(b.name))maxReach=Math.max(maxReach,b.position.length()/b.userData.restLength)
   })
   prev=positions
   if(clip.name!=='Fall'){
    const ankles=[at('FootL'),at('FootR')]
    feet??=ankles
    footSlide=Math.max(footSlide,ankles[0].distanceTo(feet[0]),ankles[1].distanceTo(feet[1]))
   }
   for(const mesh of meshes)for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld)
    minFloor=Math.min(minFloor,p.y)
    if(mesh===body)minBody=Math.min(minBody,p.y)
   }
  }
  summary[clip.name]={minFloor:+minFloor.toFixed(4),minBody:+minBody.toFixed(4),maxReach:+maxReach.toFixed(3),peak:+peak.toFixed(4),peakBody:+peakBody.toFixed(4),ankleDrift:+footSlide.toFixed(6),endHead:fmt(at('Head'))}
  assert.ok(minFloor>-.001,model+' ground penetration in '+clip.name+' '+minFloor)
  assert.ok(footSlide<.0001,model+' sliding foot in '+clip.name)
  assert.ok(peakBody<.105,model+' IK pop in '+clip.name)
  assert.ok(maxReach<1.005,model+' reach mismatch in '+clip.name)
  if(clip.name==='Fall')assert.ok(at('Head').y<.31&&at('Head').z<-.94)
  if(clip.name==='Attack'){
   const marker=row<2?'SpearTip':'ArrowTip'
   const target=row<2?[0,1.22,1.96]:[-.059,1.39,.959]
   assert.ok(V(...summary.contact[marker]).distanceTo(V(...target))<.001)
  }
  action.stop()
 }
 console.log(model,JSON.stringify(summary))
}
fs.writeFileSync('checks.json',JSON.stringify(stats,null,2))
execFileSync('../../.tools/Hunyuan3D-2/.venv/bin/python',['-B','-c',"from PIL import Image; import sys; Image.frombytes('RGB',("+W+","+H+"),sys.stdin.buffer.read()).save('poses.jpg',quality=94)"],{input:pixels})

