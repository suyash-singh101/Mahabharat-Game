import * as T from 'three'
export async function surfaces(renderer) {
  const load = new T.TextureLoader()
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4
  const uniforms = {}
  await Promise.all(
    Object.entries({
      face: 'cinema/hero-shots',
      guard: 'ring/captain',
      arms: 'ring/arms',
      soil: 'cinema/plain',
      sky: 'prologue/horizon',
    }).map(async ([id, path]) => {
      const tex = await load.loadAsync('./' + path + '.webp')
      tex.colorSpace = T.SRGBColorSpace
      tex.anisotropy = maxAniso
      tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping
      uniforms[id] = { value: tex }
    }),
  )
  return {
    ...uniforms,
    lightDir: { value: new T.Vector3(-0.24, 0.48, 0.94).normalize() },
    time: { value: 0 },
    sunSpace: { value: new T.Matrix4() },
    depthMap: { value: null },
    impactPos: { value: new T.Vector3(0, -10, 0) },
    impactColor: { value: new T.Vector3(0, 0, 0) },
    impactRadius: { value: 1.0 },
    impactDir: { value: new T.Vector3(0, 1, 0) },
    actors: { value: [new T.Vector3(), new T.Vector3()] },
  }
}

export const noise = `
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float fb(vec2 p){
 vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1)),f.x),f.y);
}
vec3 toLinear(vec3 c){
 return pow(max(c,vec3(0.)),vec3(2.2));
}
uniform sampler2D depthMap;
uniform mat4 sunSpace;
uniform vec3 lightDir;
uniform vec3 impactPos;
uniform vec3 impactColor;
uniform float impactRadius;
uniform vec3 impactDir;

// Two-tone Kurukshetra aerial perspective in linear RGB:
// cooler dusty lavender-indigo away from sun, warm golden-ochre toward sun.
vec3 kurukshetraHaze(vec3 viewDir){
 float sunAlign=pow(max(dot(viewDir,lightDir),0.),2.0);
 vec3 coolMist=vec3(.195,.138,.205);
 vec3 warmMist=vec3(.58,.255,.105);
 return mix(coolMist,warmMist,sunAlign);
}

// 5-tap rotated Vogel-disk PCF with smooth edge falloff (faster & more organic than 3x3 grid).
float shade(vec3 P,float bias){
 vec3 clip=(sunSpace*vec4(P,1.)).xyz*.5+.5;
 if(max(abs(clip.x-.5),abs(clip.y-.5))>.495)return 1.;
 float ang=hash(floor(gl_FragCoord.xy))*6.283185;
 float ca=cos(ang),sa=sin(ang);
 mat2 rot=mat2(ca,-sa,sa,ca);
 float r=.00072;
 float s=step(clip.z-bias,texture2D(depthMap,clip.xy).x);
 s+=step(clip.z-bias,texture2D(depthMap,clip.xy+rot*vec2(.58,.24)*r).x);
 s+=step(clip.z-bias,texture2D(depthMap,clip.xy+rot*vec2(-.42,.64)*r).x);
 s+=step(clip.z-bias,texture2D(depthMap,clip.xy+rot*vec2(-.55,-.48)*r).x);
 s+=step(clip.z-bias,texture2D(depthMap,clip.xy+rot*vec2(.44,-.62)*r).x);
 return s*.2;
}

// Stylized painterly environment reflection in linear HDR (sky + sunset band + earth).
vec3 envLight(vec3 R,float rough){
 float h=R.y;
 float bh=(h-.07)/(.13+rough*.26);
 float band=exp(-bh*bh);
 vec3 sky=vec3(.15,.23,.56);
 vec3 horizon=vec3(1.28,.58,.18);
 vec3 earth=vec3(.095,.042,.024);
 vec3 base=mix(earth,sky,smoothstep(-.22-rough*.25,.28+rough*.25,h));
 return base+horizon*band*(1.22-rough*.52);
}

// Localized 3D impact point light (replaces full-body orange flash).
vec3 evalImpactLight(vec3 P,vec3 N,vec3 V,vec3 albedo,vec3 F0,float metalness,float rough){
 if(impactColor.r+impactColor.g+impactColor.b<.001)return vec3(0.);
 vec3 toL=impactPos-P;
 float dist=length(toL);
 float att=clamp(1.-dist/max(impactRadius,.05),0.,1.);
 att=att*att*(3.-2.*att);
 if(att<.0005)return vec3(0.);
 vec3 Li=toL/max(dist,.001);
 float ndl=max(0.,dot(N,Li));
 float wrap=0.18+0.82*ndl;
 vec3 H=normalize(Li+V);
 float ndh=max(0.,dot(N,H));
 float power=mix(14.,56.,1.-rough);
 float spec=pow(ndh,power)*(0.18+0.95*metalness);
 vec3 diff=albedo*(1.-0.72*metalness)*wrap;
 return impactColor*att*(diff*0.85+F0*spec);
}
`

export function finish(uniforms, skinned = true) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...uniforms, heat: { value: 0 } },
    vertexShader: `
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec4 surface;
    attribute float ao;
    varying vec4 col;
    varying float vAo;
    varying vec2 st;
    varying vec3 world,n,local;
    void main(){
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      n=mat3(modelMatrix)*objectNormal;
      st=uv;col=surface;vAo=ao;local=position;
      world=(modelMatrix*vec4(transformed,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:
      noise +
      `
   uniform sampler2D face,guard,arms;
   uniform float heat;
   varying vec3 world,n,local;
   varying vec2 st;
   varying vec4 col;
   varying float vAo;

   void main(){
    vec3 N=normalize(n);
    vec3 V=normalize(cameraPosition-world);
    if(dot(N,V)<0.)N=-N;
    vec3 L=lightDir;

    // Kaplanyan/Toksvig geometric normal variance for shimmer-free speculars in motion.
    vec3 dNdx=dFdx(N),dNdy=dFdy(N);
    float geoVar=clamp((dot(dNdx,dNdx)+dot(dNdy,dNdy))*2.4,0.,.45);

    float kind=col.a;
    vec3 albedo=toLinear(col.rgb);

    bool isPortrait=kind>5.7&&kind<7.4;
    bool isShield=kind>7.6;
    bool isBrass=abs(kind-1.)<.15;
    bool isSkin=abs(kind-2.)<.15;
    bool isCloth=abs(kind-3.)<.15;
    bool isSilk=abs(kind-3.5)<.15;
    bool isHair=abs(kind-4.)<.15;
    bool isSteel=abs(kind-5.)<.15;
    bool isScaleIron=abs(kind-5.5)<.15;

    float shieldGold=0.;
    if(isPortrait){
      vec3 pTex=kind<6.5?texture2D(face,st).rgb:texture2D(guard,st).rgb;
      albedo*=pTex;
    }
    if(isShield){
      vec3 sTex=texture2D(arms,st).rgb;
      albedo*=sTex;
      // Separate embossed hammered gold rays/lotus/boss from matte crimson/indigo leather field.
      float warmth=sTex.r-sTex.b;
      float lum=dot(sTex,vec3(.299,.587,.114));
      shieldGold=smoothstep(.08,.24,warmth)*smoothstep(.10,.26,sTex.g)*smoothstep(.14,.32,lum);
    }

    // Subtle painterly gouache brushwork & hammered grain in local space.
    vec2 xy=vec2(local.x-local.z*.83,local.y+local.z*.4)*112.;
    float stroke=fb(xy*vec2(1.,.38)+fb(xy*.16)*2.4)-.5;
    float fine=fb(xy*2.7)-.5;

    // Restrained contact AO: baked overlap crevices + subtle boot-to-earth grounding.
    float groundAo=mix(.74,1.,smoothstep(0.,.24,world.y));
    float occ=clamp(vAo*groundAo,.38,1.);

    float ndl=dot(N,L);
    float ndv=max(0.,dot(N,V));
    float sh=shade(world,.00055+.00095*(1.-abs(ndl)));

    // Linear sun, sky & warm ground bounce palette matched to approved concept art.
    vec3 sunCol=vec3(1.75,1.12,.58);
    vec3 skyFill=mix(vec3(.095,.078,.155),vec3(.19,.24,.44),N.y*.5+.5);
    vec3 groundBounce=vec3(.28,.125,.052)*max(0.,-N.y*.85+.15);

    // Material parameters (metalness, base roughness, F0).
    float metalness=isBrass?0.88:(isSteel?0.94:(isScaleIron?0.82:(isShield?shieldGold*0.88:0.0)));
    float rough=isBrass?.26:(isSteel?.16:(isScaleIron?.33:(isShield?mix(.68,.26,shieldGold):(isSkin?.50:(isSilk?.44:(isCloth?.88:(isHair?.58:.64)))))));
    rough=clamp(rough+stroke*.055+geoVar,.14,.96);

    vec3 F0=vec3(.04);
    if(isBrass){
      // Rich burnished ancient Indian bronze-gold (warm ochre-copper core, never pale silver or lemon).
      vec3 brassTint=mix(albedo*vec3(1.16,.80,.36),vec3(.96,.56,.14),.38);
      F0=clamp(brassTint,vec3(.06),vec3(.98,.66,.22));
    }else if(isSteel){
      F0=mix(albedo,vec3(.72,.80,1.02),.64);
    }else if(isScaleIron){
      F0=mix(albedo*1.12,vec3(.22,.26,.39),.54);
    }else if(isShield){
      F0=mix(vec3(.04),clamp(albedo*vec3(1.18,.84,.40),vec3(.08),vec3(.96,.66,.22)),shieldGold);
    }

    vec3 rgb=vec3(0.);

    if(isPortrait){
      // Preserve approved 2D painted face readability cleanly across full 360-degree orbit.
      float d=ndl+stroke*.035;
      float wrapLit=smoothstep(-.34,.40,d);
      float softSh=mix(.58,1.,sh);
      float keyTerm=wrapLit*softSh;
      float sssT=(d+.04)*3.2;
      float sss=exp(-sssT*sssT)*.20*softSh;
      vec3 faceLight=mix(vec3(.42,.33,.48),vec3(1.18,1.03,.86),keyTerm);
      faceLight+=vec3(.34,.09,.03)*sss+groundBounce*.35;
      rgb=albedo*mix(vec3(.96,.92,.88),faceLight,.78)*mix(.82,1.,occ);
      // Warm golden rim along jaw/cheek silhouette matching hero-shots.png.
      float fRim=pow(1.-ndv,2.5)*smoothstep(-.15,.55,ndl)*(.32+.68*softSh);
      rgb+=vec3(1.15,.54,.16)*fRim*.46;
      rgb+=vec3(.10,.13,.26)*pow(1.-ndv,2.8)*(1.-smoothstep(-.15,.45,ndl))*.22;
    }else{
      float d=ndl+stroke*.08;
      // Painterly diffuse response per material class.
      float wrapLo=isSkin?-.24:(isSilk?-.18:((metalness>.5)?-.08:-.10));
      float wrapHi=isSkin?.32:(isSilk?.26:((metalness>.5)?.24:.22));
      float lit=smoothstep(wrapLo,wrapHi,d)*(.20+.80*sh);
      float direct=max(0.,d)*sh;

      // Diffuse base (metals keep a rich chestnut/slate diffuse floor so crevices have depth).
      float diffWeight=1.-metalness*.76;
      vec3 diffuseLight=sunCol*(lit*.74+direct*.38)+skyFill*(.55+.45*occ)*occ+groundBounce*(.42+.58*occ);
      rgb=albedo*diffWeight*diffuseLight;

      // Skin: warm terracotta-vermilion subsurface terminator + gentle warm satin sheen.
      if(isSkin){
        float sssT=(d-.02)*3.8;
        float sss=exp(-sssT*sssT)*(.30+.70*sh);
        rgb+=albedo*vec3(.62,.16,.04)*sss*.82;
        vec3 H=normalize(L+V);
        float sheen=pow(max(0.,dot(N,H)),mix(16.,8.,geoVar))*sh*.07;
        rgb+=sunCol*sheen*vec3(1.,.74,.56);
      }

      // Matte woven cloth (indigo tunic, crimson skirt): velvety grazing fuzz, zero plastic gloss.
      if(isCloth){
        float fuzz=pow(1.-ndv,3.1)*occ;
        vec3 fuzzCol=mix(vec3(.13,.12,.26),vec3(.68,.34,.15),smoothstep(-.1,.6,ndl)*sh);
        rgb+=fuzzCol*fuzz*.22;
      }

      // Saffron silk (scarf & chest wrap): rich saturated saffron-vermilion luster + fiery backlit translucency.
      if(isSilk){
        vec3 H=normalize(L+V);
        // Deepen linear green/blue slightly on direct silk diffuse so sunlit saffron stays pure vibrant orange, not peach.
        rgb*=vec3(1.06,.78,.48);
        float silkSpec=pow(max(0.,dot(N,H)),18.)*sh*.24;
        float silkFuzz=pow(1.-ndv,2.6)*(.35+.65*sh);
        float backTrans=pow(max(0.,dot(-L,V)),2.5)*(0.38+0.62*(1.-abs(ndl)));
        rgb+=vec3(1.30,.36,.03)*silkSpec;
        rgb+=vec3(1.05,.28,.025)*silkFuzz*.26*occ;
        rgb+=albedo*vec3(1.65,.42,.03)*backTrans*(.45+.55*sh)*.68;
      }

      // Hair: deep espresso-charcoal black core with sculptural warmth + crisp fiery amber sunset rim!
      if(isHair){
        vec3 H=normalize(L+V);
        float strand=pow(max(0.,dot(N,H)),26.)*sh*.13;
        rgb=rgb*.40+vec3(.007,.005,.008)*occ+vec3(.18,.075,.030)*strand;
        float edge=pow(1.-ndv,3.4);
        float curlRim=smoothstep(.26,.78,edge)*smoothstep(.04,.64,ndl)*(.32+.68*sh);
        rgb+=vec3(1.85,.68,.12)*curlRim*1.15;
        rgb+=vec3(.032,.028,.048)*smoothstep(.42,.88,edge)*(1.-smoothstep(-.05,.45,ndl))*.30;
      }

      // Metals (warm hammered brass/gold, forged cool steel, dark iron scale mail, shield gold motifs).
      if(metalness>.02){
        // Subtle hammered/brushed micro-normal break without motion shimmer.
        float steelWave=isSteel?(fb(vec2(local.y*18.,local.x*95.)+stroke*1.6)-.5)*.065:0.;
        vec3 mN=normalize(N+vec3(stroke+steelWave,fine*.6,-stroke+steelWave)*(isSteel?.045:.080)*(1.-geoVar));
        vec3 mR=reflect(-V,mN);
        vec3 env=envLight(mR,rough);
        // Keep brass/gold Fresnel warm golden-champagne (never desaturating to grey silver at grazing).
        vec3 fresEdge=isBrass||(isShield&&shieldGold>.5)?vec3(1.,.78,.36):vec3(1.);
        vec3 fres=F0+(fresEdge-F0)*pow(1.-ndv,4.6);
        // Anti-aliased Blinn-Phong sun specular.
        vec3 H=normalize(L+V);
        float ndh=max(0.,dot(mN,H));
        float expP=mix(96.,14.,rough*rough);
        float normFactor=(expP+2.)*.064;
        float spec=pow(ndh,expP)*normFactor*sh;
        // Forged steel: crisp bevel ridge contrast (cool indigo-slate fuller vs bright honed edge & sky reflection).
        float edgeHone=isSteel?smoothstep(1.02,1.62,col.r+col.g+col.b)*.62:0.;
        float fuller=isSteel?(1.-smoothstep(.0,.035,abs(local.x)))*.28:0.;
        float bladeSky=isSteel?smoothstep(-.05,.58,mR.y)*.56:0.;
        float bb=(mR.y-.14)*5.5;
        float bladeBand=isSteel?exp(-bb*bb)*.52:0.;
        float bladeUnder=isSteel?smoothstep(-.52,.06,mR.y):1.;
        vec3 refl=env*(.50+.50*occ)*occ*fres*(isScaleIron?.68:(isSteel?1.15*mix(.42,1.25,bladeUnder)*(1.-fuller):.96));
        vec3 directSpec=sunCol*spec*fres*(isBrass?.66:(isSteel?1.18:(isScaleIron?.52:.60)));
        rgb+=metalness*(refl+directSpec+vec3(.34,.48,.94)*bladeSky*occ+vec3(1.22,.96,.62)*(bladeBand+edgeHone)*occ);
      }

      // Leather / wood / linen subtle satin response.
      if(kind<.15){
        vec3 H=normalize(L+V);
        float lSpec=pow(max(0.,dot(N,H)),14.)*sh*.06*occ;
        rgb+=sunCol*lSpec;
      }

      // Restrained directional warm sunset rim + cool shadow counter-rim for silhouette pop.
      float rimPow=isSteel?1.85:2.45;
      float rim=pow(1.-ndv,rimPow);
      float sunSide=smoothstep(-.18,.52,d);
      float rimAmt=isHair?0.:(isBrass?.42:(isSteel?.68:(isCloth?.30:.40)));
      rgb+=vec3(1.24,.56,.18)*smoothstep(.18,.78,rim+stroke*.07)*sunSide*(.28+.72*sh)*rimAmt*occ;
      rgb+=vec3(.11,.14,.28)*rim*(1.-sunSide)*.34*occ;

      // Subtle tactile painterly surface variation (restrained so no sparkle/noise crawl).
      rgb*=1.+stroke*.055;
    }

    // Localized 3D impact light (steel sparks on parry, hot forge ember on counter).
    rgb+=evalImpactLight(world,N,V,albedo,F0,metalness,rough);

    // Subtle localized combat tension rim ONLY near impact point (replaces full-body orange flash!).
    if(heat>.001){
      float impDist=length(impactPos-world);
      float localMask=pow(clamp(1.-impDist/1.15,0.,1.),1.6);
      float localRim=pow(1.-ndv,1.8)*localMask*heat;
      rgb+=vec3(1.65,.54,.14)*localRim*.72;
    }

    // Gentle aerial depth integration (crisp foreground duelists, painterly distance).
    vec3 viewDir=normalize(world-cameraPosition);
    float dist=distance(cameraPosition,world);
    float fog=smoothstep(5.5,26.,dist)*.22;
    rgb=mix(rgb,kurukshetraHaze(viewDir),fog);

    gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
   }`,
  })
}

export function shadowPass(renderer, scene, U) {
  const cam = new T.OrthographicCamera(-4.35, 4.35, 4.35, -4.35, 0.05, 22)
  const target = new T.WebGLRenderTarget(1536, 1536, { depthTexture: new T.DepthTexture(1536, 1536) })
  target.depthTexture.type = T.UnsignedIntType
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
  cam.layers.set(1)
  U.depthMap.value = target.depthTexture
  return (centre) => {
    cam.position.copy(centre).addScaledVector(U.lightDir.value, 10)
    cam.lookAt(centre)
    cam.updateMatrixWorld()
    U.sunSpace.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    scene.overrideMaterial = depth
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    scene.overrideMaterial = null
  }
}
