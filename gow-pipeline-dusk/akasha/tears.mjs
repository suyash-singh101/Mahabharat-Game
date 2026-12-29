// The lower waterline belongs to the lids, not the rotating irises.
// Reconstruct its path by intersecting the head mesh with the globe. Carry
// the intersection's barycentric weights into every animated expression.
import * as T from 'three'
import {headSpace} from './surface.mjs'
const {abs,sqrt,max,min,sin,exp,PI}=Math
const {lerp}=T.MathUtils
const V=()=>new T.Vector3()

export function profile(face,center,upper=false){
 const g=face.geometry,index=g.index,local=headSpace(face)
 const copy=(a,i,delta=false)=>delta?local(a,i,true):local(a,i).sub(center)
 const positions=g.attributes.position
 const selected=new Map(),segments=[]
 for(let i=0;i<positions.count;i++){
  const p=copy(positions,i)
  if(abs(p.x)<.019&&p.z>.002&&p.y>-.011&&p.y<.006)selected.set(i,p)
 }
 // Slightly outside the sclera, on the sloping part of the lid.
 const radius=.01693
 for(let k=0;k<index.count;k+=3){
  const section=[]
  for(let j=0;j<3;j++){
   const i0=index.getX(k+j),i1=index.getX(k+(j+1)%3)
   const u=selected.get(i0),v=selected.get(i1)
   if(!u||!v)continue
   const x=u.length()-radius,y=v.length()-radius
   if((x>0)===(y>0))continue
   const s=x/(x-y),p=u.clone().lerp(v,s)
   const morph=g.morphAttributes.position.map(a=>copy(a,i0,true).lerp(copy(a,i1,true),s))
   section.push({p,morph})
  }
  if(section.length===2)segments.push(section)
 }
 const interpolate=(a,b,t)=>({
  p:a.p.clone().lerp(b.p,t),
  morph:a.morph.map((p,i)=>p.clone().lerp(b.morph[i],t)),
 })
 const samples=[]
 for(let i=0;i<=62;i++){
  const x=.0244*(i/62-.5)
  let best
  for(const [a,b] of segments){
   if((a.p.x>x)===(b.p.x>x))continue
   const q=interpolate(a,b,(x-a.p.x)/(b.p.x-a.p.x))
   if(upper){
    if(q.morph[0].y<-.00024&&(!best||q.p.y<best.p.y))best=q
   }else if(!best||q.p.y<best.p.y)best=q
  }
  if(best&&(upper||best.p.y<.0008))samples.push(best)
 }
 return samples
}

function surface(){
 return new T.ShaderMaterial({
  name:'Lower tear meniscus',transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
    #include <common>
    #include <morphtarget_pars_vertex>
    varying vec2 st;
    varying vec3 glint;
    void main(){
     #include <begin_vertex>
     #include <morphtarget_vertex>
     st=uv;
     vec4 p=modelViewMatrix*vec4(transformed,1.);
     vec3 n=normalize(normalMatrix*normal);
     vec3 sky=normalize(mat3(viewMatrix)*vec3(.294,.149,-.944));
     vec3 r=reflect(normalize(p.xyz),n);
     float sun=pow(max(0.,dot(sky,r)),39.);
     float window=pow(max(0.,dot(normalize(vec3(-.32,.41,.81)),r)),16.);
     glint=vec3(.061,.039,.029)+vec3(.233,.268,.313)*window+vec3(2.21,1.27,.648)*sun;
     gl_Position=projectionMatrix*p;
    }`,
  fragmentShader:`
    varying vec2 st;
    varying vec3 glint;
    void main(){
     float footprint=max(fwidth(st.y),.001);
     float z=st.y-.58+.043*sin(30.*st.x);
     float line=exp(-z*z/(.015+.08*footprint*footprint))*min(1.,.451/footprint);
     float edge=smoothstep(0.,.16,st.x)*(1.-smoothstep(.82,1.,st.x));
     float fleck=sin(st.x*17.+.72);
     float caustic=exp(-325.*(st.x-.61)*(st.x-.61));
     float moist=clamp(.64+.35*fleck+.11*sin(71.*st.x),0.,1.);
     vec3 pigment=mix(vec3(.116,.033,.024),glint+vec3(.297,.343,.39)*caustic,line*moist);
     gl_FragColor=vec4(pigment,edge*(.31+.68*line)*sin(3.14159*st.y));
    }`
 })
}
export function waterFilm(model,resources){
 const eyes=[]
 let face,original=false
 model.traverse(o=>{
  if(!o.isMesh)return
  const tag=o.userData.portraitPiece
  if(tag==='eye')eyes.push(o)
  if(tag==='contact')original=true
  if(tag==='face')face=o
 })
 if(original||!face?.geometry||!eyes.length||!face.geometry.morphTargetsRelative)return
 const xyz=[],normals=[],st=[],indices=[]
 const morphs=face.geometry.morphAttributes.position.map(()=>[])
 for(const eye of eyes){
  const rows=profile(face,eye.position)
  if(rows.length<8)continue
  const start=xyz.length/3
  for(let i=0;i<rows.length;i++){
   const {p,morph}=rows[i]
   const prev=rows[max(i-1,0)].p,next=rows[min(i+1,rows.length-1)].p
   const q=p.clone().multiplyScalar(.52).addScaledVector(prev,.24).addScaledVector(next,.24)
   const fraction=i/(rows.length-1)
   const bell=.47+.53*sqrt(sin(PI*fraction))
   for(let j=0;j<=5;j++){
    const u=j/5
    const x=q.x,y=q.y+(u-.32)*.00082*bell
    const radius=.01645+.00028*exp(-x*x/.00003)
    const z=max(q.z+.00021,sqrt(max(.000009,radius*radius-x*x-y*y)))+.00009+.000117*(u-.76)**2
    xyz.push(eye.position.x+x,eye.position.y+y,eye.position.z+z)
    normals.push(x*60,.67-.61*u,z*60)
    st.push(fraction,u)
    for(const [k,d] of morph.entries())morphs[k].push(d.x,d.y,d.z)
    const a=start+i*6+j
    if(i*j)indices.push(a-7,a-1,a,a-7,a,a-6)
   }
  }
 }
 if(!indices.length)return
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(st,2))
 geometry.setIndex(indices)
 geometry.morphAttributes.position=morphs.map(m=>new T.Float32BufferAttribute(m,3))
 geometry.morphTargetsRelative=true
 const strip=new T.Mesh(geometry,surface())
 strip.name='Moisture along the eyelids'
 strip.userData.portraitPiece='contact'
 strip.morphTargetInfluences=face.morphTargetInfluences
 strip.morphTargetDictionary=face.morphTargetDictionary
 strip.frustumCulled=false
 resources.remember(strip.material)
 eyes[0].parent.add(strip)
}

