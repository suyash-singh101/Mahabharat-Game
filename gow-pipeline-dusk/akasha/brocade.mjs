// Woven silk and metal thread. The two original texture sets stay in
// their tailoring coordinates. The weave is measured in the flat pattern,
// so even a grazing view of a turn keeps the grain stuck to the fibres.
import * as T from 'three'
import {sampler,fluting,clothNormals} from './cloth-grid.mjs'
const {sin,cos,min,max,floor,PI}=Math
const {smoothstep}=T.MathUtils
const V=()=>new T.Vector3()
const tau=PI*2

function textile(src,bridge,wrap){
 const m=src.clone()
 m.name=wrap?'Indigo • gathered silk':'Madder • figured silk'
 delete m.userData._giInjected
 for(const tex of [m.map,m.roughnessMap,m.normalMap])if(tex)tex.anisotropy=12
 m.side=T.DoubleSide
 bridge?.injectGI(m,{sss:0,rimSpec:.012,bounceBoost:1.07})
 const compile=m.onBeforeCompile,key=m.customProgramCacheKey()
 m.customProgramCacheKey=()=>key+'|silk.3.'+wrap
 m.onBeforeCompile=function(s,r){
  compile.call(this,s,r)
  const vary='varying vec2 vWarp;\n'
  s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vWarp=uv;
  `)
  s.fragmentShader=vary+`
   float spin(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
    v+=dot(v,v.yzx+19.19);
    return fract((v.x+v.y)*v.z);
   }
   float slub(vec2 p){
    vec2 q=floor(p),uv=fract(p);uv=uv*uv*(3.-2.*uv);
    return mix(mix(spin(q),spin(q+vec2(1.,0.)),uv.x),
               mix(spin(q+vec2(0.,1.)),spin(q+1.),uv.x),uv.y)-.5;
   }
  `+s.fragmentShader.replace('#include <lights_physical_fragment>',`
    float rim=min(1.-vWarp.x,vWarp.x);
    vec2 dye=vWarp*vec2(${wrap?'1800.,430.':'245.,515.'});
    float band=smoothstep(.27,.72,metalnessFactor);
    float diffuseWeft=slub(dye*vec2(.55,.063));
    float twist=slub(dye*vec2(.079,1.53));
    float low=slub(dye*.064)+.47*slub(.017*dye);
    float gap=max(fwidth(dye.x),fwidth(dye.y));
    float fine=1.-smoothstep(.246,1.72,gap);
    vec2 thread=dye*vec2(7.66,8.77);
    float comb=sin(thread.x+.23*sin(thread.y))*cos(thread.y);
    float wear=.5*twist+.48*diffuseWeft;
    float pile=dot(normal,normalize(vViewPosition));
    float under=1.-smoothstep(.765,.997,vWarp.y);
    float dust=(1.-smoothstep(.0,.15,vWarp.y+.143*low))*(1.-band);
    diffuseColor.rgb*=mix(.44,1.,under)*(1.+.186*low+(.17+.55*fine)*wear+.16*fine*comb);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.113,.063,.031)*(.94+low),dust*.245);
    roughnessFactor=clamp(roughnessFactor+.09*low+.18*fine*wear+.035*dust,.243,.795);
    vec3 ax=dFdx(-vViewPosition),ay=dFdy(-vViewPosition);
    vec3 across=(ax*dFdy(dye.y)-ay*dFdx(dye.y));
    across*=inversesqrt(dot(across,across)+1.e-15);
    vec3 strand=cross(normal,across);
    normal=normalize(normal+fine*.107*(across*cos(thread.x)+strand*sin(thread.y)));
    #include <lights_physical_fragment>
   `).replace('#include <opaque_fragment>',`
    float edgePile=pow(1.-clamp(pile,.0,1.),4.);
    vec3 lint=${wrap?'vec3(.029,.019,.039)':'vec3(.071,.024,.011)'};
    outgoingLight+=lint*edgePile*(1.-band)*(.68+diffuseWeft)*under;
    #include <opaque_fragment>
   `)
 }
 return m
}

// A four-knot B-spline with the outer knots reflected at the two ends
// so the surface interpolates both the belt and the silhouette.
function basis(p,n,wrap){
 const i=floor(p),a=p-i,b=a*a,c=a*b
 const q=[(1.-a)**3/6,(4.-6.*b+3.*c)/6,(1.+3*a+3*b-3*c)/6,c/6]
 const w=new Map()
 for(let k=0;k<4;k++){
   let z=i-1+k
   const h=q[k]
   if(!h)continue
   if(wrap)z=(z+n)%n
   if(z<0||z>n){
    const cap=z<0?0:n
    w.set(cap,(w.get(cap)||0)+2*h)
    const r=2*cap-z
    w.set(r,(w.get(r)||0)-h)
   }else w.set(z,(w.get(z)||0)+h)
 }
 return w
}

function braid(mesh,bridge,wrap,U,L){
 // Closed braid round the gathered hem, a pair of raised cords down
 // either side of the central fall and a scalloped border at its tip.
 const courses=[],indices=[],shades=[],rotate=[]
 const radial=8
 let size=0
 function seam(count,route,radius,phase){
   const base=size
   for(let i=0;i<=count;i++){
    const a=route(i),b=route(max(i-1,0)),c=route(min(i+1,count))
    courses.push({a,b,c})
    for(let j=0;j<radial;j++){
     const theta=tau*j/radial
     const g=.71+.172*cos(theta*2+i*1.69+phase)+.077*sin(17*i+theta*5)
     const r=radius*(1.+.086*cos(2*theta+(phase+i*1.69)))
     rotate.push(r*cos(theta),r*sin(theta))
     shades.push(g,.486*g,.108*g)
     if(i){
      const first=base+(i-1)*radial
      const s=first+j,e=first+(j+1)%radial
      indices.push(s,e,s+radial,s+radial,e,e+radial)
     }
    }
    size+=radial
   }
 }
 const wide=U+1
 seam(U,i=>L*wide+i,wrap?.00236:.0021,0)
 const inset=Math.max(1,Math.round(U*4/84))
 if(!wrap)for(const x of [0,inset,U-inset,U])seam(L,j=>j*wide+x,x%U===0?.002:.00119,x)
 const g=new T.BufferGeometry()
 const vtx0=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage)
 const vtx1=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage)
 const nor0=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage)
 const nor1=new T.BufferAttribute(new Float32Array(size*3),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',vtx0)
 g.setAttribute('normal',nor0)
 g.setAttribute('color',new T.Float32BufferAttribute(shades,3))
 g.setIndex(indices)
 g.userData.pingPongPos=true
 const mat=new T.MeshStandardMaterial({name:'Zari • twisted cord',vertexColors:true,roughness:.384,metalness:.797,side:T.DoubleSide})
 bridge?.injectGI(mat,{sss:0,rimSpec:.017,bounceBoost:1})
 const edge=new T.Mesh(g,mat)
 edge.name='Silk • gold return'
 edge.renderOrder=-3;edge.castShadow=edge.receiveShadow=true;edge.frustumCulled=false
 mesh.add(edge)
 return (xyz,nor)=>{
   const prevPos=g.attributes.position
   const nextPos=prevPos===vtx0?vtx1:vtx0
   const nextNor=g.attributes.normal===nor0?nor1:nor0
   g.attributes.position=nextPos
   g.attributes.normal=nextNor
   const dst=nextPos.array,pa=xyz.array,na=nor.array
   let k=0
   for(let ci=0;ci<courses.length;ci++){
    const {a,b,c}=courses[ci]
    const a3=a*3,b3=b*3,c3=c*3
    const nx=na[a3],ny=na[a3+1],nz=na[a3+2]
    const px=pa[a3]+nx*.00087,py=pa[a3+1]+ny*.00087,pz=pa[a3+2]+nz*.00087
    let tx=pa[c3]-pa[b3],ty=pa[c3+1]-pa[b3+1],tz=pa[c3+2]-pa[b3+2]
    const tl=1/(Math.sqrt(tx*tx+ty*ty+tz*tz)||1)
    tx*=tl;ty*=tl;tz*=tl
    let ux=ty*nz-tz*ny,uy=tz*nx-tx*nz,uz=tx*ny-ty*nx
    const ul=1/(Math.sqrt(ux*ux+uy*uy+uz*uz)||1)
    ux*=ul;uy*=ul;uz*=ul
    for(let j=0;j<radial;j++){
     const r0=rotate[2*k],r1=rotate[2*k+1],o=k*3
     dst[o]=px+nx*r0+ux*r1
     dst[o+1]=py+ny*r0+uy*r1
     dst[o+2]=pz+nz*r0+uz*r1
     k++
    }
   }
   nextPos.needsUpdate=true
   if(g.attributes.priorPosition)g.attributes.priorPosition=prevPos
   clothNormals(g)
 }
}

export function brocade(root,src,bridge,wrap,W,H){
 const width=wrap?W:W+1
 const u0=wrap?196:42,v0=wrap?28:29
 const U=wrap?256:64,L=wrap?36:44,wide=U+1,count=wide*(L+1)
 const g=new T.BufferGeometry(),indices=[],depth=new Float64Array(count),uv=[]
 const xyz=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 const color=new T.BufferAttribute(new Float32Array(count*3),3)
 const srcColor=src.geometry.attributes.color
 const r=V(),c=V()
 const horizontal=Array.from({length:wide},(_,i)=>basis(i*W/U,W,wrap))
 const vertical=Array.from({length:L+1},(_,i)=>basis(i*H/L,H,false))
 for(let j=0;j<=L;j++)for(let i=0;i<=U;i++){
  const u=i/U,t=j/L,k=j*wide+i
  const theta=tau*u
  const fold=wrap?
   .0156*cos(theta*23+1.18*sin(4*theta-3.77*t)+.63*sin(3*theta+11.*t))+
   .0054*sin(theta*46+1.2*sin(theta*4-2.*t)+6.41*t)+.0026*cos(19*theta+9.2*t):
   .00461*sin(21.43*u+1.31*sin(t*5.11))+.0024*cos(39.8*u-4.92*t)
  depth[k]=fold*smoothstep(t,.013,.253)*(.777+.313*t)
  uv.push(u,1.-t)
  const x=i*u0/U,y=(L-j)*v0/L
  c.setScalar(0)
  if(srcColor)for(let b=floor(y);b<=Math.min(v0,Math.ceil(y));b++)for(let a=floor(x);a<=Math.min(u0,Math.ceil(x));a++){
   c.addScaledVector(r.fromBufferAttribute(srcColor,b*(u0+1)+a),(1.-Math.abs(x-a))*(1.-Math.abs(y-b)))
  }
  else c.setScalar(1)
  color.setXYZ(k,c.x,c.y,c.z)
  if(i&&j)indices.push(k-wide-1,k-1,k,k-wide-1,k,k-wide)
 }
 g.setAttribute('position',xyz);g.setAttribute('color',color)
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices)
 g.computeVertexNormals()
 const xyz0=xyz
 const xyz1=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 const nor0=g.attributes.normal.setUsage(T.DynamicDrawUsage)
 const nor1=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 g.userData.pingPongPos=true
 const mat=textile(src.material,bridge,wrap)
 mat.vertexColors=true
 const mesh=new T.Mesh(g,mat)
 mesh.userData.portraitPiece='brocade'
 mesh.name=wrap?'Indigo • gathered hem':'Madder • embroidered fall'
 mesh.castShadow=mesh.receiveShadow=true;mesh.renderOrder=-3;mesh.frustumCulled=false
 root.add(mesh)
 const edge=braid(mesh,bridge,wrap,U,L)
 edge.mesh=mesh.children[0]
 edge.mesh.userData.portraitPiece='brocade'
 src.visible=false
 const sample=sampler(horizontal,vertical,width,H+1)
 const sculpt=fluting(U,L,wrap,g,depth)
 function draw(points,guard){
   const prevPos=g.attributes.position
   const nextPos=prevPos===xyz0?xyz1:xyz0
   const nextNor=g.attributes.normal===nor0?nor1:nor0
   g.attributes.position=nextPos
   g.attributes.normal=nextNor
   sample(points,nextPos)
   sculpt(guard)
   nextPos.needsUpdate=true
   if(g.attributes.priorPosition)g.attributes.priorPosition=prevPos
   clothNormals(g)
   if(wrap){
    const na=nextNor.array
    for(let k=0;k<count;k+=wide){
     const a=k*3,b=(k+U)*3
     let nx=na[a]+na[b],ny=na[a+1]+na[b+1],nz=na[a+2]+na[b+2]
     const l=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
     nx*=l;ny*=l;nz*=l
     na[a]=nx;na[a+1]=ny;na[a+2]=nz
     na[b]=nx;na[b+1]=ny;na[b+2]=nz
    }
   }
   edge(nextPos,nextNor)
 }
 return {mesh,draw}
}
