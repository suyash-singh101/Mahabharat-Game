// Opaque HDR alpha carries coverage of the film. Use the same wave normal
// for a traced hit, a virtual camera hit and the bonfires. A miss leaves
// the ground's prefiltered sky and local lights intact.
export const reflection = /* glsl */ `
  uniform mat3 uWaterView;
  uniform float uWaterGain,uFastWater,uFireWater;
  uniform vec4 uPools[4];
  uniform highp sampler3D tWaterHeat;

  // The flame pass is drawn after the opaque scene. Integrate a short
  // chord through the existing Agni volume for the four inner pyres.
  // Reject a flame behind the first reflected boot, tree or wheel.
  vec3 fireReturn(vec3 origin,vec3 ray,float reach){
    vec3 light=vec3(0.);
    if(uFireWater<.5||ray.y<.008||ray.y>.92)return light;
    float invHorizontal=1./max(.12,dot(ray.xz,ray.xz));
    for(int j=0;j<4;j++){
      vec4 source=uPools[j];
      vec2 delta=source.xz-origin.xz;
      float t=dot(delta,ray.xz)*invHorizontal;
      if(t<=.13||t>min(17.,reach+source.w)||source.w<=0.)continue;
      vec3 local=(origin+t*ray-source.xyz)/source.w;
      if(dot(local.xz,local.xz)>.94||local.y<-.39||local.y>3.31)continue;
      float seed=fract(dot(source.xz,vec2(23.4741,-12.9372)));
      float age=mod(uPondTime*mix(21.1,31.3,seed)+seed*457.,64.);
      vec2 a=vec2(mod(floor(age),8.),floor(age/8.));
      float next=mod(floor(age)+1.,64.);
      vec2 b=vec2(mod(next,8.),floor(next/8.));
      float warm=0.,hot=0.;
      for(int k=0;k<5;k++){
        float u=.265*(float(k)-2.);
        vec3 p=(local+ray*u)/vec3(2.112,3.52,2.112)+vec3(.5,0.,.5);
        if(p.y<=0.||p.y>.91||t+u*source.w>reach)continue;
        p.x+=.023*p.y*(2.+sin(uPondTime*6.44+p.z*35.+p.x*7.-p.y*20.));
        p=clamp(p,vec3(.011,.007,.011),vec3(.989,.993,.989));
        float v=mix(textureLod(tWaterHeat,vec3((p.xy+a)*.125,p.z),0.).r,
                    textureLod(tWaterHeat,vec3((p.xy+b)*.125,p.z),0.).r,fract(age));
        warm+=v*v;
        hot+=v*v*v*v;
      }
      light+=(vec3(4.76,1.16,.074)*warm+vec3(2.14,2.64,.8)*hot)*(1.-smoothstep(6.,17.,t));
    }
    return light;
  }

  vec3 poolReflection(vec3 base,float cover,float z,vec3 ground,vec3 bounced,float f,inout float reach){
    vec3 hit=uWaterView*(ground-uCameraPos);
    vec3 dir=uWaterView*bounced;
    if(bounced.y<=.003||dir.z>=-.02)return base;
    // Concentrate the first samples around boot contacts. A subpixel bias
    // keeps the trace from seeing its own origin on a grazing wet bank.
    float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+.618034*uSequence);
    float t0=.012;
    float span=min(uFastWater>.5?19.:30.,max(5.,z*3.52));
    float t1=0.;
    vec2 p;
    float sceneZ=0.;
    bool found=false;
    int steps=uFastWater>.5?14:17;
    float invSteps=1./float(steps);
    for(int i=0;i<17;i++){
      if(i>=steps)break;
      float u=(float(i)+.72+.52*jitter)*invSteps;
      t1=.025+span*u*u*u;
      vec3 q=hit+t1*dir;
      p=.5-.5*uProjection*q.xy/q.z;
      if(any(greaterThan(abs(p-.5),vec2(.5))))return base;
      sceneZ=linearDepth(textureLod(tDepth,p,0.).r);
      float gap=-q.z-sceneZ;
      if(gap>.002&&gap<.094+.041*t1+1.19*(t1-t0)){found=true;break;}
      t0=t1;
    }
    if(!found)return base;
    for(int i=0;i<4;i++){
      float t=.5*(t0+t1);
      vec3 q=hit+t*dir;
      vec2 uv=.5-.5*uProjection*q.xy/q.z;
      float d=linearDepth(textureLod(tDepth,uv,0.).r);
      if(d<-q.z){p=uv;t1=t;sceneZ=d;}else t0=t;
    }
    float residual=z-t1*dir.z-sceneZ;
    float reliable=1.-smoothstep(.031,.111+.034*t1,residual);
    float onScreen=1.-smoothstep(.411,.5,max(abs(p.x-.5),abs(p.y-.5)));
    float weight=cover*onScreen*reliable*(1.-smoothstep(8.,22.,t1));
    if(weight<.01)return base;
    if(reliable>.46)reach=t1;
    vec2 texel=1./vec2(textureSize(tScene,0));
    vec2 spread=texel*vec2(.66,1.16)*smoothstep(.11,2.,t1);
    vec3 reflected=textureLod(tScene,p,0.).rgb*.5;
    reflected+=.25*(textureLod(tScene,p-spread,0.).rgb+textureLod(tScene,p+spread,0.).rgb);
    vec3 crossing=min(reflected,vec3(8.))*f+min(base,vec3(.042,.036,.031))*(1.-f)*.62;
    return mix(base,crossing,weight*.947);
  }

  vec3 wetSurface(vec3 base,float cover,float z,out float response){
    response=0.;
    if(z>=22.)return base;
    vec4 world=uInvCurViewProj*vec4(vUv*2.-1.,1.,1.);
    vec3 d=normalize(world.xyz-uCameraPos*world.w);
    if(d.y>=-.012||d.y<-.96)return base;
    vec3 ground=uCameraPos+d*(z/max(.001,dot(d,uEyeForward)));
    vec2 flow=uWetSteps>0?footWaves(ground.xz):vec2(0.);
    vec2 slope=capillary(ground.xz)+flow;
    vec3 n=normalize(vec3(slope.x*uWaveGain,1.,-slope.y*uWaveGain));
    vec3 bounced=reflect(d,n);
    float fresnel=.0204+.9796*pow(1.-clamp(dot(-d,n),0.,1.),5.);
    float reach=32.;
    vec3 water;
    if(uMirror>.5)water=rainwater(base,cover,z,d,ground,bounced,fresnel,reach);
    else water=poolReflection(base,cover,z,ground,bounced,fresnel,reach);
    vec3 fire=fireReturn(ground,bounced,reach);
    float crest=smoothstep(.008,.093,length(flow));
    response=cover*(.118+.58*crest+.103*min(1.,fire.r));
    water+=cover*(min(fire,vec3(9.))*fresnel*.81+crest*vec3(.054,.055,.058));
    return water;
  }
`
