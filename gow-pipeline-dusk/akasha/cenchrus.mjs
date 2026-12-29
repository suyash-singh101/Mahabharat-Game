// A dry-season tussock. The culms and seed heads use the same rest frame,
// so wind can bend a stand without separating its individual spikelets.
import * as T from 'three'
const {sin,cos,pow,max,min,PI}=Math,tau=2*PI
const V=(...v)=>new T.Vector3(...v)
const scale=(rgb,f)=>rgb.map(x=>x*f)
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t)
const hues=[
 [.219,.224,.082],[.206,.181,.064],[.293,.183,.072],[.317,.251,.133],
 [.293,.174,.064],[.352,.266,.108],[.115,.157,.073],[.133,.114,.061]
]
function field(){
 const p=[],c=[],meta=[],idx=[]
 const half=[],far=[]
 // Reuse the original bent vertices, including the same wind phase. Fold
 // lines are narrower than a pixel well before the leaf outline disappears.
 const span=(out,l,r)=>out.push(l,l+2,r,l+2,r+2,r)
 function blade(first,count){
  for(let j=0;j<count;j+=2)span(half,first+3*j,first+3*min(count,j+2))
  for(let j=0;j<count;j+=3)span(far,first+3*j,first+3*min(count,j+3))
 }
 function stem(first){
  for(const [set,step] of [[half,2],[far,3]])for(let j=0;j<9;j+=step){
   const left=first+j*4,right=first+min(9,j+step)*4
   for(let i=0;i<4;i++){
    const k=(i+1)%4
    set.push(left+i,left+k,right+i,left+k,right+k,right+i)
   }
  }
 }
 function panicle(first){
  for(let i=0;i<58;i++){
   const a=first+i*32
   span(half,a,a+6)
   span(half,a+6,a+9)
   half.push(a+12,a+13,a+14,a+13,a+15,a+14)
  }
  // Neighbouring florets are a golden angle apart. Connecting through
  // the 5- and 8-spirals gives a closed, tapering seed head from any eye.
  const at=i=>first+i*32+7
  for(let i=0;i<58-8;i++){
   far.push(at(i),at(i+3),at(i+8),at(i),at(i+8),at(i+5))
  }
 }

 const mark=(P,C,u,v,k,seed)=>{
  const i=p.length/3
  p.push(P.x,P.y,P.z)
  c.push(...C)
  meta.push(u,v,k,seed)
  return i
 }
 function quad(a,b,c,d){idx.push(a,b,c,b,d,c)}
 function make(){
  const g=new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.setAttribute('aStem',new T.Float32BufferAttribute(meta,4))
  g.computeVertexNormals()
  g.userData.grades=[half,far].map((idx,i)=>({
   pitch:i?.00416:.00142,index:new T.Uint16BufferAttribute(idx,1)
  }))
  return g
 }
 return {make,mark,quad,blade,stem,panicle,cursor:()=>p.length/3}
}

export function meadow(random,cut=false,style=0){
 const {mark,quad,make,blade,stem:lodStem,panicle,cursor}=field()
 const R=(lo,hi)=>lo+(hi-lo)*random()
 const clump=cut?32:[58,64,48,76][style]
 const leaf=(rgb,base,theta,height,reach,segments,broken)=>{
  const side=V(cos(theta),0,-sin(theta)),out=V(sin(theta),0,cos(theta))
  const w=R(.00117,.00459)
  const twist=R(-1.55,1.55),hook=R(-.61,.61),seed=random()*173
  const tilt=R(.015,.49)
  const fold=R(.21,.66)
  const faded=mix(rgb,[.414,.296,.129],R(.07,.78))
  const limp=R(.4,.86),down=R(.03,.95)
  let prev
  blade(cursor(),segments)
  for(let j=0;j<=segments;j++){
   const t=j/segments,t2=t*t
   const rise=height*t*(1.-down*t2)
   const r=reach*t*(tilt+(1-tilt)*t)
   const m=base.clone().addScaledVector(out,r).addScaledVector(side,hook*r*t)
   m.y+=rise
   const slope=height*(1-3*down*t2),push=reach*(tilt+2*t*(1-tilt))
   const tangent=out.clone().multiplyScalar(push).addScaledVector(side,hook*(r+push*t))
   tangent.y=slope
   tangent.normalize()
   const spoke=side.clone().applyAxisAngle(tangent,twist*t+.28*sin(6*t+seed))
   const rib=V().crossVectors(spoke,tangent).normalize()
   const width=w*(broken?1-.60*t:(1-.476*t)*max(.019,1-t**3.76))
   const sun=max(.083,min(1,.1+2.99*m.y+.46*t))
   const tone=scale(mix(rgb,faded,t*t),sun*(.9+.164*sin(t*11+seed)))
   let start
   for(let k=-1;k<=1;k++){
    const point=m.clone().addScaledVector(spoke,width*k)
    if(k===0)point.addScaledVector(rib,fold*width)
    if(broken&&j===segments)point.addScaledVector(tangent,w*(k*limp+R(-1.17,1.17)))
    const v=mark(point,scale(tone,k===0?.817:1.08),k,t,0,seed)
    if(k===-1)start=v
   }
   if(j){
    quad(prev,prev+1,start,start+1)
    quad(prev+1,prev+2,start+1,start+2)
   }
   prev=start
  }
 }
 for(let i=0;i<clump;i++){
   const a=2.399963*i+random()*.57
   const radius=.128*pow(random(),1.53)
   const base=V(radius*sin(a),-.019,radius*cos(a))
   const tint=scale(hues[Math.floor(random()*hues.length)],R(.47,1.19))
   const short=R(.31,.91)
   const h=cut?R(.045,.138):R(.19,.465)*(.62+.38*(1-radius*7.1))
   leaf(tint,base,a,h,cut?R(.055,.164):R(.068,.298)*short,cut?5:9,cut?i%3!==0:i%8===0)
 }
 if(!cut){
  const n=[4,2,5,0][style]
  for(let i=0;i<n;i++){
   const a=i*2.399963+random()*.39
   const out=V(sin(a),0,cos(a)),side=V(cos(a),0,-sin(a))
   const height=R(.263,.492),reach=R(.053,.238),hook=R(-.12,.13)
   const seed=random()*97
   const straw=scale([.362,.232,.104],R(.63,1.01))
   const stem=t=>{
    const q=out.clone().multiplyScalar(.038+reach*t*(.47+.53*t)).addScaledVector(side,t*t*hook)
    q.y=height*(t-.044*t*t*t)-.018
    return q
   }
   lodStem(cursor())
   for(let j=0;j<=9;j++){
     const t=j/9,width=(j===5?1.45:1)*(.00148-.00063*t)
     const rgb=scale(straw,min(1,.197+t*1.39))
     for(let k=0;k<4;k++){
       const m=stem(t).addScaledVector(out,width*cos(k*PI/2)).addScaledVector(side,width*sin(k*PI/2))
       const v=mark(m,rgb,k*.5,t,1,seed)
       if(k===3&&j)for(let l=0;l<4;l++){
        const A=v-3+l,B=v-3+(l+1)%4
        quad(A-4,B-4,A,B)
       }
     }
   }
   leaf(straw,stem(.31),a+1.6,R(.072,.15),R(.066,.23),5,false)
   leaf(mix(straw,hues[0],.38),stem(.556),a-1.3,.095,.115,5,false)
   const w=R(.0046,.008),len=R(.045,.093)
   const tip=stem(1),along=tip.clone().sub(stem(.9)).normalize()
   const U=V().crossVectors(along,side).normalize(),Vv=V().crossVectors(U,along)
   const flowers=[[.43,.317,.156],[.318,.17,.099],[.38,.316,.233],[.314,.137,.089]]
   const flower=flowers[(i+style)%4]
   panicle(cursor())
   for(let j=0;j<58;j++){
    const t=j/58
    const angle=tau*j*.381966+random()*.23
    const ray=U.clone().multiplyScalar(sin(angle)).addScaledVector(Vv,cos(angle))
    const right=V().crossVectors(ray,along)
    const root=tip.clone().addScaledVector(along,(t-.055)*len).addScaledVector(ray,w*.018)
    const r=w*(.43+.77*max(0,sin(t*PI))**.42)*R(.61,1.114)
    const plume=scale(flower,R(.73,1.26))
    const ear=ray.clone().multiplyScalar(r*.681).addScaledVector(along,r*1.12)
    const amber=mix(plume,[.156,.069,.037],random()*.51)
    let start
    for(const [d,w,gain] of [[0.,.00041,.18],[.42,.00142,.58],[.68,.00116,.97],[1.,.000036,1.12]]){
      const mid=root.clone().addScaledVector(ear,d)
      const at=mark(mid.clone().addScaledVector(right,-w),scale(amber,.79*gain),-1,d,2,seed)
      mark(mid.clone().addScaledVector(ray,.91*w),scale(amber,gain),0,d,2,seed)
      mark(mid.clone().addScaledVector(right,w),scale(amber,gain),1,d,2,seed)
      if(d>0){
       quad(start,start+1,at,at+1)
       quad(start+1,start+2,at+1,at+2)
      }
      start=at
    }
    for(let awn=0;awn<5;awn++){
      const girth=R(.000069,.00023)
      const end=root.clone().addScaledVector(along,r*R(.84,2.18)).addScaledVector(ray,r*R(.92,1.54)).addScaledVector(right,R(-.0056,.0056))
      const P=mark(root.clone().addScaledVector(right,-girth),scale(plume,.36),-1,t,2,seed)
      mark(root.clone().addScaledVector(right,girth),scale(plume,.81),1,t,2,seed)
      mark(end.clone().addScaledVector(right,-.162*girth),scale(plume,1.31),-1,t,2,seed)
      mark(end.clone().addScaledVector(right,.162*girth),scale(plume,1.29),1,t,2,seed)
      quad(P,P+1,P+2,P+3)
    }
   }
  }
 }
 return make()
}


// A gust travels toward the free hems (world -X). World-space displacement
// must be transformed back through the full instance scale before drawing.
export function lean(mesh,clock){
 for(const m of [mesh.material,mesh.customDepthMaterial]){
  if(!m)continue
  const compile=m.onBeforeCompile,key=m.customProgramCacheKey
  m.customProgramCacheKey=()=>key.call(m)+'|wind-buffel'
  m.onBeforeCompile=function(shader,renderer){
   compile.call(m,shader,renderer)
   shader.uniforms.uFieldTime=clock
   shader.vertexShader='uniform float uFieldTime; attribute vec4 aStem; varying vec4 vStem;\n'+shader.vertexShader
    .replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vStem=aStem;
      mat3 stand=mat3(instanceMatrix);
      vec2 anchor=instanceMatrix[3].xz;
      vec2 tip=anchor+(stand*position).xz;
      float h=max(.0,position.y*length(stand[1]));
      float sweep=sin(dot(anchor,vec2(.83,-.18))+uFieldTime*1.32)
               +.48*cos(dot(tip,vec2(1.94,.83))+uFieldTime*3.431);
      float seed=aStem.w+dot(anchor,vec2(-1.43,.56));
      float chafe=sin(seed+uFieldTime*6.9+2.31*h)+.52*sin(8.574*uFieldTime+seed*2.5+6.24*h);
      float push=.414+.211*sweep+.0757*chafe;
      vec3 bend=h*h*vec3(-push,-.51*h*push*push,.118+.139*cos(3.3*tip.y+1.324*uFieldTime)+.047*chafe);
      transformed+=(bend*stand)/vec3(dot(stand[0],stand[0]),dot(stand[1],stand[1]),dot(stand[2],stand[2]));
    `)
   if(m.isMeshDepthMaterial)return
   shader.fragmentShader='varying vec4 vStem;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      float width=abs(vStem.x);
      float vein=1.-smoothstep(.019,.125,width);
      float edge=smoothstep(.82,1.,width);
      float thread=cos(vStem.x*34.1+vStem.w+vStem.y*2.946);
      float faded=.12*sin(16.*vStem.y+vStem.w)+.036*cos(vStem.y*81.+vStem.x*6.);
      float leaf=1.-step(.5,vStem.z);
      diffuseColor.rgb*=(1.+leaf*(.126*edge+.29*vein+.063*thread+faded));
      diffuseColor.rgb*=1.+step(1.8,vStem.z)*(.12*thread+.41*vein+.068*edge);
    `).replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      float fuzz=smoothstep(.6,1.9,vStem.z);
      float lightFraction=.746;
      #ifdef KURA_SOLAR_SHADOW
       lightFraction=.18+.82*kuraSunVisibility;
      #endif
      vec3 behindSun=normalize(mat3(viewMatrix)*uSunDir);
      float through=max(0.,dot(-geometryViewDir,behindSun));
      vec3 ochre=diffuseColor.rgb*vec3(1.,.724,.319);
      reflectedLight.directDiffuse+=ochre*lightFraction*(.236+.259*fuzz)*(.29+pow(through,7.)*3.7);
      reflectedLight.indirectDiffuse*=.91+.23*vStem.y;
    `)
  }
 }
}
