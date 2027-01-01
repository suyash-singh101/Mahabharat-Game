// Smooth subpixel coverage for short curved hairs. Width is specified at
// the root in metres. Keep the integral of the strand as the camera recedes.
import * as T from 'three'

// Keep the live callbacks outside the builder. Capturing its scope pins
// every JS strand and expression array alongside the finished GPU data.
function animateFibres(mesh,tex){
 const m=mesh.material
 if(tex){
  m.addEventListener('dispose',()=>tex.dispose())
  // A saved pose can share this material with a moving soldier.
  m.onBeforeRender=(renderer,scene,camera,g,o)=>{
   m.uniforms.shape.value=o.morphTargetInfluences??mesh.morphTargetInfluences
   m.uniforms.height.value=renderer.getRenderTarget()?.height??renderer.domElement.height
   m.uniformsNeedUpdate=true
  }
 }else mesh.onBeforeRender=renderer=>{m.uniforms.height.value=renderer.getRenderTarget()?.height??renderer.domElement.height}
}

export function filaments(name,base,shine,owner,rigidRoots=false){
 const points=[],direction=[],measure=[],indices=[],roots=[],deltas=[]
 const nShapes=owner?.morphTargetInfluences?.length??0
 // A ribbon has two edges but only one moving centre. Long bristles
 // inherit a single root. Adjacent eyebrow hairs can share a follicle.
 const addresses=new WeakMap()
 function store(expression,i,station){
  if(station&&addresses.has(station))return addresses.get(station)
  const id=deltas.length/(4*nShapes)
  for(let k=0;k<nShapes;k++){
   const d=expression(i,k)
   deltas.push(d.x,d.y,d.z,0)
  }
  if(station)addresses.set(station,id)
  return id
 }
 const t=new T.Vector3()
 function strand(curve,width,amount,variant,expression,stations){
  const n=curve.length-1
  const first=rigidRoots&&nShapes?store(expression,0):0
  for(let i=0;i<=n;i++){
   const p=curve[i],id=points.length/3,u=i/n
   const root=rigidRoots||!nShapes?first:store(expression,i,stations?.[i])
   t.copy(curve[Math.min(n,i+1)]).sub(curve[Math.max(0,i-1)]).normalize()
   for(const s of [-1,1]){
    if(rigidRoots||stations)roots.push(root)
    points.push(p.x,p.y,p.z)
    direction.push(t.x,t.y,t.z)
    measure.push(s*width*.5*(1-.96*Math.pow(u,1.5)),amount,variant,u)
   }
   if(i)indices.push(id-2,id-1,id,id,id-1,id+1)
  }
 }
 function finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('fibreAxis',new T.Float32BufferAttribute(direction,3))
  g.setAttribute('fibre',new T.Float32BufferAttribute(measure,4))
  g.setIndex(indices)
  const m=new T.ShaderMaterial({
   name,transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
   uniforms:{ink:{value:new T.Vector3(...base)},gloss:{value:new T.Vector3(...shine)},height:{value:1080}},
   vertexShader:`
    #include <common>
    #include <morphtarget_pars_vertex>
    attribute vec3 fibreAxis;
    attribute vec4 fibre;
    uniform float height;
    uniform vec3 ink,gloss;
    varying vec4 arc;
    varying float across;
    void main(){
     #include <begin_vertex>
     #include <morphtarget_vertex>
     vec4 p=modelViewMatrix*vec4(transformed,1.);
     vec3 a=normalize(mat3(modelViewMatrix)*fibreAxis);
     vec3 v=normalize(-p.xyz);
     vec3 l=mat3(viewMatrix)*vec3(.294,.149,-.944);
     float width=abs(fibre.x)*length(modelMatrix[0].xyz);
     float size=max(1.e-8,-2.*p.z/(height*projectionMatrix[1][1]));
     float hw=max(width,.67*size);
     float h=dot(normalize(l+v),a);
     float spec=exp(-h*h*46.)*(.22+.78*max(.0,dot(-v,l)));
     float hue=min(1.,fibre.z);
     vec3 melanin=ink*(.7+.55*hue)*(.8+.25*fibre.w);
     #ifdef GROWN
      float sun=clamp(dot(l,normalize(mat3(modelViewMatrix)*vec3(position.x,0.,position.z)))+.05,0.,1.);
      melanin+=vec3(.18,.125,.097)*(max(0.,fibre.z-1.))*(.41+.99*sun);
      melanin*=.76+.55*fibre.w+.49*sun;
      spec+=sun*.113;
     #endif
     arc=vec4(melanin+gloss*spec*(.29+.71*fibre.z),fibre.y*(width/hw));
     vec3 acrossAxis=cross(a,v);
     across=sign(fibre.x);
     p.xyz+=across*hw*acrossAxis*inversesqrt(dot(acrossAxis,acrossAxis)+1.e-9);
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    varying vec4 arc;
    varying float across;
    void main(){
     float alpha=arc.a*(1.-smoothstep(.42,1.,abs(across)));
     gl_FragColor=vec4(arc.rgb,min(1.,1.31*alpha));
    }`
  })
  const mesh=new T.Mesh(g,m)
  mesh.name=name
  mesh.frustumCulled=false
  if(deltas.length){
   if(roots.length){
    if(roots.length!==points.length/3)throw Error('Inconsistent follicle addressing')
    g.setAttribute('follicle',new T.Float32BufferAttribute(roots,1))
   }
   const rows=Math.ceil(deltas.length/4096)
   const data=new Float32Array(4096*rows)
   data.set(deltas)
   const tex=new T.DataTexture(data,1024,rows,T.RGBAFormat,T.FloatType)
   tex.needsUpdate=true
   animateFibres(mesh,tex)
   mesh.morphTargetInfluences=owner.morphTargetInfluences
   mesh.morphTargetDictionary=owner.morphTargetDictionary
   m.defines={EXPRESSIONS:nShapes}
   if(rigidRoots)m.defines.GROWN=1
   m.uniforms.follicles={value:tex}
   m.uniforms.shape={value:mesh.morphTargetInfluences}
   m.vertexShader=`uniform highp sampler2D follicles;
   uniform float shape[EXPRESSIONS];
   ${roots.length?'attribute float follicle;':''}
`+m.vertexShader.replace('#include <morphtarget_vertex>',`
    int first=${roots.length?'int(follicle)':'(gl_VertexID>>1)'}*EXPRESSIONS;
    for(int i=0;i<EXPRESSIONS;i++){
     if(shape[i]==0.)continue;
     int ix=first+i;
     transformed+=shape[i]*texelFetch(follicles,ivec2(ix&1023,ix>>10),0).xyz;
    }`)
  }else animateFibres(mesh)
  return mesh
 }
 return {strand,finish}
}
