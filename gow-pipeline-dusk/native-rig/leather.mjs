import * as T from 'three'

// Use millimetres in each wrist's bind frame. This keeps stitches attached to
// the anatomical skin through the curl, even with a moving or spinning wrist.
export function trimGloves(mesh){
 const {geometry:g,skeleton:s,material:m}=mesh
 const bones=['Left','Right'].map(side=>s.boneInverses[s.bones.findIndex(b=>b.name==='JO'+side+'Wrist1')])
 const v=new T.Vector3(),p=g.attributes.position,field=new T.BufferAttribute(new Float32Array(3*p.count),3)
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i)
  const right=v.x>0
  v.applyMatrix4(bones[Number(right)]).multiplyScalar(1000)
  field.setXYZ(i,right?-v.x:v.x,v.y,v.z)
 }
 g.setAttribute('gloveBind',field)
 m.name='MAT_Leather_oxblood gauntlets'
 m.customProgramCacheKey=()=> 'vanguard-glove'
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec3 gloveBind; varying vec3 palm;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n palm=gloveBind;')
  shader.fragmentShader=`
    varying vec3 palm;
    float grainAt(vec3 p){
      p=fract(p*.1031);p+=dot(p,p.zyx+31.32);
      return fract((p.x+p.y)*p.z);
    }
    float stitch(float distance,float period,float aa){
      return (1.-smoothstep(.48,.72+aa,abs(distance)))*
       (1.-smoothstep(.26,.4,abs(fract(period)-.5)));
    }
    `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
    vec2 panel=(palm.zy-vec2(4.,60.))*vec2(1.04,.91);
    float radius=length(panel);
    float phi=atan(panel.y,panel.x);
    float aa=max(.24,fwidth(radius)*.64);
    float back=smoothstep(4.,22.,palm.x);
    float edge=radius-28.-2.2*cos(4.*phi);
    float hem=stitch(edge,phi*22./6.283,aa);
    float rivet=abs(radius-12.-3.1*cos(8.*phi));
    float inlay=1.-smoothstep(.4,.76+aa,min(rivet,abs(radius-5.)));
    float circle=1.-smoothstep(.58,1.+aa,abs(radius-21.));
    float rim=1.-smoothstep(1.,1.3+aa,abs(edge-2.7));
    float emboss=1.-smoothstep(1.,1.3+aa,abs(palm.y-99.+.0045*panel.x*panel.x)+max(0.,abs(panel.x)-36.));
    float cuff=stitch(palm.y-13.,palm.z*.19,aa);
    float grain=grainAt(floor(palm*1.11))-.5;
    float resolve=1.-smoothstep(.8,3.2,aa);
    float gold=resolve*clamp(back*(hem+inlay+circle)+cuff,0.,1.);
    float shade=1.-smoothstep(-3.,0.,edge);
    diffuseColor.rgb=mix(diffuseColor.rgb*1.25,vec3(.025,.021,.019),back*shade*.76);
    diffuseColor.rgb*=1.-.56*resolve*back*max(emboss,rim);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.39,.126),gold*.84);
    diffuseColor.rgb*=1.+.39*grain*resolve;
    roughnessFactor=clamp(roughnessFactor+resolve*grain*.22-.19*gold,.27,.78);
    metalnessFactor=mix(metalnessFactor,.61,gold);
    normal=normalize(normal+resolve*.067*vec3(grain,grainAt(floor(palm*1.32))-.5,0.));
    #include <lights_physical_fragment>`)
 }
}

