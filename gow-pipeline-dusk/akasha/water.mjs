// Opaque HDR alpha carries the fraction of the texel covered by the thin
// water film. Dry ground, sky, fighters and props are alpha one. Trace only
// the wet pixels and fall back to the filtered sky for missing information.
export const reflection = /* glsl */ `
  uniform vec3 uViewUp;
  uniform float uWaterGain;
  uniform float uFastWater;

  vec3 poolReflection(vec3 base,float cover,float z) {
    if(uFastWater>.5&&z>22.) return base;
    vec3 ray=vec3((vUv*2.-1.)/uProjection,-1.);
    vec3 hit=ray*z;
    vec3 dir=reflect(ray,uViewUp);
    float nv=clamp(dot(uViewUp,normalize(dir)),0.,1.);
    if(nv<=0.02||nv>=.93) return base;

    // Power-law steps concentrate the first samples on boots and loose
    // slats. The same Halton cycle as TAA resolves narrow distant glints.
    float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+.618034*uSequence);
    float t0=.018;
    float span=min(uFastWater>.5?22.:30.,max(4.,z*3.8));
    float t1=0.;
    vec2 p;
    float sceneZ=0.;
    bool found=false;
    int steps=uFastWater>.5?11:17;
    float invSteps=1./float(steps);
    for(int i=0;i<17;i++){
      if(i>=steps)break;
      float u=(float(i)+.62+.69*jitter)*invSteps;
      t1=.027+span*u*u*u;
      vec3 q=hit+t1*dir;
      p=.5-.5*uProjection*q.xy/q.z;
      if(any(greaterThan(abs(p-.5),vec2(.5))))return base;
      sceneZ=linearDepth(textureLod(tDepth,p,0.).r);
      float gap=-q.z-sceneZ;
      if(gap>0.){
        if(gap<.11+.065*t1+1.35*(t1-t0)){found=true;break;}
      }
      t0=t1;
    }
    if(!found)return base;
    // Refine a crossing in eye space. Reject silhouettes that have no
    // continuous intersection, including foreground objects hiding a pool.
    int refines=uFastWater>.5?3:4;
    for(int i=0;i<4;i++){
      if(i>=refines)break;
      float t=.5*(t0+t1);
      vec3 q=hit+t*dir;
      vec2 uv=.5-.5*uProjection*q.xy/q.z;
      float d=linearDepth(textureLod(tDepth,uv,0.).r);
      if(d<-q.z){p=uv;t1=t;sceneZ=d;}else t0=t;
    }
    float gap=z-t1*dir.z-sceneZ;
    float reliable=1.-smoothstep(.036,.142+.021*t1,gap);
    float onScreen=1.-smoothstep(.397,.5,max(abs(p.x-.5),abs(p.y-.5)));
    float weight=cover*onScreen*reliable*(1.-smoothstep(8.,27.,t1));
    if(weight<.01)return base;
    vec2 offset=vec2(.0014,.0026)*sin(527.*vUv.yx+6.*sin(vUv.xy*212.));
    vec3 reflected=textureLod(tScene,p+offset,0.).rgb;
    float f=.0204+.9796*pow(1.-nv,5.);
    // Conserve a little bottom pigment and contact shadow under the film.
    vec3 crossing=min(reflected,vec3(3.5))*f+min(base,vec3(.037,.029,.023))*.46;
    return mix(base,crossing,weight*.94);
  }
`
