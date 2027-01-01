import {plainSectors} from './plain-sectors.mjs'
import {indexedNormals} from './cloth-grid.mjs'
import {gameBytes} from '../delivery/client.mjs'
import {yieldTask,sliceBudget} from './loading.mjs'
// One continuous border connects the irregular pressure mesh to the
// regional topography. Rings share their edge vertices. There is no skirt.
import * as T from 'three'
import {hostWorld} from './horizon.mjs'
import {distantAir} from './far-air.mjs'
import {cloudLight} from './shelf.mjs'
const {sin,cos,PI,max,min,abs,floor,round,sqrt,hypot}=Math
const {smoothstep,lerp}=T.MathUtils
export const edge=159
export async function alluvium(){
 const url=T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Nali.bin')
 const binary=await gameBytes(url,true)
 const [n,span,count,stride]=new Uint32Array(binary,0,4)
 const image=new Uint8Array(binary,16,n*n*4)
 const trees=new Float32Array(binary,16+n*n*4,count*stride)
 const ortho=new T.DataTexture(image,n,n)
 ortho.minFilter=T.LinearMipmapLinearFilter
 ortho.magFilter=T.LinearFilter
 ortho.generateMipmaps=true
 ortho.anisotropy=4
 ortho.name='Khadar • silt, growth, sun, relief'
 ortho.needsUpdate=true
 function channel(x,z){
  const u=(x/span+.5)*n-.5,v=(z/span+.5)*n-.5
  const i=floor(u),j=floor(v),k=4*(i+j*n)+3
  return 1+(12.5/255)*lerp(lerp(image[k],image[k+4],u-i),lerp(image[k+4*n],image[k+4*n+4],u-i),v-j)
 }
 function land(x,z,original){
  const r=hypot(x,z)
  const outer=max(abs(x),abs(z))
  if(r<=158)return original
  const a=smoothstep(r,158,181)
  if(outer<557)return lerp(original,channel(x,z),a)
  const v=.5+.24*sin(x*.0093+1.51*sin(.0041*z))+.17*cos(z*.0192-x*.0081)+.081*sin(.0363*z-.0317*x)
  const high=.57+.28*sin(x*.00311+z*.0027)+.25*cos(z*.00481-x*.0039)
  const dunes=4.+8.93*v+smoothstep(r,768,1530)*(8.7*v+16*high+.011*r)-.0000045*r*r
  return outer>622?dunes:lerp(channel(x,z),dunes,smoothstep(outer,557,622))
 }
 return {trees,ortho,span,land,stride}
}

// Triangulate neighbouring rectangular contours by walking the next
// projected breakpoint. The first is the actual border of the game mesh.
export async function delta(field,ground,width,base){
 const p=ground.attributes.position
 const rows=p.count/width
 const positions=[],indices=[]
 const edges=[[],[],[],[]]
 function add(x,y,z){
  const vertex=positions.length/3
  positions.push(x,y,z)
  return vertex
 }
 let i=0,j=0
 while(i<width&&p.getX(i)<-edge)i++
 while(j<rows&&p.getZ(j*width)<-edge)j++
 if(p.getX(i)!==-edge||p.getZ(j*width)!==-edge)throw Error('Pressure grid border drift')
 const w=width-1-i*2,h=rows-1-j*2
 const first=j*width+i
 const origin=[first,first+w,first+w+width*h,first+width*h]
 const step=[1,width,-1,-width]
 for(let s=0;s<4;s++){
  for(let q=0;q<(s%2?h:w);q++){
   const k=origin[s]+step[s]*q,x=p.getX(k),z=p.getZ(k)
   const u=[x,z,-x,-z][s]/edge
   edges[s].push([add(x,p.getY(k),z),u])
  }
 }
 let prev=edges
 // Keep the channel up to 24 triangles across. Grow continuously with
 // distance once the field occupies less than a few hundred pixels.

 const budget=sliceBudget()
 for(let d=edge+.85;d<2080;){
  if(budget())await yieldTask()
  const pitch=d<332?1.78:d<520?3.52:d<658?6.25:d<890?14.1:41.4
  const next=[[],[],[],[]],n=round(2*d/pitch)
  for(let s=0;s<4;s++)for(let q=0;q<n;q++){
   const u=2*q/n-1
   const x=d*[u,1,-u,-1][s],z=d*[-1,u,1,-u][s]
   const y=field.land(x,z,base(x,z))
   next[s].push([add(x,y,z),u])
  }
  for(let s=0;s<4;s++){
   const a=prev[s],b=next[s],t=(s+1)%4
   let x=0,y=0
   while(x<a.length||y<b.length){
    const ax=x===a.length?prev[t][0][0]:a[x][0]
    const by=y===b.length?next[t][0][0]:b[y][0]
    if(y===b.length||x<a.length&&(a[x+1]?.[1]??1)<=(b[y+1]?.[1]??1)){
      const dest=++x===a.length?prev[t][0][0]:a[x][0]
      indices.push(ax,dest,by)
    }else{
      const dest=++y===b.length?next[t][0][0]:b[y][0]
      indices.push(ax,dest,by)
    }
   }
  }
  prev=next
  d+=pitch*.895
 }
 await yieldTask()
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setIndex(indices)
 await yieldTask()
 indexedNormals(geo)
 return geo
}

// Blend the high frequency soil into a common optical boundary on the
// outside of the playing field. Preserve all of the rank shadows at the join.
export const borderLight=/* glsl */`
 vec3 plainMix(vec3 n,vec3 sun,vec3 cloud){
   float up=max(n.y,0.);
   float key=max(0.,dot(n,sun));
   return vec3(.183,.237,.309)*(.54+.46*up)+vec3(1.84,1.27,.76)*cloud*key;
 }
`
export const verge=/* glsl */`
 float borderRad=length(xz);
 if(borderRad>124.){
  vec3 nField=normalize(nonPerturbedNormal*mat3(viewMatrix));
  float daylight=1.;
  #if defined(KURA_HOST) && defined(KURA_SOLAR_SHADOW)
    daylight=hostShadow();
  #endif
  vec3 bare=vec3(.181,.114,.061)*plainMix(nField,uSunDir,cloudSun*daylight)*(.61+.39*daylight);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,bare,smoothstep(124.,159.,borderRad+vSilt.x*(1.-smoothstep(133.,159.,borderRad))*13.));
 }
`

const vertex=/* glsl */`
 varying vec3 w,n;
 void main(){
  w=(modelMatrix*vec4(position,1.)).xyz;
  n=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
 }
`
const light=/* glsl */`
 varying vec3 w,n;
 uniform vec3 uSunDir;
 uniform float uTime,uSpan;
 uniform sampler2D tEarth;
 uniform highp sampler3D uProbeVolume;
 ${cloudLight}
 ${borderLight}
 ${distantAir}
 vec3 towardsSun(vec3 v){return farAir(v);}
 vec3 aerial(vec3 col,vec3 eye,float m){
   float height=max(.0,cameraPosition.y-9.);
   float range=max(0.,length(w.xz-cameraPosition.xz)-186.);
   float path=range/(1.+height*.00183);
   float extinction=1.-exp(-.00241*path*smoothstep(0.,329.,range));
   extinction=mix(extinction,1.,smoothstep(681.,1452.,m));
   return mix(col,towardsSun(-eye),extinction*smoothstep(159.,241.,length(w.xz)));
 }
`
const plain=/* glsl */`
 ${light}
 ${hostWorld}
 void main(){
  vec2 xz=w.xz;
  float border=max(abs(xz.x),abs(xz.y));
  vec2 st=xz/uSpan+.5;
  vec4 soil=texture2D(tEarth,st);
  vec3 cl=fieldLight(w);
  vec3 N=normalize(n);
  vec3 eye=cameraPosition-w;
  float m=length(eye);
  eye/=m;
  float up=max(0.,dot(eye,N));
  float brush=soil.g;
  float coverage=soil.b;
  float chalk=soil.r;
  vec3 alluvium=mix(vec3(.073,.037,.022),vec3(.341,.245,.149),pow(chalk,1.66));
  vec3 growth=mix(vec3(.14,.101,.039),vec3(.036,.052,.016),brush);
  vec3 pigment=mix(alluvium,growth,brush);
  float damp=1.-smoothstep(2.7,3.85,w.y);
  pigment*=1.-.29*damp;
  float end=smoothstep(509.,629.,border);
  pigment=mix(pigment,vec3(.118,.083,.042)*(.93+.17*N.x),end);
  coverage=mix(coverage,1.,end);
  float shadow=1.;
  #ifdef KURA_HOST
    if(border<260.)shadow=hostShadowAt(w);
  #endif
  cl*=shadow;
  vec3 radiance=pigment*plainMix(N,uSunDir,cl*coverage)*mix(.66,1.,coverage);
  vec3 H=normalize(eye+uSunDir);
  float shine=pow(max(0.,dot(N,H)),27.)*.173;
  float rim=pow(1.-min(1.,up),3.);
  radiance+=cl*coverage*vec3(.38,.213,.084)*shine*(.24+rim)*(.44+1.8*damp)*(1.-brush*.79);
  vec3 base=vec3(.181,.114,.061)*plainMix(N,uSunDir,cl);
  vec3 result=mix(base,radiance,smoothstep(159.,175.,border));
  gl_FragColor=vec4(aerial(result,eye,m),1.);
 }
`


const river=/* glsl */`
 ${light}
 uniform sampler2D tRipples;
 void main(){
  vec2 st=w.xz/uSpan+.5;
  vec4 soil=texture2D(tEarth,st);
  vec3 eye=cameraPosition-w;
  float m=length(eye);
  eye/=m;
  vec2 p=w.xz*vec2(.078,.39);
  vec2 slope=texture2D(tRipples,p+.044*uTime).rg-.5;
  slope+=.41*(texture2D(tRipples,vec2(-p.y,p.x)*.613-vec2(.058,.083)*uTime).gr-.5);
  float rough=clamp(.086+.0013*m,.076,.27);
  vec3 N=normalize(vec3(.126*slope.x,1.,.17*slope.y));
  vec3 cloud=fieldLight(w);
  vec3 ray=reflect(-eye,N);
  vec3 air=towardsSun(ray);
  float x=max(0.,dot(N,eye));
  float f=.0204+.9796*pow(1.-min(1.,x),5.);
  vec3 clr=mix(vec3(.016,.026,.024),vec3(.114,.083,.047),smoothstep(.077,.156,soil.w));
  vec3 refraction=clr*(vec3(.34,.53,.673)+.57*soil.b*cloud);
  vec3 reflection=mix(air,vec3(.114,.164,.211),smoothstep(.0,.55,ray.y));
  vec3 H=normalize(eye+uSunDir);
  float a=rough*rough,b=pow(max(dot(H,N),0.),2.)*(a-1.)+1.;
  float D=a/(3.14159*b*b);
  vec3 glint=cloud*soil.b*vec3(1.91,1.17,.49)*D*min(2.47,.207/(x+.047));
  vec3 radiance=mix(refraction,reflection*(.51+.71*soil.b)+glint,.095+.905*f);
  radiance+=.71*soil.b*glint*pow(1.-x,1.7);
  gl_FragColor=vec4(aerial(radiance,eye,m),1.);
 }
`

// A short, tapering scaffold with radial sprays of leaves. The individual
// branchlets use the four photographed clusters on the existing atlas,
// anchored in 3D so they keep their overlap from above and along the bank.
function neem(k){
 const vertices=[],colors=[],normal=[],index=[],sprays=[]
 let state=(k+1)*5811
 const R=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 const v=(...p)=>new T.Vector3(...p),up=v(0,1,0)
 function point(q,n,tint,u,v){
  vertices.push(q.x,q.y,q.z)
  normal.push(n.x,n.y,n.z)
  colors.push(...tint)
  sprays.push(u,v)
 }
 function stem(path,radii,sides){
  const ref=v(.76,0,.45)
  for(let i=0;i<path.length;i++){
   const c=path[i],r=radii[i]
   const edge=path[min(path.length-1,i+1)].clone().sub(path[max(0,i-1)]).normalize()
   const side=v().crossVectors(edge,ref).normalize()
   const offset=vertices.length/3
   for(let j=0;j<sides;j++){
    const angle=2*PI*j/sides
    const N=side.clone().applyAxisAngle(edge,angle)
    point(c.clone().addScaledVector(N,r),N,[.081,.048,.021],-1,0)
    if(i){
     const a=offset+j,b=offset+(j+1)%sides
     index.push(a-sides,b-sides,a,b-sides,b,a)
    }
   }
  }
 }
 const reach=1.61+R()*1.2
 const fork=v(.157,reach,-.08)
 stem([v(.23,-.717,.11),v(.051,1.13,.13),fork,v(.43,3.84,0)],[.534,.27,.21,.129],6)
 const crown=k===1?.82:k===3?1.14:1,height=k===1?1.82:k===0?1.32:1
 for(let i=0;i<9;i++){
  const t=2.39996323*i+k,d=(i===0?.34:.98+R()*1.11)*crown
  const near=i===0?v(.43,3.84,0):fork.clone().lerp(v(.43,3.84,0),R()*.8)
  const limb=v(d*cos(t),4.774+(1.19-.28*d)*height*R()+(i===0?.93*height:0),d*sin(t))
  const mid=near.clone().lerp(limb,.623).add(v(.49*sin(t),.34*R(),.37*cos(t)))
  stem([near,mid,limb],[.112,.086,.029],3)
  for(let l=0;l<12;l++){
   const r=1.73+R()*1.711
   const a=2.39996*l+t+R()*.56
   const incline=-.69+l*.187+R()*.16
   const dir=v(cos(a)*cos(incline)*crown,sin(incline)*height,sin(a)*cos(incline)*crown)
   const side=dir.clone().cross(up).normalize().applyAxisAngle(dir.clone().normalize(),(R()-.5)*1.89)
   const base=limb.clone().lerp(mid,R()*.55).addScaledVector(dir,-.18)
   const j=vertices.length/3
   const quadrant=R(),s=quadrant<.57?1:0,b=quadrant<.57?1:quadrant<.81?0:1
   const shade=.99+R()*.83,warm=.76+.47*R(),blue=.61+R()*.53
   for(const [u,w] of [[0,0],[1,0],[0,1],[1,1]]){
    const h=(u+w)*.5,f=(u-w)*.52
    const q=base.clone().addScaledVector(dir,h*r).addScaledVector(side,f*r)
    q.y-=r*.17*h*h
    const N=q.clone().sub(limb).normalize().addScaledVector(up,.72).normalize()
    const c=shade*(.42+h*.84)*(.73+.22*sin(incline))
    point(q,N,[c*warm,c,c*blue],.009+s*.5+(s?u:1-u)*.482,.009+b*.5+(b?w:1-w)*.482)
   }
   index.push(j,j+1,j+2,j+2,j+1,j+3)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(sprays,2))
 g.setIndex(index)
 return g
}
const leaves=/* glsl */`
 ${light}
 varying vec3 tint;
 varying vec2 vLeaf;
 uniform sampler2D tLeaves;
 void main(){
   vec4 leaf=texture2D(tLeaves,vLeaf,-.51);
   vec3 hue=vec3(1.);
   if(vLeaf.x>0.){
    if(leaf.a<.243)discard;
    hue=leaf.rgb+vec3(.017,.019,.009);
   }
   vec3 eye=cameraPosition-w;
   float m=length(eye);
   eye/=m;
   vec3 c=fieldLight(w);
   vec3 N=normalize(n);
   vec3 v=plainMix(N,uSunDir,c);
   float scatter=pow(max(0.,dot(-eye,uSunDir)),5.);
   v+=.65*c*vec3(1.,.82,.48)*(.12+.88*scatter)*(.72+.24*N.y);
   gl_FragColor=vec4(aerial(tint*hue*v,eye,m),1.);
 }
`
const forest=/* glsl */`
 varying vec3 w,n,tint;
 varying vec2 vLeaf;
 void main(){
   w=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
   n=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
   vLeaf=uv;
   tint=color*instanceColor;
   gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
 }
`

export async function lowland(group,ground,width,field,gi,ripples,base,boughs){
 const {uSunDir,uTime,uProbeVolume,uSkyGrid,uShelf,uFront}=gi.sharedUniforms
 const uniforms={uSunDir,uTime,uProbeVolume,uSkyGrid,uShelf,uFront,tEarth:{value:field.ortho},
   tLeaves:{value:boughs},tRipples:{value:ripples},uSpan:{value:field.span}}
 const add=(name,g,frag)=>{
  const mat=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:frag})
  const o=new T.Mesh(g,mat)
  o.name=name
  group.add(o)
  return o
 }
 const valley=add('Khadar • alluvial plain',await delta(field,ground,width,base),plain)
 valley.geometry.userData.regional=true
 valley.material.userData.hostReceiver=true
 valley.userData.sectors=await plainSectors(valley)
 // Cut away the centre of the water table before rasterization. No
 // chance of water entering the near pressure grid, even at grazing angles.
 const g=new T.PlaneGeometry(1240,1240,62,62).rotateX(-PI*.5)
 const face=[]
 for(let i=0;i<62;i++)for(let j=0;j<62;j++){
  const x=(j-30.5)*20,z=(i-30.5)*20,r=hypot(x,z)
  if(r<166||r>653)continue
  const a=i*63+j
  face.push(a,a+63,a+1,a+63,a+64,a+1)
 }
 g.setIndex(face)
 const current=add('Nali • water table',g,river)
 current.position.y=2.79
 const mat=new T.ShaderMaterial({uniforms,vertexColors:true,side:T.DoubleSide,vertexShader:forest,fragmentShader:leaves})
 const record=field.trees,spacing=field.stride
 const dummy=new T.Object3D(),tone=new T.Color()
 for(let k=0;k<4;k++){
  const cluster=[]
  for(let j=0;j<record.length;j+=spacing)if(record[j+5]===k)cluster.push(j)
  const tree=new T.InstancedMesh(neem(k),mat,cluster.length)
  tree.name='Khadar • seasonal grove'
  tree.userData.envelope=.063
  tree.geometry.userData.regional=true
  for(let i=0;i<cluster.length;i++){
   const j=cluster[i],s=record[j+3],h=record[j+6]
   dummy.position.fromArray(record,j)
   dummy.rotation.y=record[j+4]
   dummy.scale.setScalar(s)
   dummy.updateMatrix()
   tree.setMatrixAt(i,dummy.matrix)
   tree.setColorAt(i,tone.setRGB(.83+.654*h,.64+.43*h,.84-.08*h))
  }
  group.add(tree)
 }
}

