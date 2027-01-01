import {AdditiveBlending,BufferGeometry,Camera,Mesh,PlaneGeometry,Points,Scene,ShaderMaterial,StaticDrawUsage,WebGLRenderTarget} from 'three'

// During a long cut the field is dormant. Walk just the CPU streams the
// field will write or compact again. Static vertex buffers already live on
// the GPU. Never render a second scene or step the actors during the film.
function streams(root){
 const seen=new Set(),buffers=[]
 function add(attr){
   const a=attr?.array
   if(!a||!a.byteLength||seen.has(a))return
   seen.add(a)
   buffers.push(new Uint8Array(a.buffer,a.byteOffset,a.byteLength))
 }
 root.traverse(o=>{
   if(!o.isMesh)return
   if(o.isInstancedMesh){add(o.instanceMatrix);add(o.instanceColor)}
   for(const a of Object.values(o.geometry.attributes)){
     if(a.isInstancedBufferAttribute||a.usage!==StaticDrawUsage)add(a)
   }
 })
 return buffers
}

export function fieldReadAhead(scene,facial){
 let pending=null,cut,buffers,faces
 let page=0,offset=0,turn=0
 const sample=new Uint8Array(256)
 function idle(deadline){
   pending=null
   if(!cut||cut.returning||cut.released||cut.paused||deadline.timeRemaining()<3)return
   if(!buffers){
     buffers=streams(scene)
     // The opening rides with the driver. The gate and the order
     // also bring archers into the foreground. Other returns are on foot.
     const next=cut.film.next
     const ride=next==='crossfire'||next==='six'
     faces=(facial?.faces.actors??[]).filter(a=>a.kind==='hero'||
       (ride||next==='charge'?a.kind==='driver'||ride&&a.kind==='archer':a.kind==='guard'))
       .map(a=>a.rig?.readAhead).filter(Boolean)
     return
   }
   const end=performance.now()+.6
   if(faces.length&&turn++%2===0){
     faces[(turn>>1)%faces.length](end)
     return
   }
   for(let i=0;i<sample.length&&page<buffers.length;i++){
     const a=buffers[page]
     sample[i]=a[offset]
     offset+=4096
     if(offset>=a.length){offset=0;page++}
     if((i&15)===15&&performance.now()>=end)break
   }
   if(page===buffers.length)page=0
 }
 function stop(){
   if(pending!==null)cancelIdleCallback(pending)
   pending=cut=buffers=faces=null
   page=offset=turn=0
 }
 function schedule(c){
   if(cut&&cut!==c)stop()
   if(typeof requestIdleCallback!=='function'||!c||pending!==null||c.pending||c.card||
     c.returning||c.paused||c.released||!c.film.next||c.film.rest.length||c.duration-c.at>5)return
   cut=c
   pending=requestIdleCallback(idle)
 }
 return {schedule,stop}
}

// A fitted caparison has a quarter of a million vertices. Read one point
// per 128, borrowing the original GPU buffers. No skinning, simulation,
// full mesh draw, change to the live index, or duplicate attribute storage.
function sampleArmour(source){
 const a=source.attributes
 if(!a.position||!a.normal||!a.uv||!a.color||!a.finishFrame||!a.skinWeight)return
 const g=new BufferGeometry()
 g.setAttribute('position',a.position).setAttribute('normal',a.normal).setAttribute('uv',a.uv)
 g.setAttribute('pigment',a.color).setAttribute('frame',a.finishFrame).setAttribute('weights',a.skinWeight)
 const samples=[]
 for(let i=0;i<a.position.count;i+=128)samples.push(i)
 g.setIndex(samples)
 const mat=new ShaderMaterial({
   depthTest:false,depthWrite:false,transparent:true,blending:AdditiveBlending,
   vertexShader:`attribute vec3 pigment;
     attribute vec4 frame,weights;
     varying vec3 value;
     void main(){
       int n=gl_VertexID/128;
       gl_Position=vec4((vec2(n%64,n/64)+.5)/32.-1.,0.,1.);
       gl_PointSize=1.;
       value=position+normal+pigment+frame.xyz+weights.xyz+vec3(uv,0.);
     }`,
   fragmentShader:'varying vec3 value;void main(){gl_FragColor=vec4(fract(value),1.);}'
 })
 const points=new Points(g,mat)
 points.frustumCulled=false
 return points
}

// Bull follows Crossfire without a film. The OS can evict already-uploaded
// maps during the ride. Sample the elephant and mahout once per second in
// one small offscreen pass. Include the mips used during the approach as
// well as the fine detail used for the close-up.
export function bullMaps(renderer,fight){
 const maps=new Set(),armour=new Set()
 for(const {group} of fight.foes.slice(4)){
   const kit=group.getObjectByName('Chased caparison')
   if(kit)armour.add(kit.geometry)
   for(const name of ['Gaja • war elephant','Sumitra_Body']){
     const m=group.getObjectByName(name)?.material
     if(m)for(const t of [m.map,m.normalMap,m.bumpMap,m.roughnessMap,m.metalnessMap]){
       if(t)maps.add(t)
     }
   }
 }
 if(!maps.size)return ()=>{}
 const target=new WebGLRenderTarget(64,64,{depthBuffer:false})
 const batch=new Scene(),camera=new Camera(),layers=[...maps]
 const mat=new ShaderMaterial({
   uniforms:{sheets:{value:layers}},depthTest:false,depthWrite:false,
   vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`varying vec2 vUv;
     uniform sampler2D sheets[${layers.length}];
     void main(){
       vec4 sum=vec4(0.);
       ${layers.map((_,i)=>`sum+=textureLod(sheets[${i}],vUv,0.)+
         textureLod(sheets[${i}],vUv,1.)+textureLod(sheets[${i}],vUv,2.)+textureLod(sheets[${i}],vUv,3.);`).join('\n')}
       gl_FragColor=sum/${4*layers.length}.;
     }`
 })
 const mesh=new Mesh(new PlaneGeometry(2,2),mat)
 mesh.frustumCulled=false
 batch.add(mesh)
 for(const g of armour){
   const points=sampleArmour(g)
   if(points)batch.add(points)
 }
 let due=0
 return (force=true)=>{
   const now=performance.now()
   if(!force&&now<due)return
   const saved=renderer.getRenderTarget()
   try{
     renderer.setRenderTarget(target)
     renderer.render(batch,camera)
     due=now+1000
   }finally{renderer.setRenderTarget(saved)}
 }
}
