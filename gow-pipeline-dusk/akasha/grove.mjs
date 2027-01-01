import {sliceBudget,yieldTask} from './loading.mjs'
import {perimeter} from './woods.mjs'
// Living silhouettes on the edges of the chariot road. Sizes are in metres.
// Families share topology at a distance, but grow different trunks close up.
import * as T from 'three'
import {leafLight} from './leaf-light.mjs'
import {cortex,attachedBranches} from './cortex.mjs'
import {sprigs} from './patra.mjs'
const {sin,cos,PI,sqrt,exp,min,max,round,floor,abs}=Math
const {lerp,smoothstep}=T.MathUtils
const two=PI*2,v=(...a)=>new T.Vector3(...a),Y=v(0,1,0),Z=v(0,0,1)
const seed=n=>()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
const rad=(a,d,y)=>v(d*cos(a),y,d*sin(a))

function arrays(){
 const pos=[],tints=[],tex=[],index=[],extra=[]
 return {pos,tints,tex,index,extra,finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  if(extra.length)g.setAttribute('spray',new T.Float32BufferAttribute(extra,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
 }}
}

// Cylindrical UVs in the transported frame. The joint at a fork is placed
// on its parent's actual centreline, including the smaller kinks.
function stems(mesh,rnd,large,coarse,observe){
 const {pos,tints,tex,index}=mesh
 const seams=[],sockets=[]
 function branch(path,r0,r1,sides=6,knots=3,root=0){
  const solid=!coarse&&r0>.090&&r1>=.02
  const pipe=solid&&observe?[]:null
  const startIndex=index.length
  const pieces=(path.length-1)*(coarse?1:knots*(r0>.135?2:1))
  const samples=new T.CatmullRomCurve3(path).getPoints(pieces)
  const phase=rnd()*two,camber=rnd()*two,k=(.68+.41*rnd())*(large?.95:1)
  const circumference=max(1,round((r0+r1)*2.25)),origin=rnd()
  let walk=0,previous,reference
  for(let i=1;i<pieces;i++){
   const u=i/pieces
   const amplitude=min(.041,r0*.22)*sin(u*PI)
   samples[i].x+=amplitude*sin(camber+u*11.37)
   samples[i].z+=amplitude*sin(phase+u*13.86)
  }
  for(let i=0;i<=pieces;i++){
   const p=samples[i],t=i/pieces
   if(i)walk+=p.distanceTo(samples[i-1])
   const axis=samples[min(i+1,pieces)].clone().sub(samples[max(i-1,0)]).normalize()
   const tangent=axis.clone().cross(reference||(abs(axis.y)<.914?Y:Z)).normalize()
   reference=tangent.clone().cross(axis).normalize()
   const start=pos.length/3
   const radius=lerp(r0,r1,t**.82)*(1+.071*sin(4.13*t+phase)+root*.24*exp(-4.8*t))
   if(pipe)pipe.push([p.x,p.y,p.z,radius,reference.x,reference.y,reference.z,walk,tangent.x,tangent.y,tangent.z,camber,root*exp(-2.*t)])
   const damp=.44+.56*smoothstep(p.y,.01,.84)
   for(let j=0;j<=sides;j++){
    const a=two*j/sides+phase
    const fold=.12*sin(3*a+walk*1.7)+.077*sin(a*7-camber-.93*walk)+.037*cos(a*11+walk*2.71)
    const r=radius*(1.+(1+root*exp(-2.*t))*fold)
    const q=p.clone().addScaledVector(reference,cos(a)*r).addScaledVector(tangent,sin(a)*r)
    pos.push(q.x,q.y,q.z)
    tex.push(j/sides*circumference+origin,walk/(.99+min(r0*1.27,1.29))+phase)
    const c=k*damp*(1.+.91*fold)
    tints.push(c,c*(large?.91:.77),c*(large?.756:.604))
    if(i&&j){
     const u=previous+j,d=start+j
     index.push(u-1,u,d-1,d-1,u,d)
    }
   }
   seams.push(start,start+sides)
   previous=start
  }
  if(pipe)observe(pipe)
  if(solid)sockets.push([startIndex,index.length])
  return t=>samples[round(t*pieces)].clone()
 }
 function finish(){
  const geo=mesh.finish(),n=geo.attributes.normal
  if(sockets.length)geo.userData.sockets=sockets
  for(let i=0;i<seams.length;i+=2){
   const a=seams[i],b=seams[i+1],sum=v().fromBufferAttribute(n,a).add(v().fromBufferAttribute(n,b)).normalize()
   n.setXYZ(a,sum.x,sum.y,sum.z);n.setXYZ(b,sum.x,sum.y,sum.z)
  }
  return geo
 }
 return {branch,finish}
}

// Estimate extinction within each crown once, in the tree's local coordinates.
// An upward column through leaf area supplies diffuse occlusion. Cards start
// at the stem's corner in the four quadrants of the supplied branch atlas.
function foliage(mesh,rnd,large,coarse){
 const {pos,tints,tex,index,extra}=mesh
 const dim=34,layer=dim*dim,field=new Float32Array(layer*24)
 const blocks=[],sy=large?1.68:2.15
 function cover(q){
  const i=round(q.x*sy+16),j=round(q.z*sy+16),h=round(q.y*sy)
  return min(22,max(h,0))*layer+max(1,min(32,j))*dim+max(1,min(32,i))
 }
 function spray(base,angle,tilt,len,shade){
  const dir=rad(angle,cos(tilt),sin(tilt))
  const width=dir.clone().cross(Y).normalize().applyAxisAngle(dir,(rnd()-.5)*2.8)
  const a=pos.length/3,shape=rnd()
  const s=shape<.52?1:0,t=shape<.52?1:shape<.934?0:1
  const center=base.clone().addScaledVector(dir,len*.53)
  const cell=cover(center)
  field[cell]+=len*len*(coarse?.86:1.)
  const seed=rnd(),droop=rnd()*(large?.45:.24),sides=coarse?1:2
  const warm=.65+.55*rnd(),saturation=.56+.42*rnd(),light=shade*(.57+.66*rnd())
  for(let j=0;j<=sides;j++)for(let i=0;i<=sides;i++){
   // Rotate a square around the stem to make a diagonal branch.
   const u=i/sides,w=j/sides,h=(u+w)*.5,f=(u-w)*.59
   const q=base.clone().addScaledVector(dir,h*len).addScaledVector(width,f*len)
   q.y+=len*(-h*h*droop+.051*sin(3.14*h)+.12*abs(f))
   pos.push(q.x,q.y,q.z)
   tex.push(.01+s*.5+(s?u:1-u)*.48,.01+t*.5+(t?w:1-w)*.48)
   const c=(.617+.591*h)*light
   tints.push(c*warm,c,c*saturation)
   extra.push(seed,h,1)
   const k=a+(sides+1)*j+i
   if(i*j)index.push(k-sides-2,k-sides-1,k-1,k-1,k-sides-1,k)
  }
  blocks.push(a,pos.length/3,cell)
 }
 function finish(){
  for(let i=field.length-1-layer;i>=0;i--)field[i]+=field[i+layer]
  for(let b=0;b<blocks.length;b+=3){
   const cell=blocks[b+2]
   const total=.38*field[cell]+.155*(field[cell+1]+field[cell-1]+field[cell+dim]+field[cell-dim])
   const sky=.183+.817*exp(-.18*total)
   for(let i=blocks[b];i<blocks[b+1];i++)extra[i*3+2]=sky
  }
  return mesh.finish()
 }
 return {spray,finish}
}


export function grow(id,large=false,coarse=false,bush=false,observe=null){
 const rnd=seed(id),trunk=stems(arrays(),rnd,large,coarse,observe)
 const leaves=foliage(arrays(),rnd,large,coarse)
 const {branch}=trunk,{spray}=leaves
 const bend=rnd()*two
 const trunkH=bush?.65:large?3.32:1.8+rnd()*1.52
 const base=v(0,-.23,0),pivot=rad(bend,.19+rnd()*.73,trunkH)
 const radius=large?.83:bush?.162:.25+.117*rnd()
 const spine=branch([base,rad(bend,.14,.467),pivot.clone().multiplyScalar(.62).add(rad(bend+1,.161,.071)),pivot],
  radius,radius*.47,coarse?7:large?24:17,5,1)
 if(!coarse){
  const roots=large?17:9
  for(let i=0;i<roots;i++){
   const a=(i+rnd()*.6)/roots*two
   const socket=spine(.42+.43*rnd())
   const d=1.36+2.06*radius*rnd()
   const f=rad(a,d,-.226)
   branch([socket,socket.clone().multiplyScalar(.65).add(rad(a+.154,.48*radius,0)),rad(a,radius*.8,.337),rad(a-.16,d*.64,.066),f],
     radius*(.13+.26*rnd()),.022,large?12:7,3)
  }
 }
 const umbrella=rnd(),lean=1.3*rnd()-.34
 const count=bush?4:large?10:coarse?5:6+floor(rnd()*3)
 for(let i=0;i<count;i++){
  const t=i/count,a=i*2.39996+rnd()*.56+id
  const origin=spine(.584+t*.41)
  const span=(bush?2.1:large?5.18:2.5+1.22*rnd())*(1.17-.86*t*t)*(.875+.222*rnd())
  const rise=(bush?.82:large?1.79:1.04+1.3*umbrella)+(.91+rnd())*t*1.91
  const end=origin.clone().add(rad(a,span,rise)).add(v(-lean,.36*rnd(),0))
  const elbow=origin.clone().lerp(end,.367).add(rad(a+1.09,.41*rnd(),-.17+1.17*rnd()))
  const stem=branch([origin,origin.clone().lerp(elbow,.42).add(rad(a+1.74,.17,.23)),elbow,
   elbow.clone().lerp(end,.51).add(rad(a+1.41,.48*rnd(),-.55*rnd())),end],
   radius*(.41+.193*rnd()),.038,coarse?5:large?14:10,4)
  // Clusters of aerial roots at the low bends of the oldest tree.
  if(large&&i<8){
   const groups=i<5?3:1
   for(let g=0;g<groups;g++){
    const start=stem(.34+.55*rnd())
    const anchored=i<5&&i!==2&&g===0
    const end=rad(rnd()*two,.34+.91*rnd(),-.27).add(v(start.x,0,start.z))
    if(anchored){
     branch([start,start.clone().lerp(end,.183).add(rad(a+.316,.145,0)),
       start.clone().lerp(end,.56).add(rad(a,.29,0)),end.clone().add(rad(a-.66,.149,.71)),end],
       .094+.079*rnd(),.112+.086*rnd(),13,6)
     for(let r=0;r<4;r++){
      const dir=rnd()*two
      branch([start.clone().lerp(end,.73).add(rad(a,.132,.0)),end.clone().add(rad(dir,.28,.53)),
        end.clone().add(rad(dir-.331,.73,.31)),end.clone().add(rad(dir,1.48,0))],.129,.027,8,4)
     }
    }
    const length=start.y*(.24+.389*rnd())
    for(let r=0;r<10+6*rnd();r++){
     const offset=rad(rnd()*two,.087+.206*rnd(),0)
     const to=anchored?end.clone().add(offset):start.clone().add(offset).add(v(-.113,-length*(.36+.87*rnd()),.071))
     const mid=start.clone().lerp(to,.51).addScaledVector(offset,.51)
     if(anchored){
      const rope=[start]
      for(let knot=1;knot<7;knot++){
       const t=knot/7
       const weave=offset.clone().applyAxisAngle(Y,t*(3.58+sin(a+r)))
       rope.push(start.clone().lerp(end,t).addScaledVector(weave,.68)
         .add(rad(a+.31*cos(5.6*t),.237*sin(t*PI),0)))
      }
      branch([...rope,to],.018+.034*rnd(),.023+.047*abs(cos(a+4.82*r)),6,4)
     }else branch([start,start.clone().lerp(mid,.24).addScaledVector(offset,.55),mid,to],.009+.013*rnd(),.003,4,3)
    }
   }
  }
  const limbs=coarse?3:large?6:5
  for(let j=0;j<limbs;j++){
   const s=limbs===1?1:j/(limbs-1)
   const p=stem(.33+.67*s),ang=a+((j%2)-.5)*(1.36+1.39*rnd())*(1-s)+rnd()*.67
   const length=(large?1.42:1.13)+1.32*rnd()
   const tip=p.clone().add(rad(ang,length,.51+1.51*rnd()-.3*s))
   const split=p.clone().lerp(tip,.51).add(rad(ang-1.1,.31,-.27+.63*rnd()))
   const twig=branch([p,split,tip],large?.11:.065,.014,coarse?4:7,3)
   const dry=rnd()<(large?.03:.126)
   const bunches=coarse?4:large?9:7
   for(let k=0;k<bunches;k++){
    const span=k/(bunches-1)
    const origin=twig(.31+.69*span)
    const angle=ang+2.4*k+rnd()*.43
    const size=coarse?1.37:large?.883:.776
    const reach=size*(.712+.68*rnd())
    const rise=large?rnd()-.27:rnd()*1.4-.1
    const bud=origin.clone().add(rad(angle,.83*reach,rise))
    const sprayStart=branch([origin,origin.clone().lerp(bud,.5).add(rad(angle+2,.103,.16)),bud],coarse?.023:.022,.004,coarse?3:4,coarse?1:2)
    if(dry&&(k%3!==0||rnd()<.68))continue
    const shade=(.91+.31*span)*(.83+.53*rnd())
    for(let q=0;q<(coarse?3:large?6:4);q++){
     const p=sprayStart(q===0?1:rnd()*.73+.21)
     const direction=angle+q*2.39
     spray(p,direction,large?rnd()*1.22-.264:1.11*rnd()-.06,(.975+.78*rnd())*size,shade)
    }
   }
  }
 }
 return [trunk.finish(),leaves.finish()]
}


function wood(striae){
 const bark=new T.MeshStandardMaterial({name:'Waterlogged bark',vertexColors:true,side:T.DoubleSide,
  normalMap:striae,roughness:.745,normalScale:new T.Vector2(.69,.69)})
 bark.customProgramCacheKey=()=> 'striae.1'
 bark.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vWood;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vWood=position;')
  s.fragmentShader='varying vec3 vWood;\n'+s.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 grainUV=vNormalMapUv;
    vec2 flow=texture2D(normalMap,grainUV*.413).ra-.5;
    grainUV.x+=.032*flow.g+.013*cos(vWood.y*6.4+sin(vWood.x*9.+vWood.z*7.));
    grainUV.y+=flow.r*.051+flow.g*.16;
    vec4 bark=texture2D(normalMap,grainUV);
    vec4 flake=texture2D(normalMap,mat2(1.81,-.995,.837,1.76)*grainUV-.13*bark.a);
    float old=mix(bark.a,flake.a,.34)+.13*sin(vWood.z*9.+vWood.x*13.-vWood.y*4.46);
    float wet=1.-smoothstep(.08,.75,vWood.y+.33*(old-.43));
    float groove=.58+.54*smoothstep(.14,.94,old);
    vec3 oxide=mix(vec3(1.28,.88,.61),vec3(.88,.986,1.03),smoothstep(.36,.883,old));
    diffuseColor.rgb*=oxide*groove*pow(max(.63*bark.b+.37*flake.b+.055,.01),1.88)*mix(1.,.51,wet);
   `)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor-=wet*.34+.12*(groove-.91);
   `)
   .replace('#include <normal_fragment_maps>',`
    vec2 offset=((bark.rg-.5)*1.54+(flake.gr-.5)*vec2(.37,.44));
    vec3 relief=vec3(offset*normalScale,sqrt(max(.004,1.-dot(offset,offset))));
    normal=normalize(tbn*relief);
   `)
 }
 return bark
}

const wind=/* glsl */`
 attribute vec3 spray;
 uniform float time;
 vec3 drift(vec3 p){
  vec3 q=(instanceMatrix*vec4(p,1.)).xyz;
  float roll=sin(.713*time+.49*q.x-.251*q.z)+.51*sin(time*1.713+.82*q.x+.63*q.z);
  float phase=spray.x*48.17+dot(q.xz,vec2(1.364,-.861));
  float gust=sin(phase+4.16*time)+.52*sin(phase*.451+time*6.41);
  float bend=spray.y*(.48+.52*spray.z);
  float k=clamp(.37*q.y,0.,1.)*bend;
  p.x+=k*(.116*roll+.084*gust-.12);
  p.y+=k*(.069*gust+.023*roll+.024*sin(phase*2.94+time*10.87));
  p.z+=k*.059*sin(phase*.46+1.96*time);
  return p;
 }
`
function leaves(clock,atlas,sky){
 const shader=new T.ShaderMaterial({
  name:'Translucent canopy',side:T.DoubleSide,vertexColors:true,
  uniforms:{leaf:{value:atlas},time:clock,solar:{value:sky}},
  vertexShader:wind+`
   uniform vec3 solar;
   varying vec2 vUv;
   varying vec3 vTint;
   varying vec3 vLight;
   void main(){
    vec3 q=(instanceMatrix*vec4(drift(position),1.)).xyz;
    vec3 n=normalize(mat3(instanceMatrix)*normal);
    vec3 eye=normalize(cameraPosition-q);
    float direct=abs(dot(normalize(n+vec3(0.,1.21,0.)),solar));
    float edge=pow(max(dot(-eye,solar),0.),3.);
    float spec=pow(abs(dot(n,normalize(eye+solar))),11.);
    float sky=spray.z*mix(1.,.74,abs(n.y))+.06;
    vec3 zenith=vec3(.32,.416,.62)*(.19+1.1*sky);
    vec3 bounce=vec3(.071,.041,.014)*(1.-sky);
    vec3 sun=(vec3(1.45,1.072,.614)*(.193+.83*direct)+vec3(1.44,.926,.284)*edge)*sky;
    vTint=color*instanceColor*(zenith+bounce+sun);
    vLight=vec3(.0185,.021,.018)*spec*sky;
    vUv=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
   }`,
  fragmentShader:`
   uniform sampler2D leaf;
   varying vec2 vUv;
   varying vec3 vTint;
   varying vec3 vLight;
   void main(){
    vec4 f=texture2D(leaf,vUv,-.43);
    if(f.a<.325)discard;
    gl_FragColor=vec4((f.rgb+vec3(.013,.018,.013))*vTint+vLight,1.);
   }`
 })
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:atlas,alphaTest:.39,side:T.DoubleSide})
 depth.customProgramCacheKey=()=> 'form.1'
 depth.onBeforeCompile=s=>{
  s.uniforms.time=clock
  s.vertexShader=wind+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=drift(position);')
 }
 return {shader,depth}
}

export async function windbreak(group,soil,sky,clock,atlas,striae,plant,sun,patra,trunks,scan){
 const surface=scan&&cortex(scan)
 const shoots=patra&&sprigs(group,leafLight(clock,sky,sun,patra))
 const rnd=seed(4472)
 const bark=wood(striae)
 const {shader,depth}=leaves(clock,atlas,sky)
 // A broad flank and a low, exposed side to the ascending chariot.
 const trees=perimeter.slice()
 for(let i=0;i<32;i++){
   const a=i*2.408+rnd()*.26,r=43+rnd()*25
   trees.push([cos(a)*r,sin(a)*r,.56+.95*rnd()])
 }
 const hedges=[]
 for(const [x,z,s] of trees.slice(0,19)){
   const n=2+floor(rnd()*3)
   for(let i=0;i<n;i++){
    const a=x+(rnd()-.5)*s*8,b=z+(rnd()-.5)*s*5
    if(abs(Math.hypot(a,b)-20.45)>2.06)hedges.push([a,b,.12+rnd()*.24])
   }
 }
 // Thorns fringe the churned ground. Keep the stagger and roll
 // lanes open, including on the near side of the southern banyan.
 for(const p of [[12.35,4.83,.25],[12.74,4.41,.12],[-12.1,-5.42,.13],[12.64,-3.18,.18],[-12.96,2.53,.23],[-13.07,2.12,.13],[3.74,12.67,.18],[-8.45,10.44,.26]])hedges.push(p)
 const budget=sliceBudget()
 async function add(set,n,large,coarse,bush){
   if(budget())await yieldTask()
   const geos=grow(n,large,coarse,bush)
   if(budget())await yieldTask()
   const pair=geos.map((g,i)=>new T.InstancedMesh(g,i?shader:bark,set.length))
   set.forEach(([x,z,s,height,yaw],i)=>{
    const scale=bush?.53+rnd()*.14:large?1:.68+rnd()*.55
    const rot=rnd()*two
    const m=new T.Matrix4().makeRotationY(yaw??rot).scale(v(s,height??s*scale,s)).setPosition(x,0,z)
    // A continuous 3.96 m wide chariot road, with room overhead for the
    // gilt standard. Rotate irregular crowns before moving whole trees.
    const r=Math.hypot(x,z)
    if(yaw==null&&abs(r-20.45)<2.6+(large?13:10)*s){
     let best=Infinity,yaw=rot,shift=0
     const p=v(),axes=v(s,s*scale,s)
     const side=r<20.45?-1:1
     const attempts=bush?1:18
     for(let a=0;a<attempts;a++){
      const trial=rot+a*2.39996
      m.makeRotationY(trial).scale(axes)
      let push=0
      for(const g of geos){
       const source=g.attributes.position
       for(let u=0;u<source.count;u++){
        p.fromBufferAttribute(source,u).applyMatrix4(m)
        if(p.y>4.73)continue
        // Intersect the swept horizontal radius along this radial line.
        const across=(p.x*z-p.z*x)/r
        const along=(p.x*x+p.z*z)/r
        const clearance=sqrt(max(.01,(20.45+1.98*side)**2-across*across))
        push=max(push,side*(clearance-r-along))
        if(push>=best)break
       }
       if(push>=best)break
      }
      if(push<best){yaw=trial;best=push;shift=push*side}
      if(push===0)break
     }
     x+=x*shift/r;z+=z*shift/r
     m.makeRotationY(yaw).scale(axes)
    }
    m.setPosition(x,soil(x,z)-(bush?.23*s:.05),z)
    plant(x,z,s*(bush?4:large?2.66:1.46),bush?.96:.94)
    const warm=rnd()
    for(const obj of pair){
     obj.setMatrixAt(i,m)
     const dye=obj===pair[1]?new T.Color(1.16+.982*warm,.871+.332*rnd(),.78+.23*rnd()):new T.Color(.79+.28*warm,.87,.93)
     obj.setColorAt(i,dye)
    }
   })
   if(!coarse&&trunks){
    const fused=new T.InstancedMesh(trunks.get(n),surface,set.length)
    fused.instanceMatrix=pair[0].instanceMatrix
    fused.instanceColor=pair[0].instanceColor
    fused.castShadow=fused.receiveShadow=true
    fused.name='Windbreak • '+(large?'banyan':'peepal')+' • bole'
    fused.computeBoundingSphere()
    group.add(fused)
    attachedBranches(pair[0].geometry)
   }
   if(!coarse&&shoots){
    const old=pair.pop()
    shoots.append(old,large)
    old.geometry.dispose();old.dispose()
   }else pair[1].customDepthMaterial=depth
   pair.forEach((o,i)=>{
     o.name=(bush?'Thorn scrub':large?'Windbreak • banyan':'Windbreak')+(i?' • foliage':' • limbs')
     o.castShadow=!coarse||bush;o.receiveShadow=!i&&!coarse
     o.computeBoundingSphere();group.add(o)
   })
 }
 await add([trees[6]],3615,true,false,false)
 for(let i=0;i<3;i++)await add([trees[i],trees[3+i]],2864+i*257,false,false,false)
 for(let i=0;i<2;i++)await add(trees.slice(7).filter((_,j)=>j%2===i),3814+i*547,false,true,false)
 await add(hedges,1374,false,true,true)
 shoots?.mount()
}

