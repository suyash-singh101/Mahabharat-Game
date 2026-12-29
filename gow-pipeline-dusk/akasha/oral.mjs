import * as T from 'three'
import {headSpace} from './surface.mjs'

// The shadow of the lips is substantially narrower than one texel in
// the battlefield light. Fit the opening from the actor's own lip rolls.
// Two sections, on either side of the notch, follow all the blend shapes.
export function oralLight(model){
 let face
 model.traverse(o=>{if(o.userData.portraitPiece==='face')face=o})
 const {geometry:g,morphTargetDictionary:keys,morphTargetInfluences:w}=face
 const base=g.attributes.position,sample=headSpace(face)
 const up=[],down=[],shape=g.morphAttributes.position
 for(let i=0;i<base.count;i++){
  const p=sample(base,i).multiplyScalar(1000)
  if(p.z<82||p.y<1591||p.y>1599||Math.abs(p.x)>8)continue
  // Cry moves the two banks in opposite directions even when closed.
  const y=sample(shape[keys.Cry],i,true).y
  if(Math.abs(y)<.001)continue
  const group=y>0?up:down
  const cost=(y>0?1:-1)*(p.y-1595)+.22*(Math.abs(p.x)-5)**2
  const k=+(p.x>0)
  if(cost<(group[k]?.cost??Infinity))group[k]={i,cost,base:p.y-1595}
 }
 const fit=({i,base})=>({base,d:shape.map(a=>1000*sample(a,i,true).y)})
 const control=up.concat(down).map(fit)
 const gate={value:new T.Vector2()}
 function sampleLips(){
  const value=({base,d})=>{
   for(let j=0;j<w.length;j++)base+=d[j]*w[j]
   return base
  }
  const [a,b,c,d]=control.map(value)
  gate.value.set(.5*(a+b),.5*(c+d))
 }
 function surface(o,src){
  const enamel=/teeth/i.test(o.name)
  const material=new T.MeshBasicMaterial({map:src.map,vertexColors:true})
  // Place both arches under the reshaped upper lip. Maintain the bite
  // and retain the original expression deltas for the lower jaw.
  if(enamel){o.position.y=-.0013;o.position.z=.00061}
  material.name=src.name
  material.customProgramCacheKey=()=>enamel?'incisors':'tongue'
  material.onBeforeCompile=s=>{
   s.uniforms.gate=gate
   const vars='varying vec3 inside; varying vec3 facing;\n'
   s.vertexShader=vars+s.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    inside=transformed*1000.-vec3(0.,1595.,0.);
    facing=normal;
   `)
   s.fragmentShader=vars+'uniform vec2 gate;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    // Irradiance of a long horizontal slit, cosine weighted. The back
    // of the arch sees less sky. A warm return remains from the cheek.
    float a=abs(inside.x);
    float run=max(6.,94.8-inside.z-.009*a*a);
    vec2 y=gate-inside.y;
    vec2 angle=y*inversesqrt(vec2(run*run)+y*y);
    float aperture=max(0.,.5*(angle.x-angle.y));
    float width=1.-smoothstep(6.,25.,a);
    float depth=smoothstep(60.,82.,inside.z);
    float shine=smoothstep(-.31,.88,normalize(facing).z);
    float visible=width*depth*(.67+.33*shine);
    vec3 indirect=vec3(.044,.013,.008);
    vec3 sky=vec3(2.76,2.59,2.45)*aperture+vec3(.119,.073,.059);
    outgoingLight*=indirect+sky*visible;
    ${enamel?`
    float tip=1.-smoothstep(.06,1.34,abs(inside.y+.77));
    outgoingLight*=mix(vec3(1.04,1.,.94),vec3(.89,.96,1.12),tip);
    outgoingLight+=vec3(.021,.022,.026)*aperture*shine*width*depth;
    `:''}
    #include <opaque_fragment>
   `)
  }
  material.userData.gate=gate.value
  return material
 }
 sampleLips()
 return {surface,sampleLips}
}
