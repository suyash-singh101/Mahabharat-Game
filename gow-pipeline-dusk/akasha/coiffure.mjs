import {yieldTask} from './loading.mjs'
// Convert the painted hair ribbons to smooth root-to-tip guides. A UV
// derivative measured per pixel changes discontinuously on each triangle.
// Explicit tangents keep the two anisotropic highlights continuous at seams.
import * as T from 'three'
import {fineHair} from './fine-hair.mjs'
import {condition,separateHair} from './locks.mjs'
import {browGroom,taper,undercoat} from './tips.mjs'
const v=()=>new T.Vector3()
const {sin,cos,PI}=Math
function groom(g){
 if(g.attributes.coil)return
 const {position:p,uv}=g.attributes,t=new T.BufferAttribute(new Float32Array(p.count*3),3)
 const guide=v(),a=v(),b=v(),c=v(),s=v(),d=v()
 for(let k=0;k<g.index.count;k+=3){
  const i=g.index.getX(k),j=g.index.getX(k+1),l=g.index.getX(k+2)
  a.fromBufferAttribute(p,i)
  b.fromBufferAttribute(p,j).sub(a)
  c.fromBufferAttribute(p,l).sub(a)
  const x=uv.getX(j)-uv.getX(i),y=uv.getX(l)-uv.getX(i)
  const det=x*(uv.getY(l)-uv.getY(i))-y*(uv.getY(j)-uv.getY(i))
  guide.copy(c).multiplyScalar(x).addScaledVector(b,-y).multiplyScalar(Math.sign(det)).normalize()
  for(const id of [i,j,l]){
   s.fromBufferAttribute(t,id).add(guide)
   t.setXYZ(id,s.x,s.y,s.z)
  }
 }
 for(let i=0;i<p.count;i++){
  d.fromBufferAttribute(t,i).normalize()
  t.setXYZ(i,d.x,d.y,d.z)
 }
 g.setAttribute('coil',t)
}

// Fine, individually bent flyaways follow the same two animated morphs as
// the dense groom. Each strip is expanded perpendicular to its projected
// tangent. Conserve coverage when its physical width is smaller than a pixel.
function looseHair(source,bridge,resources){
 const g=source.geometry,{position:p,coil,uv}=g.attributes
 if(!g.morphTargetsRelative||!g.morphAttributes.position?.length)return
 const rows=[],out=[],directions=[],bands=[],tri=[],morph=g.morphAttributes.position.map(()=>[])
 for(let i=0;i<p.count;){
  const start=i,y=uv.getY(i)
  while(i<p.count&&Math.abs(uv.getY(i)-y)<1.e-5)i++
  rows.push({start,end:i,y})
 }
 let seed=342674
 const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
 const origin=new T.Vector3(0,1.676,-.012),range=v(),avg=v(),flow=v(),side=v(),point=v(),tmp=v()
 for(let i=0;i<rows.length;){
  let end=i+1
  while(end<rows.length&&rows[end].y>rows[end-1].y)end++
  const guide=rows.slice(i,end)
  i=end
  if(guide.length<9)continue
  const centre=guide[Math.floor(guide.length*.54)]
  avg.fromBufferAttribute(p,Math.floor((centre.start+centre.end)*.5)).sub(origin)
  if(avg.length()<.112||avg.y<-.064)continue
  const chances=avg.length()>.126?2:1
  for(let j=0;j<chances;j++){
   const u=rng(),phase=rng()*2*PI,w=.041+rng()*.045,length=.006+.018*rng()
   const points=[]
   for(let r=0;r<guide.length;r++){
    const {start,end}=guide[r],id=start+Math.floor((end-start)*u)
    const f=r/(guide.length-1),weight=sin(f*PI*.84)*(.45+.7*f)
    point.fromBufferAttribute(p,id)
    range.copy(point).sub(origin).normalize()
    flow.fromBufferAttribute(coil,id)
    side.crossVectors(flow,range).normalize()
    point.addScaledVector(range,length*weight*(.63+.32*sin(6*f+phase))-.004*(1-f))
    point.addScaledVector(side,.0058*weight*sin(10*f+phase))
    point.x+=.011*f*f*sin(phase)
    point.y-=.007*f*f
    points.push({point:point.clone(),id})
   }
   for(let r=0;r<points.length;r++){
    const {point:cur,id}=points[r],f=r/(points.length-1),idx=out.length/3
    flow.copy((points[r+1]??points[r]).point).sub((points[r-1]??points[r]).point).normalize()
    for(const sign of [-1,1]){
     out.push(cur.x,cur.y,cur.z)
     directions.push(flow.x,flow.y,flow.z)
     bands.push(sign*w*(1-.91*f*f),f,phase)
     for(let k=0;k<morph.length;k++){
       tmp.fromBufferAttribute(g.morphAttributes.position[k],id)
       morph[k].push(tmp.x,tmp.y,tmp.z)
     }
    }
    if(r)tri.push(idx-2,idx-1,idx,idx,idx-1,idx+1)
   }
  }
 }
 if(!tri.length)return
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(out,3))
 geometry.setAttribute('along',new T.Float32BufferAttribute(directions,3))
 geometry.setAttribute('bend',new T.Float32BufferAttribute(bands,3))
 geometry.morphTargetsRelative=true
 geometry.morphAttributes.position=morph.map(a=>new T.Float32BufferAttribute(a,3))
 geometry.setIndex(tri)
 const sun=bridge.sunLight.position.clone().sub(bridge.sunLight.target.position).normalize()
 const material=new T.ShaderMaterial({
  name:'Wind through the curls',depthWrite:false,transparent:true,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{sun:{value:sun},windowY:{value:900}},
  vertexShader:`
   #include <common>
   #include <morphtarget_pars_vertex>
   attribute vec3 bend,along;
   uniform float windowY;
   uniform vec3 sun;
   varying vec4 lock;
   void main(){
    #include <morphinstance_vertex>
    #include <begin_vertex>
    #include <morphtarget_vertex>
    vec4 p=modelViewMatrix*vec4(transformed,1.);
    vec3 t=normalize(mat3(modelViewMatrix)*along);
    vec3 v=normalize(-p.xyz);
    vec3 b=normalize(cross(t,v));
    vec3 light=mat3(viewMatrix)*sun;
    float unitPerPx=-2.*p.z/(windowY*projectionMatrix[1][1]);
    float width=.001*abs(bend.x);
    float halfWidth=max(width,.62*unitPerPx);
    float backlight=pow(max(dot(-v,light),0.),4.);
    float shine=pow(max(1.-abs(dot(normalize(light+v),t)),0.),4.);
    float dyed=.66+.33*sin(bend.z);
    vec3 brown=vec3(.014,.008,.006)*dyed;
    brown+=vec3(.082,.051,.037)*shine*(.10+.82*backlight)+vec3(.057,.022,.009)*backlight;
    lock=vec4(brown,.89*width/halfWidth);
    p.xyz+=b*(sign(bend.x)*halfWidth);
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`varying vec4 lock; void main(){gl_FragColor=lock;}`
 })
 const hair=new T.Mesh(geometry,material)
 hair.userData.portraitPiece='whorls'
 hair.name='Abhimanyu • flyaway strands'
 hair.frustumCulled=false
 hair.morphTargetInfluences=source.morphTargetInfluences
 hair.morphTargetDictionary=source.morphTargetDictionary
 hair.onBeforeRender=renderer=>{material.uniforms.windowY.value=renderer.getRenderTarget()?.height??renderer.domElement.height}
 resources.remember(material);source.parent.add(hair)
}

export async function groomPortrait(model,bridge,resources){
 const wisps=[],locks=[]
 let crown,brows,face
 model.traverse(o=>{
  if(o.userData.portraitPiece==='face')face=o
  if(o.userData.portraitPiece==='cap')undercoat(o)
  if(o.userData.portraitPiece==='brows')brows=o
  if(o.userData.portraitPiece==='wisps')wisps.push(o)
  if(o.userData.portraitPiece!=='waves')return
  locks.push(o)
 })
 for(const o of locks){
  await yieldTask()
  taper(o.geometry)
  await condition(o.geometry)
  groom(o.geometry)
  if(!crown||crown.geometry.attributes.position.count<o.geometry.attributes.position.count)crown=o
 }
 for(const o of wisps){await condition(o.geometry);separateHair(o,resources)}
 await yieldTask()
 if(brows&&face)browGroom(brows,resources,face)
 if(crown){
   await yieldTask()
   looseHair(crown,bridge,resources)
   await yieldTask()
   await fineHair(locks,crown,bridge,resources)
 }
}
