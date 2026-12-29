import {skinTag} from './akasha/diffusion.mjs'
import * as T from 'three'

// Local coordinates per connected shell. They stay pinned in bind space
// through elbow bends and falls, without adding material groups to the GLB.
function parts(geometry){
 const P=geometry.attributes.position, idx=geometry.index?.array
 const links=Int32Array.from({length:P.count},(_,i)=>i)
 function rep(i) {while(links[i]!==i) i=links[i]=links[links[i]];return i}
 if(idx)for(let j=0;j<idx.length;j+=3){
   let i=rep(idx[j]); links[rep(idx[j+1])]=i;links[rep(idx[j+2])]=i
 }
 const components = new Map()
 for(let i=0;i<P.count;i++){
   const root=rep(i)
   if(!components.has(root))components.set(root,{first:i,indices:[],low:[1e4,1e4,1e4],high:[-1e4,-1e4,-1e4]})
   const part=components.get(root)
   part.indices.push(i)
   for(let k=0;k<3;k++){
    const x=P.getComponent(i,k)
    part.low[k]=Math.min(part.low[k],x)
    part.high[k]=Math.max(part.high[k],x)
   }
 }
 return Array.from(components.values())
}

const [PLAIN, PLATE, SKIRT, SHIELD, CUFF, HAIR, SHOULDER, ARM, GREAVE, HELM, BELT, WRAP, ELBOW, FOREARM, BREAST] =
  Array.from({length:15},(_,i)=>i)

function label(joint, size, center, n, archer) {
  const [w,h,d]=size, [x,y,z]=center
  if (!joint) return PLAIN
  if (joint==='HandL' && !archer && w>.49 && h>.5) return SHIELD
  if (joint==='Head') {
    if (w>.16 && y>1.59 && n>70) return archer ? WRAP : HELM
    if (z<.022 && w>.16 && y>1.50 && (n===48 || n===60)) return HAIR
  }
  if (archer && joint==='Spine' && w>.40 && y>1.26) return BREAST
  if (joint.startsWith('UpperArm') && h>.20) return ARM
  if (joint.startsWith('UpperArm') && (n===14 || n===40)) return ELBOW
  if (joint.startsWith('ForeArm') && (n===16 || n===32)) return FOREARM
  if (joint.startsWith('ForeArm') && n===18 && Math.max(h,d,w)>.17) return CUFF
  if (joint.startsWith('Foot') && h>.27) return GREAVE
  if (joint.startsWith('Thigh') && w>.38) return SKIRT
  if (joint==='Chest' && Math.abs(x)>.15 && w>.16 && d>.17 && h>.096 && y>1.26) return SHOULDER
  if ((joint==='Hips' || joint==='Spine') && w>.30 && h<.115) return y<.96 ? BELT : PLATE
  return PLAIN
}

// Convert the authored vertex paints to independent finish weights. These
// distinguish overlapping warm tones, e.g. a brass armlet on bare skin.
const swatches = [
  [0x333044,0x4f4450,0x34374a,0x25303f,0x414958,0x29314a,0x68272b,0xd9d9cf,0xbcb5a3],
  [0xe2aa51,0xae713a,0x76503c,0x996241,0xc48a43,0xe9b45e,0xd9b05b,0xe3a94c],
  [0x28335c,0xa52c24,0x62282a,0x852c27,0x994331,0xac4032,0x551c28,0x711b23],
  [0xa95536,0xbc724a,0x905034,0xaa6541,0xac6845,0xc17850],
  [0x502d23,0x422222,0x6d3825,0x281918,0x251818,0x784631,0x734328,0x774123],
].flatMap((set,kind)=>set.map(hex=>{
  const {r,g,b}=new T.Color(hex)
  return {r,g,b,kind,sum:r*r+g*g+b*b}
}))
function paint(r,g,b) {
  let nearest=1e6, result=4
  for (const c of swatches) {
    const gain=(r*c.r+g*c.g+b*c.b)/c.sum
    const d=(r-gain*c.r)**2+(g-gain*c.g)**2+(b-gain*c.b)**2+.0024*c.sum*(gain-.94)**2
    if (d<nearest) {nearest=d;result=c.kind}
  }
  return result
}
// The spearman nape has three straight rings. Taper the bottom two, then
// sweep small curved locks down the back in the same indexed skinned draw.
// Only the loaded geometry changes. Copy each root's exact Head weights.
function dressNape(geo,indices) {
  if (indices.length!==48 || !geo.index) return
  const a=geo.attributes, p=a.position
  const roots=Array.from({length:19},(_,i)=>i)
  const rows=7, sides=5, extra=roots.length*rows*sides, n=p.count
  const out={}
  for (const [key,src] of Object.entries(a)) {
    const data=new src.array.constructor((n+extra)*src.itemSize)
    data.set(src.array)
    out[key]=new T.BufferAttribute(data,src.itemSize,src.normalized)
  }
  const index=new Uint16Array(geo.index.count+roots.length*(rows-1)*sides*6)
  index.set(geo.index.array)
  let cursor=geo.index.count
  const sample=(row,i)=>new T.Vector3().fromBufferAttribute(p,indices[row*16+(i%16)])
  const centers=[0,1,2].map(row=>{
    const c=new T.Vector3()
    for(let j=0;j<16;j++)c.add(sample(row,j))
    return c.multiplyScalar(1/16)
  })
  for(let row=0;row<2;row++)for(let j=0;j<16;j++) {
    const v=sample(row,j).lerp(centers[row],row?.068:.23)
    v.y+=(row?.004:.011)*Math.sin(j*4.61)
    out.position.setXYZ(indices[row*16+j],v.x,v.y,v.z)
  }
  for(const lock of roots){
    const phase=lock*1.84
    const k=3.43+lock*.51
    const j=Math.floor(k)
    const ring=row=>sample(row,j).lerp(sample(row,j+1),k-j)
    const tip=ring(0), top=ring(2)
    const radial=ring(1).sub(centers[1]).setY(0).normalize()
    const tangent=new T.Vector3(radial.z,0,-radial.x)
    const source=indices[32+j]
    for(let r=0;r<rows;r++) {
      const t=r/(rows-1), arc=Math.sin(Math.PI*t)
      const at=top.clone().lerp(tip,t)
      at.y+=.007-t*(.015+.019*(1+Math.sin(phase))*.5)
      at.addScaledVector(radial,.015*arc-.023*(1-t)**3-.010*t**4+.003*Math.cos(t*10+phase))
      at.addScaledVector(tangent,.013*Math.sin(phase+t*5)+.007*Math.cos(t*9+.4*phase))
      const width=.001+.016*(.82+.18*Math.cos(phase))*(1-t**4)
      for(let s=0;s<sides;s++){
        const angle=s/sides*Math.PI*2, ca=Math.cos(angle), sa=Math.sin(angle)
        const b=n+(lock*rows+r)*sides+s
        const q=at.clone().addScaledVector(radial,ca*width*.61).addScaledVector(tangent,sa*width)
        const normal=radial.clone().multiplyScalar(ca).addScaledVector(tangent,.61*sa).normalize()
        out.position.setXYZ(b,q.x,q.y,q.z)
        out.normal.setXYZ(b,normal.x,normal.y,normal.z)
        out.finishFrame.setXYZW(b,q.x-centers[1].x,1-t,q.z-centers[1].z,HAIR)
        out.color.setXYZ(b,.033+.009*Math.sin(phase),.014,.010)
        out.skinIndex.copyAt(b,a.skinIndex,source)
        out.skinWeight.copyAt(b,a.skinWeight,source)
        if(r>0) {
          const c=b-sides, d=c+(s+1===sides?1-sides:1)
          index.set([c,b,d,d,b,d+sides],cursor)
          cursor+=6
        }
      }
    }
  }
  for(const [key,attr] of Object.entries(out))geo.setAttribute(key,attr)
  geo.setIndex(new T.BufferAttribute(index,1))
}

function prepare(mesh, archer, alt, portraits) {
  const geo=mesh.geometry
  if(geo.attributes.finishFrame) return
  const {position:p,color,skinIndex}=geo.attributes
  if(!color) return
  const frames=new Float32Array(p.count*4), mask=new Uint8Array(p.count*4)
  const shield=alt?new T.Vector3(.143,1.112,.341):new T.Vector3(.184,1.038,.310)
  const invShield=new T.Quaternion().setFromEuler(new T.Euler(
    alt?.11:-.102,alt?-.106:.244,alt?-.06:.17,'YXZ')).invert()
  const v=new T.Vector3(), axis=new T.Vector3(), wrist=new T.Quaternion()
  let nape,hairline
  for (const part of parts(geo)) {
    const {first,indices,low,high}=part
    const joint=mesh.skeleton?.bones[skinIndex?.getX(first)]?.name
    const size=high.map((x,i)=>x-low[i])
    const center=high.map((x,i)=>(x+low[i])*.5)
    const region=label(joint,size,center,indices.length,archer)
    if(region===HAIR){
      if(!archer)nape=indices
      hairline=first
    }
    const axial=region===CUFF || region===ARM || region===FOREARM
    const sign=Math.sign(center[0])
    const face=joint==='Head' && indices.length>500
    const leg=joint?.startsWith('Shin') && center[1]>.50
    const offset=new T.Vector3(...center)
    let length=0
    if (axial) {
      // Cuffs and biceps are swept rings. Recover the exact axis from
      // their end circles, independent of each character's rest posture.
      const count=region===CUFF?9:8
      offset.setScalar(0)
      axis.setScalar(0)
      for (let j=0;j<count;j++) {
        offset.add(v.fromBufferAttribute(p,indices[j]))
        axis.add(v.fromBufferAttribute(p,indices[indices.length-count+j]))
      }
      offset.divideScalar(count)
      axis.divideScalar(count).sub(offset)
      length=axis.length()
      wrist.setFromUnitVectors(axis.normalize(),new T.Vector3(0,1,0))
    }
    for (const i of indices) {
      v.fromBufferAttribute(p,i)
      let kind=paint(color.getX(i),color.getY(i),color.getZ(i))
      if (face || region===ARM) kind=3
      if (leg) kind=2
      if (region===HAIR) kind=4
      if (kind<4) mask[i*4+kind]=255
      if (region===SHIELD) {
        v.sub(shield).applyQuaternion(invShield)
        v.set(v.x,v.z,v.y)
      } else if (axial) {
        v.sub(offset).applyQuaternion(wrist)
        v.y/=Math.max(.01,length)
        if(archer && region===ARM)v.y=1-v.y
      } else {
        v.sub(offset)
        if (region===SHOULDER && !archer) v.applyAxisAngle(new T.Vector3(0,0,1),sign*.265)
        v.y=.5+v.y/Math.max(.01,size[1])
      }
      v.toArray(frames,i*4)
      frames[i*4+3]=region
    }
  }
  geo.setAttribute('finishFrame',new T.BufferAttribute(frames,4))
  geo.setAttribute('finishPaint',new T.BufferAttribute(mask,4,true))
  // All components below the first hair ring on the head joint belong
  // to the original head. Replace them before splitting the shield groups.
  if(portraits&&hairline){
    mesh.userData.fittedHelmet=!archer
    const head=mesh.skeleton.bones.findIndex(b=>b.name==='Head'),keep=[]
    const ids=geo.index.array
    for(let k=0;k<ids.length;k+=3){
      const i=ids[k]
      if((i<hairline||!archer)&&skinIndex.getX(i)===head)continue
      keep.push(i,ids[k+1],ids[k+2])
    }
    geo.setIndex(keep)
  }
  if(nape&&!portraits)dressNape(geo,nape)
}

const varying = /* glsl */ `
  varying vec3 finishRest;
  varying vec4 finishCoord;
  varying vec4 finishMask;
`
const helper = /* glsl */ `
  float forgeHash(vec3 p) {
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float forgeNoise(vec3 p) {
    vec3 q=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    vec2 u=vec2(0.,1.);
    return mix(mix(mix(forgeHash(q),forgeHash(q+u.yxx),f.x),
                   mix(forgeHash(q+u.xyx),forgeHash(q+u.yyx),f.x),f.y),
               mix(mix(forgeHash(q+u.xxy),forgeHash(q+u.yxy),f.x),
                   mix(forgeHash(q+u.xyy),forgeHash(q+u.yyy),f.x),f.y),f.z)-.5;
  }
  float chasedLine(float dist,float radius,float pixel) {
    return 1.-smoothstep(max(0.,radius-pixel),radius+pixel,abs(dist));
  }
`

const surface = /* glsl */ `
  vec3 fp=finishRest, fLocal=finishCoord.xyz;
  int zone=int(finishCoord.w+.5);
  float steel=finishMask.x, gilt=finishMask.y, cloth=finishMask.z, flesh=finishMask.w;
  float phi=atan(fLocal.x,fLocal.z+.000001);
  float turns=phi*.15915494;
  float fy=fLocal.y;
  float pixel=length(fwidth(fp));
  float fineScale=1.-smoothstep(.002,.007,pixel);
  float readScale=1.-smoothstep(.005,.019,pixel);
  float aa=clamp(pixel*.42,.0005,.006);
  float dye=forgeNoise(fp*17.);
  float beat=forgeNoise(fp*96.);
  float grit=forgeNoise(fp*330.)*fineScale;
  float score=forgeNoise(fp*vec3(33.,427.,68.))*fineScale;
  float lace=0., groove=0., shade=1., swell=0., fold=0.;
  vec3 ink=diffuseColor.rgb;
  #if VANGUARD_RANK >= 0
    // A charcoal-blue iron oxide under the kaurava harness. Rein in the
    // pure blue of the old enamel and dye the garrison cloth with madder.
    float blueDye=smoothstep(.001,.042,ink.b-ink.r);
    ink=mix(ink,vec3(.090,.084,.077)*(.51+2.07*ink.b),blueDye*(1.-flesh));
    float redWool=smoothstep(.018,.13,ink.r-ink.b)*cloth;
    ink=mix(ink,vec3(.201,.022,.009)*(.63+ink.r),redWool*.84);
    ink*=1.-gilt*.14;
    #if VANGUARD_RANK == 2
     ink*=mix(vec3(1.),vec3(1.21,.92,.59),gilt);
    #endif
  #endif
  if(zone==27){
    float w=mix(.434,.392,fLocal.z);
    float h=mix(.116,.080,fLocal.z);
    vec2 st=fLocal.xy*vec2(w,h);
    float rim=chasedLine(min(st.y,h-st.y)-.012,.00076,aa);
    float inside=smoothstep(.009,.018,min(st.y,h-st.y));
    float middle=st.y-.46*h;
    float waves=.013*cos(st.x*184.);
    float curve=chasedLine(abs(middle-waves)-.0022,.00089,aa);
    float core=chasedLine(abs(middle+waves)-.0022,.00064,aa);
    float points=chasedLine(length(vec2(mod(st.x+.013,.026)-.013,middle))-.0027,.00087,aa);
    lace=.913*rim+inside*max(curve,.73*max(core,points))*.78;
    groove=.7*chasedLine(abs(middle-waves)-.0036,.00061,aa);
    swell=.34*lace-.19*groove;
  }else if(zone==26){
    vec2 uv=fLocal.xy;
    vec2 p=abs(uv-.5)*vec2(.382,.266);
    float border=min(.191-p.x,.133-p.y);
    float inside=smoothstep(.015,.023,border);
    float mate=chasedLine(border-.022,.00112,aa);
    float stem=chasedLine(border-.027,.00067,aa);
    vec2 arabesque=(uv-.5)*vec2(18.,12.);
    vec2 r=vec2(arabesque.x+arabesque.y,arabesque.x-arabesque.y);
    vec2 line=abs(fract(r*.5+.5)-.5);
    float brass=max(chasedLine(line.x*.033,.00067,aa),chasedLine(line.y*.033,.00067,aa));
    float pin=chasedLine(length(line)*.029-.004,.00085,aa);
    vec2 lattice=vec2(p.x*.86,p.y);
    float wave=.016+.0036*cos((p.x+p.y)*151.);
    float scroll=chasedLine(border-wave,.00068,aa);
    float angle=atan(lattice.x,lattice.y+.00001);
    float arc=.078+.009*sin(9.*angle)+.012*cos(6.*angle);
    float leaf=chasedLine(length(lattice)-arc,.00092,aa);
    float water=chasedLine(length(lattice)-arc-.004,.00057,aa);
    float outside=smoothstep(arc,arc+.02,length(lattice));
    #if VANGUARD_RANK == 1
     leaf*=.25;water*=.21;
    #endif
    groove=.66*pin+.54*mate+.35*brass;
    lace=.772*mate+.71*stem+.485*scroll+.888*leaf+.74*water;
    lace+=inside*(.41*pin+.14*brass)*outside;
    shade*=.933-.14*groove;
    swell=.486*lace+.16*brass;
  }else if(zone==25){
    // Twin rows of zari along the selvage of a garnet silk panel.
    vec2 uv=fLocal.xy;
    fp=vec3(uv*vec2(.3,.38),.033);
    float u=abs(uv.x-.5),v=uv.y;
    float cut=min(.5-u,1.08*(1.-v));
    float twill=sin(uv.x*1291.-uv.y*807.)*cos(uv.y*1413.+uv.x*667.);
    float line=chasedLine((cut-.019)*.3,.0018,aa)+chasedLine((cut-.108)*.3,.00108,aa);
    float inside=chasedLine((cut-.084)*.3,.00069,aa);
    float weave=.056+.024*cos(156.*(u+.96*v));
    float outline=chasedLine((cut-weave)*.3,.00118,aa);
    vec2 cell=vec2((u-.276)*3.74,mod(v*6.44-.1,1.)-.5);
    float rosette=length(cell)-.109-.052*sin(6.*atan(cell.x,cell.y+.0001));
    float flower=chasedLine(rosette*.064,.00137,aa)*(1.-smoothstep(.83,.89,v));
    vec2 stem=vec2(uv.x-.5,(v-.541)*.97);
    float r=length(stem),a=atan(stem.x,stem.y+.00001);
    float leaf=.149+.035*cos(a*6.)+.016*cos(a*12.);
    float wheel=chasedLine((r-leaf)*.31,.0018,aa)+chasedLine((r-.102)*.31,.00124,aa);
    float spokes=chasedLine(r*sin(a*4.)*.31,.0011,aa)*(1.-smoothstep(.065,.098,r));
    float bud=chasedLine((abs(u-.091*sin(9.*v))-.022)*.27,.00093,aa);
    bud*=smoothstep(.1,.18,v)*(1.-smoothstep(.29,.357,v));
    float gold=min(1.,.92*line+.57*inside+.77*outline+.65*flower+.71*wheel+.82*spokes+bud);
    ink=mix(ink,vec3(.674,.324,.096),gold);
    ink*=1.+.23*twill*fineScale;
    gilt=gold*.79;
    shade*=.55+.45*smoothstep(.071,.432,v);
    swell=.35*gold;
    cloth=1.-gold*.82;
  }else if(zone==24){
    vec2 p=vec2((fLocal.x-.5)*.052,fLocal.y*.115);
    float border=chasedLine(abs(p.x)-.022,.00066,aa);
    float stem=.006*sin((p.y-.026)*92.)+.003;
    float running=chasedLine(abs(p.x)-stem,.00071,aa);
    float drop=length((vec2(abs(p.x),p.y)-vec2(.009,.052))*vec2(1.,.52));
    running=max(running,chasedLine(drop-.005,.00086,aa));
    lace=.91*max(border,running)*smoothstep(.018,.023,p.y);
    swell=.47*lace;
    groove=.82*chasedLine(drop-.007,.0006,aa);
  }else if(zone==23){
    // A field of fine gold tendrils under the raised ribs of the vambrace.
    vec2 st=fLocal.xy*vec2(.213,.217);
    vec2 p=vec2(abs(st.x-.1065),st.y);
    float border=min(.1065-p.x,min(p.y,.217-p.y));
    float trim=chasedLine(border-.016,.00083,aa);
    float borderWave=.009+.003*cos((p.y+p.x)*481.);
    trim=max(trim,.92*chasedLine(border-borderWave,.00072,aa));
    float v=p.y+.006*cos(92.*p.x);
    vec2 sprig=vec2(p.x-.018-.008*cos(v*66.),mod(v,.054)-.027);
    float point=1.-smoothstep(.013,.024,abs(sprig.y));
    float petal=abs(sprig.x)-.011*point*sin(clamp((sprig.y+.025)*66.,0.,3.142));
    float edge=chasedLine(petal,.00089,aa)*point;
    vec2 b=vec2(p.x-.056-.013*cos(92.*p.y),mod(p.y,.051)-.0255);
    float vine=chasedLine(abs(b.x)-.005*sin(b.y*119.),.00077,aa);
    float stem=chasedLine(abs(p.x)-.0038,.00085,aa);
    float centre=chasedLine(length(vec2(b.x,b.y*.69))-.008,.00077,aa);
    float stems=min(1.,stem+edge+vine+centre);
    float bloom=chasedLine(length((p-vec2(.035,.115))*vec2(1.,.49))-.021,.00091,aa);
    lace=.94*max(trim,max(bloom,stems)*smoothstep(.016,.022,border));
    groove=.74*chasedLine(border-.020,.0012,aa);
    shade=.962-.21*groove;
    swell=.162*cos(p.x*456.)+.09*cos(p.y*71.);
  }else if(zone==20){
    float swirl=.021*sin(fy*7.+3.*phi)+.016*sin(fy*22.-phi);
    vec2 wood=vec2((turns+swirl)*57.,fy*2.47);
    float fibres=forgeNoise(vec3(cos(6.2831853*wood.x),sin(6.2831853*wood.x),wood.y*4.));
    float cut=smoothstep(.34,.85,fibres+.18*grit);
    shade=1.+.67*fibres*readScale+.24*beat;
    groove+=.71*cut;
    swell=.59*fibres*readScale;
  }else if(zone==21){
    float line=sin(fp.y*97.+fp.x*182.+6.*beat);
    float layer=cos(1100.*fp.x+593.*fp.y+13.*line);
    float polish=.46*layer+.49*line+.36*dye;
    swell+=.22*polish*fineScale;
    ink*=1.+polish*.27*readScale;
  }else if(zone==22){
    float detail=abs(fract(12.*turns)-.5)*.016;
    float band=abs(fract(21.*fy+.18*cos(12.*phi))-.5)*.041;
    groove=max(chasedLine(detail,.00076,aa),chasedLine(band,.0015,aa))*.92;
    lace=chasedLine(band-.0022,.00076,aa);
  }else if(zone==15){
    // Dhal. Wire inlay and petal-shaped bosses are in shield-local space
    // so chasing follows the convex staves as they split.
    vec2 plate=fLocal.xy;
    float r=length(plate),a=atan(plate.x,plate.y+.000001);
    float lobe=cos(12.*a),bar=abs(fract(a*1.9098593+.5)-.5);
    #if VANGUARD_RANK == 1
     float edge=.322;
    #else
     float edge=.302;
    #endif
    if(fLocal.z>.007){
     float ring=abs(r-(edge-.031));
     float distanceToRim=abs(r-edge+.064);
     float wire=abs(.40*lobe*.026+.017*sin(24.*a));
     float arches=abs(r-.151-.043*lobe-.014*cos(24.*a));
     float fleck=length(vec2((bar-.345)*.103,r-.174));
     float inner=abs(r-.094-.005*cos(32.*a));
     float tracery=min(abs(arches-.013),abs(arches-.004));
     tracery=min(tracery,min(abs(ring-.006),abs(inner-.004)));
     tracery=min(tracery,abs(fleck-.008));
     tracery=min(tracery,abs(distanceToRim-wire*.37));
     float dotted=length(vec2((fract(a*15.2788745+.5)-.5)*.018,ring));
     float rosette=abs(r-.052-.009*cos(8.*a));
     groove=.84*chasedLine(tracery,.0031,aa);
     lace=max(chasedLine(tracery,.00114,aa),chasedLine(dotted,.0024,aa));
     lace=max(lace,chasedLine(rosette,.0011,aa));
     shade*=mix(.71,1.,smoothstep(.091,.125,r)+1.-smoothstep(.072,.089,r));
     swell+=.31*cos(24.*a)*smoothstep(.091,.133,r);
     #if VANGUARD_RANK == 2
       float pin=abs(r-.204-.011*cos(a*36.));
       lace=max(lace,chasedLine(pin,.0016,aa));
     #endif
    }else{
     shade*=.78+.17*beat;
     groove=.82*chasedLine(bar-.5,.016,aa/.055);
    }
  }else if(zone==16||zone==19){
    float theta=atan(fLocal.z,fLocal.x+.00001);
    float h=fy-(zone==16?.073:.086);
    float repeat=zone==16?14.:28.;
    float scallop=abs(fract(theta*.15915494*repeat+.5)-.5);
    float tooth=(zone==16?.038:.019)*(1.-1.73*scallop);
    float arch=abs(abs(h)-tooth);
    groove=.76*chasedLine(arch,.0044,aa);
    lace=chasedLine(arch,.00127,aa);
    lace=max(lace,chasedLine(length(vec2(scallop*.061,h)),.0031,aa));
    swell=.35*cos(theta*repeat);
  }else if(zone==17){
    float line=abs(fLocal.x-.005*sin(45.*fy));
    float wire=abs(line-.023-.007*sin(79.*fy));
    groove=.49*chasedLine(wire,.0031,aa);
    lace=.73*chasedLine(wire,.0011,aa);
  }else if(zone==18){
    shade*=.73+beat*.43;
    swell=.065*dye;
  }else if (zone==${SKIRT}) {
    // Pleated silk. Two rows of narrow metallic thread enclose a repeated
    // lozenge with a small woven dot in the centre.
    float h=fp.y-.634-.012*sin(4.*phi)-.010*cos(9.*phi);
    float cell=abs(fract(turns*24.+.5)-.5);
    float band=abs(h);
    lace=max(chasedLine(band-.026,.0026,aa),chasedLine(band-.034,.0009,aa));
    lace=max(lace,chasedLine(cell*.045+band-.019,.0017,aa));
    lace=max(lace,chasedLine(length(vec2(cell*.053,h)),.0037,aa));
    float vertical=phi*14.+sin(phi*3.+fp.y*4.)*.68;
    fold=cos(vertical)*.23-cos(vertical*2.+.51)*.105;
    shade*=clamp(.83+fold-.23*smoothstep(.728,.884,fp.y),.38,1.08);
    float flowers=length(vec2((fract(12.*turns+.5)-.5)*.115,fp.y-.73));
    lace=max(lace,.7*chasedLine(flowers-.011,.0017,aa));
    swell+=fold*.94;
  } else if (zone==${PLATE} || zone==${BELT} || zone==${SHOULDER} || zone==${CUFF} || zone==${GREAVE}) {
    bool cuff=zone==${CUFF}, cap=zone==${SHOULDER};
    float extent=cuff?.165:(cap?.133:(zone==${GREAVE}?.29:.075));
    float f=(fy-(cuff?.48:cap?.44:zone==${GREAVE}?.60:.52))*extent;
    float reps=cuff?9.:cap?12.:zone==${GREAVE}?9.:18.;
    float cell=abs(fract(turns*reps+.5)-.5);
    float width=cuff?.033:cap?.024:zone==${GREAVE}?.053:.017;
    if(zone==${BELT}) {
      ink=mix(ink,vec3(.078,.035,.019),.78);
      gilt*=.26;
      steel*=.26;
    }
    // Repeated pointed arches and tiny hammered studs. The dark engraving
    // sits beside the burnished edge to preserve relief in backlight.
    float curve=(.73-5.15*cell*cell)*width;
    float wire=abs(f-curve);
    groove=.44*chasedLine(wire,.0041,aa);
    lace=.91*chasedLine(wire,.00135,aa);
    lace=max(lace,chasedLine(abs(f)-width,.00155,aa));
    lace=max(lace,chasedLine(length(vec2(cell*.052,f+.29*width)),cap?.0036:.0029,aa));
    if(cuff || zone==${GREAVE}) {
      lace=max(lace,chasedLine(abs(f)-width-.008,.002,aa));
      shade*=.68+.32*smoothstep(0.,.21,min(fy,1.-fy));
    } else {
      shade*=.64+.36*smoothstep(.0,.27,1.-fy);
    }
  } else if (zone==${BREAST} && fLocal.z>.07) {
    // A small punched sun sits between the shoulder belt and bowstring.
    vec2 radial=fp.xy-vec2(.004,1.282);
    float r=length(radial), a=atan(radial.y,radial.x+.00001);
    float corona=.031+.011*cos(a*12.);
    float ray=chasedLine(r-corona,.0016,aa);
    float boss=chasedLine(r-.015,.002,aa);
    lace=max(.76*ray,max(boss,chasedLine(r,.006,aa)));
    groove=.51*chasedLine(r-corona,.0046,aa);
    swell+=.31*(1.-smoothstep(.009,.016,r));
  } else if (zone==${SHIELD}) {
    float r=length(fLocal.xz);
    float cell=abs(fract(turns*32.+.5)-.5);
    if (fy>0.) {
      float edge=abs(r-.244);
      lace=max(chasedLine(edge-.006,.0014,aa),chasedLine(edge+cell*.026-.01,.0018,aa));
      float petal=abs(r-.164)+abs(fract(turns*16.)-.5)*.159;
      groove=.54*chasedLine(petal-.063,.004,aa);
      lace=max(lace,.88*chasedLine(petal-.063,.0015,aa));
      lace=max(lace,chasedLine(abs(r-.113)-.004,.0014,aa));
      shade*=.62+.38*smoothstep(.088,.117,r);
    } else {
      groove=.50*chasedLine(fract((r+.004)/.047)-.5,.038,aa/.047);
      shade*=.58+.38*smoothstep(.06,.24,r);
    }
  } else if (zone==${ARM}) {
    float gap=abs(fy-.474);
    float strap=1.-smoothstep(.044,.056,gap);
    ink=mix(ink,vec3(.068,.026,.016),strap);
    flesh=1.-strap;
    lace=chasedLine((gap-.029)*.28,.0018,aa);
    lace=max(lace,chasedLine(abs(fract(turns*13.)-.5)*.035+gap*.23-.010,.0013,aa));
    shade*=.67+.33*smoothstep(.08,.32,fy);
    shade*=.60+.40*smoothstep(.046,.102,gap);
    swell+=strap*.24;
  } else if (zone==${HAIR}) {
    float strand=phi*19.+sin(fy*7.+phi*3.)*.95+dye;
    float locks=sin(strand)+.45*sin(2.*strand)+.56*sin(4.*strand)*readScale;
    swell+=.42*locks;
    shade*=.86+.24*locks-.24*fy;
    ink=mix(ink,vec3(.035,.015,.008),.64);
  } else if (zone==${HELM} || zone==${WRAP}) {
    float band=fy+.057*sin(3.*phi);
    lace=chasedLine((band-.263)*.145,.0019,aa);
    if(cloth>.45 || zone==${WRAP}) {
      float wrap=cos(band*32.+sin(phi*2.)+cos(phi)*2.86);
      shade*=.88+.19*wrap;
      swell+=.24*wrap;
    } else {
      float arch=cos(phi*8.)*.15;
      groove=.52*chasedLine((fy-.38+arch)*.16,.0042,aa);
      lace=max(lace,chasedLine((fy-.38+arch)*.16,.0017,aa));
    }
  }
  if(zone==${ELBOW} || zone==${FOREARM} || zone==${ARM}) {
    // A worn leather elbow cop wraps the hinge between the arm bands.
    float end=zone==${ELBOW}?0.:(zone==${ARM}?fy:fy*.57);
    float leather=1.-smoothstep(.175,.184,end);
    ink=mix(ink,vec3(.108,.043,.025),leather);
    flesh*=1.-leather;
    float stitch=chasedLine((end-.146)*.27,.0019,aa)*smoothstep(-.8,-.1,sin(phi*31.));
    lace=max(lace,stitch);
    shade*=1.-.25*chasedLine(end-.117,.016,aa);
  }
  float wear=smoothstep(.10,.40,score+.30*beat)*readScale;
  float oxidation=smoothstep(.055,.46,dye+.56*beat);
  lace*=readScale*(.92-.33*oxidation);
  float metal=clamp(gilt+.78*steel,0.,1.);
  // Let dark iron keep its blue cast, and expose warm metal through the
  // oxidized surface. Warm, diffuse arms stay distinct from bronze.
  ink*=mix(vec3(1.),vec3(1.23,1.18,1.09),steel);
  ink*=mix(vec3(1.),vec3(.79,.87,.98),flesh);
  if (zone==${ARM} || fp.y<1.35) {
    ink*=mix(vec3(1.),vec3(.82,.84,.91),flesh);
  }
  ink*=1.-.34*groove*readScale;
  ink=mix(ink,vec3(.70,.363,.098),lace);
  metal=mix(metal,1.,lace);
  float weave=sin(fp.x*1560.+fp.z*1430.)*sin(fp.y*1820.+fp.z*230.)*fineScale;
  float roughWear=(.49*dye+.52*beat+.30*grit)*readScale;
  ink*=1.+roughWear*(1.-.47*flesh)+weave*.29*cloth;
  ink=mix(ink,ink*vec3(.50,.77,.82),oxidation*.62*metal);
  ink*=1.+wear*metal*.54;
  // Fine grit collects along the lower edge and seams.
  float soil=(1.-smoothstep(.03,.48,fp.y+dye*.11))*(.13+.16*beat);
  if(fp.y>=0.) ink=mix(ink,vec3(.23,.117,.048),soil);
  diffuseColor.rgb=max(ink*shade,vec3(.0));
  float rough=mix(.68,.84,cloth)-flesh*.13;
  roughnessFactor=clamp(mix(rough,.327,metal)+.11*oxidation-.115*wear*metal
                        +.11*beat+.17*grit+.13*soil,.235,.91);
  metalnessFactor=metal*clamp(.94-.24*oxidation+.12*wear,.42,.97);
  if(zone==18)roughnessFactor=.59;
  if(zone==21)roughnessFactor=clamp(roughnessFactor*.71,.166,.4);
  float lift=(swell+.34*lace-.20*groove+(.67*beat+.52*grit-.22*wear)*(1.-.54*flesh)
              +cloth*.42*weave)*readScale;
`
const normalFinish = /* glsl */ `
  vec3 fDx=dFdx(-vViewPosition),fDy=dFdy(-vViewPosition);
  vec3 fSlope=fDx*inversesqrt(dot(fDx,fDx)+1.e-18)*dFdx(lift)
             +fDy*inversesqrt(dot(fDy,fDy)+1.e-18)*dFdy(lift);
  normal=normalize(normal-.32*fSlope);
`
const lightFinish = /* glsl */ `
  // Broad cool skylight and a grazing reflection to separate dark metal
  // from red clothing while the wearer turns across the setting sun.
  vec3 fSky=mat3(viewMatrix)*normalize(vec3(-.62,.73,.47));
  vec3 fView=normalize(vViewPosition);
  float fresnel=pow(1.-clamp(dot(fView,normal),0.,1.),3.);
  float orient=clamp(dot(normal,fSky)*.69+.31,0.,1.);
  float lobe=pow(max(0.,dot(normal,normalize(fSky+fView))),mix(16.,57.,metal));
  outgoingLight+=vec3(.17,.22,.32)*diffuseColor.rgb*orient;
  outgoingLight+=vec3(.78,.88,1.)*lobe*(.012+.117*metal)*(.82+.66*beat);
  outgoingLight+=vec3(.20,.235,.32)*fresnel*orient*(.14+.44*metal+.25*cloth);
`

// The army reduction retains the same craft-space masks and coordinates.
// Set the brow/skin response separately for those already baked into albedo.
export function chasing(shader, rank, tag=''){
  shader.fragmentShader='#define VANGUARD_RANK '+rank+'\n'+varying+helper+shader.fragmentShader
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+surface)
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+normalFinish)
    .replace('#include <opaque_fragment>',lightFinish+'\n#include <opaque_fragment>'+tag)
}
export const chasingVaryings=varying

// Call before upgradeGoWMaterials so the project's normal GI, fog and shadow
// hooks wrap this finish. Keep the original animated material on elephants.
export function finish(material,name,scene,rank=-1,portraits=false) {
  if (!scene || !/^(Spearman|Archer)-/.test(name)) return material
  scene.traverse(node=>{
    if (node.isMesh) prepare(node,name.startsWith('Archer'),name.endsWith('-B'),portraits)
  })
  material.customProgramCacheKey=()=>'Kaurava-finish-v3-'+rank
  material.onBeforeCompile=shader=>{
    shader.vertexShader=varying+'attribute vec4 finishFrame; attribute vec4 finishPaint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        finishCoord=finishFrame;
        finishMask=finishPaint;
        finishRest=position;
      `)
    chasing(shader,rank,'\nif(flesh>.82)'+skinTag)
  }
  return material
}
