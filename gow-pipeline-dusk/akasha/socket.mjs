import * as T from 'three'
import {profile} from './tears.mjs'

// Follow the *opening*, independently of the optical axis or head tilt. The
// intersection with the animated lid drives both the tear strip and the shadow.
const samples=17
function contour(face,eye,upper){
 const rows=profile(face,eye.position,upper)
 if(rows.length<24)return
 const shapes=face.morphTargetInfluences.length+1
 const table=new Float32Array(shapes*samples)
 let j=0
 for(let i=0;i<samples;i++){
  const x=.0244*(i/(samples-1)-.5)
  while(j+2<rows.length&&rows[j+1].p.x<x)j++
  const a=rows[j],b=rows[j+1]
  const t=T.MathUtils.clamp((x-a.p.x)/(b.p.x-a.p.x),0,1)
  const height=(p,q)=>1e3*(p.y+(q.y-p.y)*t)
  table[i]=height(a.p,b.p)
  for(let k=0;k<shapes-1;k++)table[i+(k+1)*samples]=height(a.morph[k],b.morph[k])
 }
 return table
}

const shade=/* glsl */`
 // Reorient the globe into the neutral frame of the skull.
 vec3 pEye=portEye+2.*cross(uRotation.xyz,cross(uRotation.xyz,portEye)+uRotation.w*portEye);
 float key=clamp((pEye.x+12.2)*(${samples-1}./24.4),0.,${samples-2}.9999);
 int id=int(key);
 vec2 arch=mix(uMargin[id],uMargin[id+1],fract(key));
 float lateral=1.-smoothstep(10.8,14.28,abs(pEye.x));
 float roof=arch.x-pEye.y;
 float lower=pEye.y-arch.y;
 float direct=smoothstep(-.96,3.56,roof);
 float down=smoothstep(-.67,1.78,lower);
 float cavity=lateral*down*direct;
 float safe=clamp(min(roof,lower),-.2,3.);
 float crease=exp(-5.*max(0.,safe));
 float profileLight=(.28+.72*lateral)*(.31+.69*direct)*(.63+.37*down);
 // Light entering the opposite side of the iris. The limbus lies under
 // a slightly cloudy film, with suspended pigment, fine arteries and streaks.
 float spanR=length(hit);
 vec2 q=hit*.174;
 float edge=smoothstep(.67,1.012,length(q));
 float shaft=atan(hit.y,hit.x+1.e-4);
 float grain=sin(31.*shaft+.6*sin(53.*shaft)+.88*spanR);
 float hill=cos(92.*shaft+.61*sin(7.*shaft+.3*spanR));
 float bright=smoothstep(.052,.643,-q.y+.25*q.x)*smoothstep(.41,.795,spanR*.175);
 float crypts=smoothstep(.42,1.03,.77*grain+.51*hill);
 float evenness=(.51+.25*bright+.21*crypts*closeEye)*(1.-.43*edge);
 pigment*=mix(vec3(.832,.916,.984),vec3(.774,.71,.669)*evenness,irisMask);
 // Irregular branching, visible only on the sclera and at close range.
 float outer=abs(hit.x);
 float lateralVein=hit.y-.42*sin(outer*1.04)-.15*sin(outer*3.93+hit.y);
 float branch=abs(lateralVein-.35+.25*(outer-8.94));
 float fork=abs(lateralVein-.36-.53*(outer-8.94));
 float width=max(.044,.69*length(fwidth(hit)));
 float redline=exp(-branch*branch/(width*width));
 redline+=smoothstep(8.66,9.22,outer)*exp(-fork*fork/(width*width))*.67;
 pigment*=mix(vec3(1.),vec3(.85,.52,.48),closeEye*smoothstep(6.2,8.2,outer)*
    (.44*redline*min(1.,.059/width)+.3*edge*(1.-lateral)));
 vec3 gradient=mix(vec3(.743,.506,.441),vec3(1.),profileLight);
 pigment*=gradient*(.203+.797*profileLight)*(1.-.245*crease);
 float rose=pow(1.-down,2.)*(1.-irisMask);
 pigment+=vec3(.057,.008,.005)*rose;
 portOcclusion=mix(.39,1.,cavity)*(1.-.45*crease);
`

export function orbitalShadows(model,resources){
 const eyes=[]
 let face
 model.traverse(o=>{
  if(o.userData.portraitPiece==='face')face=o
  if(o.userData.portraitPiece==='eye')eyes.push(o)
 })
 if(!face?.morphTargetInfluences)return
 for(const eye of eyes){
  const upper=contour(face,eye,true),lower=contour(face,eye,false)
  if(!upper||!lower)continue
  const aperture=new Float32Array(samples*2)
  // Some portraits share the original glass material between eyes. Give
  // each program its own uniforms and preserve the original light injection.
  const old=eye.material,mat=old.clone()
  const before=old.onBeforeCompile,key=old.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'|dynamic-lids'
  mat.onBeforeCompile=function(s,r){
    before.call(this,s,r)
    s.uniforms.uRotation={value:eye.quaternion}
    s.uniforms.uMargin={value:aperture}
    s.fragmentShader='uniform vec4 uRotation; uniform vec2 uMargin['+samples+']; float portOcclusion;\n'+s.fragmentShader
      .replace('diffuseColor.rgb*=pigment',shade+'\n diffuseColor.rgb*=pigment')
      .replace('float lidAO=.48+.52*smoothstep(-4.2,1.6,-hit.y);','float lidAO=1.;')
      .replace('portGlint=(pin*.934+small*.31+belt)*(.242/spread)*irisMask;',
         'portGlint=(pin*.639+small*.203+belt)*(.242/spread)*irisMask;')
      .replace('#include <opaque_fragment>',
        'outgoingLight-=(1.-portOcclusion)*totalSpecular;\n#include <opaque_fragment>')
  }
  resources.remember(mat)
  eye.material=mat
  const prior=eye.onBeforeRender
  eye.onBeforeRender=function(...args){
    prior?.apply(this,args)
    const w=face.morphTargetInfluences
    for(let i=0;i<samples;i++){
     let a=upper[i],b=lower[i]
     for(let k=0;k<w.length;k++){
      const j=i+(k+1)*samples
      a+=upper[j]*w[k];b+=lower[j]*w[k]
     }
     aperture[2*i]=a;aperture[2*i+1]=b
    }
  }
 }
}

