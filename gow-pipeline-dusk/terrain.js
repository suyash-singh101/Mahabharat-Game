import {SurfaceLoader} from './delivery/surfaces.mjs'
import {indexedNormals} from './akasha/cloth-grid.mjs'
import {yieldTask,sliceBudget} from './akasha/loading.mjs'
import {roadbed} from './akasha/roadbed.mjs'
import {xs,zs} from './akasha/grid.mjs'
import * as THREE from 'three'
import {wheelSpace,cartRuts,roadCache} from './akasha/carriage.mjs'
import {bermVertex,bermNormal,bermPosition} from './akasha/berms.mjs'
import {fields} from './akasha/fields.mjs'
import {alluvium,edge,borderLight,verge,lowland} from './akasha/nali.mjs'
import {chaff} from './akasha/chaff.mjs'
import {broadhead,arrowFinish} from './akasha/shara.mjs'
import {sediment} from './akasha/microrelief.mjs'
import {meadow,lean} from './akasha/cenchrus.mjs'
import {clayBed,surfaceHeight,rainLevel} from './akasha/bed.mjs'
import {pebble,detritus} from './akasha/scree.mjs'
import {siltCache} from './akasha/rajas.mjs'
import {waterCache} from './akasha/monsoon.mjs'
import {runoff} from './akasha/runoff.mjs'
import {footfalls,wakeShader} from './akasha/footfalls.mjs'
import {loadGpuTexture} from './akasha/ktx2.mjs'

import {pressure,measurePressure,span as TRAIL_SPAN,centre as TRAIL_CENTER_Z} from './akasha/pressure.mjs'

// The simulation and the two ground shader stages use the same world-XZ map.
const trailSpace = /* glsl */ `
  const vec2 trailCenter = vec2(0.0, ${TRAIL_CENTER_Z.toFixed(1)});
  const float trailSpan = ${TRAIL_SPAN.toFixed(1)};
  vec2 trailUV(vec2 xz) {
    return (xz - trailCenter) / trailSpan + 0.5;
  }
`

const trailNoise = /* glsl */ `
  float trailHash(vec2 cell) {
    vec3 h = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }
  float trailNoise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(trailHash(cell), trailHash(cell + vec2(1.0, 0.0)), f.x);
    float b = mix(trailHash(cell + vec2(0.0, 1.0)), trailHash(cell + vec2(1.0)), f.x);
    return 2.0 * mix(a, b, f.y) - 1.0;
  }
`

function sampleTerrainHeight(x, z) {
  // Extra margin keeps even the triangles straddling the footing boundary flat.
  const outside = Math.max(Math.abs(x) - 4.3, -18.4 - z, z - 6.4)
  if (outside <= 0) return 0
  const falloff = THREE.MathUtils.smoothstep(outside, 0, 13.5)
  const ridge = 0.42 * Math.sin(x * 0.18 + z * 0.078) * Math.cos(z * 0.16)
  const swell = 0.27 * Math.cos(0.104 * x - 0.226 * z)
  const grit = 0.105 * Math.sin(x * 0.44 + z * 0.31) + 0.046 * Math.sin(x * 0.92 - z * 0.67)
  const r=Math.hypot(x,z)
  const bench=THREE.MathUtils.smoothstep(r,21,174)
  const plain=.5+.5*Math.sin(.063*x+.019*z)*Math.cos(.046*z-.014*x)
  const mound=bench*(3.9+6.7*plain+1.3*Math.sin(.116*x-.029*z+.94))
  return (ridge+swell+grit)*falloff+mound
}

// Pack low-frequency variations into the static vertex grid so a film cut
// never changes the deposit pattern. Fine slopes come from mipmapped textures.
function siltNoise(x,z) {
  function h(a,b) {
    let n=Math.imul(a,0x1f123bb5)^Math.imul(b,0x5f356495)
    n=Math.imul(n^(n>>>16),0x45d9f3b)
    return ((n^(n>>>16))>>>0)/2147483648-1
  }
  const i=Math.floor(x), j=Math.floor(z)
  let u=x-i,v=z-j
  u*=u*(3-2*u);v*=v*(3-2*v)
  return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v
}
function deposition(x,z) {
  const u=.781*x-.625*z,v=.625*x+.781*z
  const large=siltNoise(.19*u+2.7,.23*v+.61)
  const bed=siltNoise(.57*x-.42*large,.54*z+.31*large)
  const medium=siltNoise(1.23*u+bed,1.92*v+bed)
  const fine=siltNoise(4.6*x-21.2,3.12*z-14.3)
  return [
    .56*large+.39*bed+.29*medium+.15*fine,
    .72*bed-.31*large+.29*medium+.22*fine,
    .40*medium+.51*fine+.22*siltNoise(7.8*v,4.22*u)
  ]
}

// A single local root mask grounds chips and dry stems too small for
// the sun's depth map. It never replaces the per-frame skinned shadows.
function groundPackage() {
  const side=2048, span=32
  const coverage=new Uint8Array(4*side*side)
  const cavity=new THREE.DataTexture(coverage,side,side,THREE.RGBAFormat)
  cavity.name='Root occlusion and cart tracks'
  cavity.wrapS=cavity.wrapT=THREE.RepeatWrapping
  cavity.anisotropy=4
  cavity.magFilter=THREE.LinearFilter
  cavity.minFilter=THREE.LinearMipMapLinearFilter
  cavity.generateMipmaps=true
  cavity.needsUpdate=true
  function plant(x,z,r,strength) {
    const cx=(.5+x/span)*side-.5,cz=(.5+(z+3)/span)*side-.5,R=Math.max(1.52,r*side/span)
    for(let y=Math.max(0,Math.floor(cz-R));y<=Math.min(side-1,cz+R);++y){
     for(let u=Math.max(0,Math.floor(cx-R));u<=Math.min(side-1,cx+R);++u){
      const f=Math.max(0,1-((u-cx)**2+(y-cz)**2)/(R*R))
      const k=4*(u+y*side)
      coverage[k]=Math.round(coverage[k]+(255-coverage[k])*strength*f*f)
     }
    }
  }
  const pending=[roadCache(cavity)]
  const pkg={plant,boughs:null,loam:null,gravel:null,mass:null,relief:null,clasts:null,grain:null,cavity,ready:null,
   dispose(){for(const t of [pkg.boughs,pkg.cavity,pkg.loam,pkg.gravel,pkg.mass,pkg.relief,pkg.clasts,pkg.grain])t?.dispose()}}
  const loadPng=(prop,name,scan=false)=>{
    let loaded,failed
    pending.push(new Promise((resolve,reject)=>{loaded=resolve;failed=reject}))
    const t=new SurfaceLoader().load('/gow-pipeline-dusk/'+(scan?'assets/Akasha/':'soil-')+name+'.png',loaded,undefined,failed)
    t.name='Kurukshetra '+name
    t.flipY=false;t.colorSpace=THREE.NoColorSpace;t.anisotropy=4
    t.wrapS=t.wrapT=THREE.RepeatWrapping
    pkg[prop]=t
  }
  const loadGpu=(prop,url,name,srgb=false)=>{
    pending.push(loadGpuTexture(url,t=>{
      t.name=name
      t.flipY=false;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=4
      if(!srgb)t.wrapS=t.wrapT=THREE.RepeatWrapping
    }).then(t=>{pkg[prop]=t}))
  }
  // bed.mjs reads the lossless alpha channel of both maps.
  loadPng('loam','loam')
  loadPng('mass','Loess',true)
  loadGpu('gravel','/gow-pipeline-dusk/soil-gravel.png','Kurukshetra gravel')
  loadGpu('relief','/gow-pipeline-dusk/assets/Akasha/Loess-NRA.png','Kurukshetra Loess-NRA')
  loadGpu('boughs','/gow-pipeline-dusk/assets/Dusk/boughs.png','Kurukshetra boughs',true)
  loadGpu('clasts','/gow-pipeline-dusk/assets/Akasha/Scree.png','Kurukshetra Scree')
  loadGpu('grain','/gow-pipeline-dusk/assets/Akasha/Scree-NH.png','Kurukshetra Scree-NH')
  pkg.ready=Promise.all(pending)
  return pkg
}

async function groundGeometry(soil) {
  const bed=await clayBed(soil)
  soil.pore=bed.pore
  const width = xs.length
  const length = width * zs.length
  const raw=new Float32Array(length)
  const deposits = new Float32Array(length * 3)
  const positions = new Float32Array(length * 3)
  const uv = new Float32Array(length * 2)
  const indices = new Uint32Array(6 * (width - 1) * (zs.length - 1))
  let index = 0, offset = 0
  const budget=sliceBudget()
  for (const z of zs) {
    if(budget())await yieldTask()
    for (const x of xs) {
      const climate=deposition(x,z)
      deposits.set(climate,3*index)
      const [d,h]=bed.form(x,z,...climate)
      raw[index]=h
      positions[3 * index] = x
      positions[3 * index + 1] = soil.field.land(x,z,sampleTerrainHeight(x,z))+d
      positions[3 * index + 2] = z
      uv[2 * index] = x / 3.7
      uv[2 * index + 1] = -z / 3.7
      if (index>=width && index%width!==0 && x>-edge && x<=edge && z>-edge && z<=edge) {
        const a = index - width - 1
        indices[offset++] = a
        indices[offset++] = index - 1
        indices[offset++] = index
        indices[offset++] = a
        indices[offset++] = index
        indices[offset++] = a + 1
      }
      ++index
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('aSilt', new THREE.BufferAttribute(deposits,3))
  geometry.setAttribute('aDatum',new THREE.BufferAttribute(raw,1))
  soil.height=surfaceHeight(geometry.attributes.position,width)
  geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0,offset), 1))
  await yieldTask()
  indexedNormals(geometry)
  await yieldTask()
  return geometry
}

const trailSampling = /* glsl */ `
  ${trailSpace}
  ${trailNoise}
  uniform sampler2D uTrailTex;
  uniform float uTrailsEnabled;

  vec4 trailSample(vec2 uv) {
    float fade = smoothstep(0.0, 0.04, min(min(uv.x, 1.0 - uv.x), 1.0 - uv.y));
    if (uv.y <= 0.0 || fade * uTrailsEnabled <= 0.0) return vec4(0.0);
    if (uv.y < 0.14 + 0.045) {
      // Taper the drift itself so the clamped border always fades to zero.
      float n = trailNoise(uv * vec2(31.0, 17.0)) * smoothstep(0.0, 0.10, uv.y);
      fade *= smoothstep(0.0, 0.14, uv.y + n * 0.045);
    }
    return textureLod(uTrailTex, uv, 0.0) * (fade * uTrailsEnabled);
  }
  float earthDisplacement(vec2 uv) {
    return dot(trailSample(uv).rg, vec2(-0.031, 0.014));
  }
`

// Screen-independent contact occlusion for the active skinned fighters.
// Evaluate on the existing dense terrain grid after animation has updated
// world matrices. No scene traversal, shadow-map redraw or extra render pass.
const CONTACT_CAPACITY = 56
function groundContacts(steps,soil) {
  const cache = new WeakMap()
  const samples = { value: new Float32Array(CONTACT_CAPACITY * 4) }
  const count = { value: 0 }
  const box = { value: new THREE.Vector4() }
  const point = new THREE.Vector3()
  const fade = (h, low, high) => 1 - THREE.MathUtils.smoothstep(h, low, high)
  function add(p, radius, density) {
    if (density < 0.002 || count.value === CONTACT_CAPACITY) return
    const v = box.value
    v.x = Math.min(v.x, p.x - radius)
    v.y = Math.min(v.y, p.z - radius)
    v.z = Math.max(v.z, p.x + radius)
    v.w = Math.max(v.w, p.z + radius)
    const i = count.value++ * 4
    const a = samples.value
    a[i] = p.x
    a[i + 1] = p.z
    a[i + 2] = 1 / (radius * radius)
    a[i + 3] = density
  }
  function boneContact(joint, radius, density, low, high, forward = 0) {
    if (!joint) return
    point.set(0, 0, forward).applyMatrix4(joint.matrixWorld)
    const lift = point.y - soil.height(point.x, point.z)
    const weight = fade(lift, low, high)
    add(point, radius * (1.36 - 0.36 * weight), density * weight)
  }
  function bonesFor(root) {
    let bones = cache.get(root)
    if (!bones) {
      bones = Object.create(null)
      root.traverse(node => {
        if (node.isBone) bones[node.name.replace(/[^a-z0-9]/gi, '').toLowerCase()] = node
      })
      if (bones.jopelvis1) {
        bones.hips=bones.jopelvis1
        bones.chest=bones.joback3
        bones.head=bones.johead1
        for(const [suffix,side] of [['l','left'],['r','right']]){
          bones['foot'+suffix]=bones['jo'+side+'ankle1']
          bones['toe'+suffix]=bones['jo'+side+'toe1']
          bones['shin'+suffix]=bones['jo'+side+'lowerleg1']
        }
      }
      cache.set(root, bones)
    }
    return bones
  }
  function fighter(root) {
    const bones = bonesFor(root)
    // The hero has toe joints. Infantry have a rigid sole pointing along +Z.
    for (const side of ['l', 'r']) {
      const foot = bones['foot' + side], toe = bones['toe' + side]
      steps.observe(foot,toe,soil.height)
      boneContact(foot, 0.212, 2.14, 0.127, 0.34)
      boneContact(toe || foot, 0.20, 1.72, toe ? 0.092 : 0.136, 0.28, toe ? 0 : 0.125)
      boneContact(bones['shin' + side], 0.29, 0.58, 0.11, 0.41)
    }
    if(root.userData.fallen){
      steps.observeFall(root,bones,soil.height)
      for(const side of ['right','left']){
        boneContact(bones['jo'+side+'wrist1'],.16,.86,.067,.221)
        boneContact(bones['jo'+side+'lowerarm1'],.216,.86,.095,.294)
      }
      boneContact(bones.kauravahandl,.45,.91,.111,.321,.083)
    }
    // Falloff depends on actual height, so crouching and falling blend freely.
    boneContact(bones.hips, 0.91, 0.149, 0.93, 1.46)
    boneContact(bones.hips, 0.43, 0.62, 0.22, 0.58)
    boneContact(bones.chest, 0.52, 0.82, 0.24, 0.68)
    boneContact(bones.head, 0.34, 0.60, 0.16, 0.46)
  }
  function elephant(root) {
    const bones = bonesFor(root)
    for (const pad of ['padforel', 'padforer', 'padhindl', 'padhindr']) {
      // The pad pivots sit 27 cm up from a planted sole.
      boneContact(bones[pad], 0.74, 1.25, 0.31, 0.72)
    }
    add(point.set(0, 0, -0.15).applyMatrix4(root.matrixWorld), 2.50, 0.42)
  }
  function update(_renderer, scene) {
    count.value = 0
    box.value.set(1e4, 1e4, -1e4, -1e4)
    const actors = scene.userData.combatants
    if (!actors) return
    for (const actor of actors) {
      if (!actor?.visible) continue
      if (/elephant/i.test(actor.name)) elephant(actor)
      else fighter(actor)
    }
  }
  return { update, uniforms: { uContacts: samples, uContactCount: count, uContactBox: box } }
}

const soilVertex = /* glsl */ `
  ${trailSampling}
  ${bermVertex}
  ${wheelSpace}
  varying vec3 vEarthPosition;
  varying float vSoil;
  attribute vec3 aSilt;
  attribute float aDatum;
  varying vec3 vSilt;
  varying float vDatum;
  uniform vec4 uContacts[${CONTACT_CAPACITY}];
  uniform vec4 uContactBox;
  uniform int uContactCount;
  float soilField(vec2 xz) {
    float occlusion = 0.0;
    if (all(greaterThanEqual(xz, uContactBox.xy)) && all(lessThanEqual(xz, uContactBox.zw))) {
      for (int i = 0; i < uContactCount; ++i) {
        vec4 s = uContacts[i];
        vec2 delta = xz - s.xy;
        float f = max(0.0, 1.0 - dot(delta, delta) * s.z);
        occlusion += f * f * s.w;
      }
    }
    return 1.0/(1.0+occlusion);
  }
`

const soilHeader = /* glsl */ `
  ${wakeShader}
  varying float vHeave;
  ${trailSampling}
  varying vec3 vEarthPosition;
  varying float vSoil;
  varying vec3 vSilt;
  varying float vDatum;
  uniform sampler2D uSoilLoam;
  uniform sampler2D uSoilGravel;
  uniform sampler2D uRootMask;
  uniform sampler2D uLoess;
  uniform sampler2D uLoessRelief;
  uniform float uFreshness;
  uniform float uSoilSpecOcclusion;
  ${sediment}
  #define RUT_PARALLAX
  ${wheelSpace}
  const mat2 clayRotation = mat2(0.8, -0.6, 0.6, 0.8);
  const mat2 dustRotation = mat2(0.6, 0.8, -0.8, 0.6);


  vec2 rutGradient(vec2 uv) {
    vec2 stepUV = 1.0 / vec2(textureSize(uTrailTex, 0));
    vec2 dx = vec2(stepUV.x, 0.0), dz = vec2(0.0, stepUV.y);
    return vec2(earthDisplacement(uv + dx) - earthDisplacement(uv - dx),
                earthDisplacement(uv + dz) - earthDisplacement(uv - dz))
           / (2.0 * stepUV * trailSpan);
  }
`

const soilLayers = /* glsl */ `
  vec2 xz=vEarthPosition.xz;
  vec2 rutUV=trailUV(xz);
  vec4 rut=trailSample(rutUV);
  float fresh=rut.a*rut.r*uFreshness;
  float nearSoil=1.-smoothstep(3.8,14.,vViewPosition.z);
  float crest=smoothstep(.04,.54,vEarthPosition.y);
  vec2 anchorUV=vec2(.5)+(xz+vec2(0.,3.))/32.;
  float roots=texture(uRootMask,clamp(anchorUV,.0001,.9999)).r*
     (1.-smoothstep(.46,.498,max(abs(anchorUV.x-.5),abs(anchorUV.y-.5))));

  // Independent rotations keep the scale of sand, small stones and clay
  // intact as the camera grazes the ground. Use one larger height sample
  // for parallax and local weathering. The grain stays fixed to the field.
  vec2 baseUV=vMapUv+.031*vec2(vSilt.y,vSilt.x);
  vec2 sheetUV=dustRotation*(vMapUv*.542)+vec2(.32,.78);
  vec4 sheet=texture(uSoilLoam,sheetUV);
  float sheetHeight=sheet.a-.61;
  vec3 soilEye=cameraPosition-vEarthPosition;
  vec2 eyeSlope=soilEye.xz*vec2(1.,-1.)/max(.33*vViewPosition.z,abs(soilEye.y)+.19);
  vec2 parcel=clayRotation*(baseUV*1.19)+vec2(.76,.26);
  vec4 rock=texture(uSoilGravel,parcel);
  vec2 reliefUV=eyeSlope*(.004*sheetHeight+.003*(rock.a-.53))*nearSoil;
  vec4 loam=texture(uSoilLoam,baseUV+reliefUV);
  vec4 grain=texture(uSoilGravel,dustRotation*((vMapUv+reliefUV)*3.21)+vec2(.119,.47));
  float mixedSediment=.58*vSilt.x+.22*vSilt.z+.79*sheetHeight+.67*(grain.a-.5);
  float seam=1.-smoothstep(.10,.65,abs(mixedSediment+.24));
  float stoneMask=smoothstep(.24,.92,rock.a-.51+.42*seam+.27*vSilt.y+.37*rut.g+.31*crest-.75*rut.r);
  float stone=smoothstep(.53,.86,rock.b);
  float gravelWeight=(.09+.84*stoneMask)*smoothstep(.25,.64,rock.a);
  float clay=smoothstep(.26,.89,vSilt.y*.56-vSilt.z*.38+.17-sheetHeight*1.42+.17*loam.b);
  float drift=smoothstep(-.62,.47,mixedSediment-.23*vSilt.y-.31*clay);
  float compaction=clamp(.21*clay+.68*rut.r+.18*rut.b+.07*fresh,0.,1.);
  float crumble=.45*grain.b+.55*loam.b-.48;
  float cut=rut.r*(1.-.18*grain.a-.16*rock.a);
  float fines=clamp(.36+.53*drift+.19*rut.g+.22*crest,.0,1.);
  vec3 dust=mix(vec3(.236,.117,.049),vec3(.451,.252,.118),fines);
  vec3 earthTint=mix(dust,vec3(.205,.101,.046),compaction*.78);
  vec3 grit=mix(vec3(.157,.105,.079),vec3(.409,.321,.24),clamp(rock.b,.0,1.));
  float stoneAlbedo=mix(1.,.78+1.29*(rock.b-.25),gravelWeight);
  vec3 strata=mix(earthTint,grit,.73*gravelWeight*stone);
  float dustyBank=1.+.32*rut.g*(.41+grain.b)+.16*drift-.18*cut;
  float localValue=(.94+2.13*crumble+.69*(sheet.b-.48)+.29*vSilt.x+.17*vSilt.z);
  diffuseColor.rgb*=strata*max(.35,localValue)*dustyBank*stoneAlbedo;
  float voids=max(0.,.61-loam.a)+max(0.,.48-grain.a)*.61;
  float earthAO=clamp(1.-.68*voids-.16*(1.-rock.a)*gravelWeight-.21*cut,.42,1.)*vSoil*vSoil;
  diffuseColor.rgb*=.72+.28*vSoil;
  earthAO*=1.-.76*roots;
  // Sample paired reflectance/relief scans in metres. Keep the normals,
  // height and colour co-registered under the same parallax offset.
  vec2 loessUV=vMapUv*1.24+.038*vSilt.xy;
  float macro=texture(uLoess,clayRotation*(vMapUv*.416)+.28).a;

  vec2 dxSoil=dFdx(loessUV),dySoil=dFdy(loessUV);
  float reliefLod=clamp(.5*log2(4.194304e6*min(dot(dxSoil,dxSoil),dot(dySoil,dySoil))),0.,4.);
  float trace=(1.-smoothstep(2.14,6.72,vViewPosition.z))*(1.-smoothstep(.94,3.25,reliefLod));
  if(trace>.001&&uCrust.x>.001)loessUV+=siltSurface(loessUV,soilEye,vDatum,reliefLod,trace);

  vec4 clayColour=textureGrad(uLoess,loessUV,dxSoil,dySoil);
  vec4 claySkin=textureGrad(uLoessRelief,loessUV,dxSoil,dySoil);
  vec3 basalt=pow(clayColour.rgb,vec3(2.2));
  float pan=1.-smoothstep(.03,.24,abs(macro-.39)+.12*vSilt.x);
  float bank=clamp(.42+.62*vSilt.x-.44*vSilt.z+.47*(rock.a-.54),0.,1.);
  float fill=.57*(.48-macro)-.36*vSilt.y-.19*vSilt.x+.14*rut.r-.24*rut.g+.056*pan;
  float moisture=smoothstep(-.27,.22,fill);
  float basin=fill+.64*(.38-clayColour.a)+.21*(.45-sheet.a)-.065*grain.b;
  basin+=${rainLevel}*(.84+.16*sin(vEarthPosition.x*1.17+vEarthPosition.z));
  float basinEdge=max(.025,min(.12,fwidth(basin)*.74));
  float water=smoothstep(.293-basinEdge,.303+basinEdge,basin);
  water*=1.-smoothstep(10.,22.,vViewPosition.z);
  water*=1.-.73*roots;
  moisture=max(moisture,.9*water);
  float fleck=trace*(1.-water);
  float horizon=0.;
  if(fleck>.002&&uCrust.y>.001)horizon=siltHorizon(loessUV,clayColour.a,reliefLod);
  horizon*=fleck*uCrust.y;
  vec2 dustStep=vec2(.12,.41)+dustRotation*(loessUV*5.42);
  vec4 specks=textureGrad(uLoess,dustStep,dustRotation*dxSoil*5.42,dustRotation*dySoil*5.42);
  vec4 grains=textureGrad(uLoessRelief,dustStep,dustRotation*dxSoil*5.42,dustRotation*dySoil*5.42);
  float pinch=clamp((specks.g-.42)*1.59+(grains.a-.88)*.39,-.47,.63);
  float flint=nearSoil*uCrust.z*(1.-water);
  vec3 undercoat=diffuseColor.rgb;
  // Moisture fills air gaps, darkening soil below the thin surface film.
  diffuseColor.rgb=mix(basalt*vec3(1.19,1.12,1.04),undercoat,.095+.29*bank);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.37,.325,.288),moisture);
  diffuseColor.rgb*=1.-.57*water;
  diffuseColor.rgb*=max(.4,1.+pinch*flint);
  diffuseColor.rgb*=max(.37,.88+.32*vSilt.x+.24*macro+.19*rut.g-.33*cut);
  earthAO*=mix(.40+.60*claySkin.a,1.,water);
  float baseRough=clamp(claySkin.b+.062*fines-.12*compaction-.16*stone*gravelWeight,.53,.97);
  float earthRoughness=mix(mix(baseRough,.32+.15*claySkin.b,moisture),.092+.039*sheet.b,water);
  // Compaction follows the gaps between turns. Wheel pairs in the pale
  // soil catch the setting sun, with darker patches where the lines stand.
  earthRoughness=clamp(earthRoughness+flint*(.043+.085*pinch+.109*(grains.b-.6)),.092,1.);
  vec2 soilDx=dFdx(xz),soilDy=dFdy(xz);
  vec3 gradeNormal=cross(dFdx(vEarthPosition),dFdy(vEarthPosition));
  float gradeSlope=length(gradeNormal.xz)/max(1.e-8,abs(gradeNormal.y));
  float radial=length(xz);
  ${cartRuts}
  // Two wheel furrows bracket the fighting ground. The banks stay in
  // world space as the ranks close in. Use the existing strata for
  // erosion so a puddle or a boot mark can still break the silhouette.
  if(radial>8.7&&radial<14.9){
    float spacing=radial-10.99+.23*vSilt.z+.094*(macro-.5)+.065*(grain.a-.5);
    float furrow=abs(spacing)-.794;
    float pixel=min(.3,.49*max(length(soilDx),length(soilDy)));
    float broken=clamp(.66+.68*pinch+.31*sheet.a-.44*cut,.17,1.)*(1.-water);
    float printMask=(1.-smoothstep(.047,.218+pixel,abs(furrow)))*broken;
    float ridge=(1.-smoothstep(.062,.214+pixel,abs(abs(furrow)-.252)))*broken;
    float scuff=(1.-smoothstep(.71,1.8,abs(spacing)+.44*vSilt.x))*broken;
    float verge=smoothstep(.8,1.82,spacing+.27*vSilt.y)*(1.-smoothstep(2.,3.5,spacing))*broken;
    acrossTrack+=(xz/radial)*sign(spacing*furrow)*(.41*printMask-.20*ridge)*(1.-smoothstep(.02,.19,pixel));
    diffuseColor.rgb*=max(.32,1.+.32*ridge+.11*scuff-.65*printMask-.43*verge);
    earthAO*=1.-.21*printMask;
    earthRoughness=mix(earthRoughness,.285,.78*printMask+.18*scuff);
    compaction=max(compaction,.77*printMask+.22*scuff);
  }
`

const soilNormals = /* glsl */ `
  vec2 loamN=loam.rg*2.-1.;
  vec2 strataN=transpose(dustRotation)*(sheet.rg*2.-1.);
  vec2 gritN=transpose(clayRotation)*(rock.rg*2.-1.);
  vec2 sandN=transpose(dustRotation)*(grain.rg*2.-1.);
  float amplitude=mix(.76,1.19,nearSoil);
  vec2 slope=loamN*(.37+.19*clay)+strataN*.44;
  slope=mix(slope,gritN*.91,.98*gravelWeight)+sandN*(.23+.14*grain.a+.12*rut.g);
  slope*=amplitude*(.91+.14*vSilt.z+.24*rut.g-.45*compaction);
  slope=slope*(.51+.18*bank)+(.62-.12*bank)*(claySkin.rg*2.-1.);
  slope+=transpose(dustRotation)*(grains.rg*2.-1.)*.446*flint;
  slope*=1.-.36*moisture;
  // Capillary ripples stay small. Break up the horizon only in the pools.
  vec2 ripple=(sheet.rg-.5)*.021+(grain.rg-.5)*.012;
  if(water>.01)ripple+=capillary(xz);
  if(uWetSteps>0 && water>.01)ripple+=footWaves(xz);
  slope=mix(slope,ripple,water);
  normal=normalize(tbn*vec3(slope,1.));
  vec2 gradient=(1.-water)*(rutGradient(rutUV)*mix(.81,.55,smoothstep(.05,.80,rut.g))+acrossTrack);
  normal=normalize(normal+mat3(viewMatrix)*vec3(-gradient.x,0.,-gradient.y));
`

async function makeGround(giBridge, trails, specOcclusion, soil, steps) {
  const contacts = groundContacts(steps,soil)
  soil.berm={value:new THREE.Vector4()}
  soil.cart={value:new THREE.Vector4(...defaultRuts)}
  soil.crust={value:new THREE.Vector4(1,1,1,1)}
  const earth = giBridge.textures.earth
  const material = new THREE.MeshStandardMaterial({
    name: 'Trampled loam and rain water',
    map: earth.albedo, normalMap: earth.normal, normalScale: new THREE.Vector2(0.52, 0.52),
    roughnessMap: earth.orm, roughness: 1, metalness: 0,
  })
  giBridge.injectGI(material, { bounceBoost: 0.95, rimSpec: 0.03 })
  const compile = material.onBeforeCompile
  const cacheKey = material.customProgramCacheKey
  material.customProgramCacheKey = () => cacheKey.call(material) + '|kurukshetra-sediments-v5'
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, contacts.uniforms, steps.uniforms, {
      uTrailTex: trails.trailUniform,
      uTrailsEnabled: trails.enabled,
      uFreshness: trails.freshness,
      uSoilLoam:{ value:soil.loam },
      uSoilGravel:{ value:soil.gravel },uCrust:soil.crust,uSoilSun:giBridge.sharedUniforms.uSunDir,
      uRootMask:{ value:soil.cavity },uRuts:soil.cart,uBerm:soil.berm,
      uLoess:{ value:soil.mass },uLoessRelief:{ value:soil.relief },
      uSoilSpecOcclusion: specOcclusion,
    })
    shader.vertexShader = soilVertex +
      shader.vertexShader.replace('#include <beginnormal_vertex>',bermNormal).replace('#include <begin_vertex>', `
        #include <begin_vertex>
        ${bermPosition}
        vEarthPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSoil = soilField(vEarthPosition.xz);
        vSilt = deposit;
        vDatum=datum;
        transformed.y += earthDisplacement(trailUV(vEarthPosition.xz));
      `)
    shader.fragmentShader = soilHeader + borderLight + shader.fragmentShader
      .replace('#include <map_fragment>', soilLayers)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * earthRoughness;')
      .replace('#include <normal_fragment_maps>', soilNormals)
      .replace('#include <opaque_fragment>', `
        #include <opaque_fragment>
        gl_FragColor.a=1.-water;
        ${verge}
      `)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= earthAO * vec3(1.035,.978,.932);
        // Direct sunlight already has contact-hardening shadows. Only reduce
        // the light leaking into the small bias gap directly under the boot.
        reflectedLight.directDiffuse *= mix(1.0,vSoil,0.66)*(1.-.54*roots)*(1.-.64*horizon);
        reflectedLight.directSpecular*=1.-.933*horizon;
        reflectedLight.directSpecular *= vSoil*(1.-roots);
        // r188 computeSpecularOcclusion is Lagarde's roughness-dependent form.
        float nv = saturate(dot(geometryNormal, geometryViewDir));
        float specAO = computeSpecularOcclusion(nv, earthAO, material.roughness);
        reflectedLight.indirectSpecular *= mix(1.0, specAO, uSoilSpecOcclusion)*mix(vec3(.90,.86,.80),vec3(1.19),water);
        reflectedLight.directSpecular*=mix(.85,.44,water);
      `)
  }
  const ground = new THREE.Mesh(await groundGeometry(soil), material)
  ground.name = 'Kurukshetra earth'
  ground.onBeforeRender = contacts.update
  fields(ground,xs.length,edge,soil)
  ground.receiveShadow = true
  return ground
}

function battlefieldRandom(seed=0x195c70ad) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Sample the same three grid corners as the ground triangle below each pivot.
// Sampling the continuous texture just at the pivot can leave a visible gap on
// steep berms. The cell never changes, only its three GPU heights do.
function cellIndex(axis, value) {
  let lo = 0, hi = axis.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (value < axis[mid]) hi = mid
    else lo = mid
  }
  return lo
}

function followGround(material, trails) {
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey
  const baseKey = key === THREE.Material.prototype.customProgramCacheKey ? key.call(material) : null
  material.customProgramCacheKey = () => (baseKey ?? key.call(material)) + '|terrain-anchor-v2'
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(material, shader, renderer)
    shader.uniforms.uTrailTex = trails.trailUniform
    shader.uniforms.uTrailsEnabled = trails.enabled
    shader.vertexShader = trailSampling + 'attribute vec4 aGroundCell;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        if (uTrailsEnabled > 0.0 && aGroundCell.z > aGroundCell.x) {
          vec2 a = aGroundCell.xy, d = aGroundCell.zw;
          #ifdef USE_INSTANCING
            vec2 pivot=instanceMatrix[3].xz;
          #else
            vec2 pivot=position.xz;
          #endif
          vec2 f = clamp((pivot - a) / (d - a), 0.0, 1.0);
          vec2 corner = f.x > f.y ? vec2(d.x, a.y) : vec2(a.x, d.y);
          float lift = earthDisplacement(trailUV(a)) * (1.0 - max(f.x, f.y))
                     + earthDisplacement(trailUV(d)) * min(f.x, f.y)
                     + earthDisplacement(trailUV(corner)) * abs(f.x - f.y);
          // Inverse of rotation and non-uniform instance scale, with no shear.
          #ifdef USE_INSTANCING
          mat3 m = mat3(instanceMatrix);
          vec3 localUp = vec3(m[0].y, m[1].y, m[2].y) /
              vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
          transformed += localUp * lift;
          #else
          transformed.y += lift;
          #endif
        }
      `)
  }
}

async function dress(group, giBridge, windTime, trails, soil) {
  const budget=sliceBudget()
  let random = battlefieldRandom()
  const range = (min, max) => min + (max - min) * random()
  const tau = Math.PI * 2
  const transform = new THREE.Object3D()
  const color = new THREE.Color()
  function instances(name, geometry, options, count, castShadow) {
    const material = new THREE.MeshStandardMaterial({ name, ...options })
    const foliage=/stubble|grass|straw/.test(name)
    giBridge.injectGI(material,{rimSpec:foliage?.027:.018,bounceBoost:foliage?.76:.64,sss:foliage?.034:0,sssColor:[.97,.71,.26]})
    followGround(material, trails)
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    mesh.name = name
    mesh.userData.envelope=foliage?(name==='Parched grass'?.65:.12):.029
    mesh.castShadow = castShadow
    mesh.receiveShadow = true
    if (castShadow) {
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial()
      followGround(mesh.customDepthMaterial, trails)
    }
    group.add(mesh)
    return mesh
  }
  const rockPatches=[]
  for(let i=0;i<16;i++)for(const chip of [false,true]){
    const m=instances(chip?'Shingle scatter':'Flint and sandstone',pebble(i,chip),{roughness:.79},chip?303:23,!chip)
    detritus(m.material,soil)
    m.userData.scale=chip?'grit':'stone'
    rockPatches.push(m)
  }
  const dry={vertexColors:true,side:THREE.DoubleSide,roughness:.99}
  const grain=new THREE.MeshStandardMaterial({...dry,name:'Cut stalks and petals',roughness:.78})
  giBridge.injectGI(grain,{sss:.039,rimSpec:.016,bounceBoost:.72,sssColor:[1,.578,.161]})
  followGround(grain,trails)
  const litter=new THREE.Mesh(await chaff(soil,deposition,(x,z)=>{
    const i=cellIndex(xs,x),j=cellIndex(zs,z)
    return [xs[i],zs[j],xs[i+1],zs[j+1]]
  },battlefieldRandom(0xab32d62)),grain)
  litter.receiveShadow=true
  litter.name='Cut straw'
  group.add(litter)
  const herb=[]
  const breed=battlefieldRandom(137805)
  for(let j=0;j<6;j++){
   if(budget())await yieldTask()
   const cut=j>=4
   const cluster=instances(cut?'Trampled stubble':'Parched grass',meadow(breed,cut,j%4),dry,cut?258:119,!cut)
   cluster.userData.short=cut
   lean(cluster,windTime)
   herb.push(cluster)
  }
  const arrows = instances('Broken arrows', broadhead(true), {
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.8,
  }, 82, true)

  arrowFinish(arrows.material)

  for (const mesh of [...herb,arrows,...rockPatches]) {
    if(mesh===rockPatches[0])random=battlefieldRandom(0xdf2e96)
    if(mesh===arrows)random=battlefieldRandom(0x4267952)
    const small=mesh.userData.scale==='grit',stump=mesh.userData.short
    const rock=!!mesh.userData.scale,grassClump=herb.includes(mesh)
    const cells = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 4), 4)
    mesh.geometry.setAttribute('aGroundCell', cells)
    for (let i = 0; i < mesh.count; ++i) {
      if((i&255)===0&&budget())await yieldTask()
      const nearLane=random()<(small?.94:rock?.61:grassClump?.49:.31)
      const side = random() < 0.5 ? -1 : 1
      let x, z
      // Cluster growth on the more stable banks, leaving broken islands of
      // stubble and scattered hulls on the trampled ground between fighters.
      for(let attempt=0;attempt<13;attempt++){
        if(nearLane){
          z=range((small||stump)?-7.9:-15.3,4.6)
          x=side*range((small)?.06:stump?1.01:grassClump?2.05:.18,(stump||small)?6.61:5.29)
          x+=.57*Math.sin(z*.81)+.36*Math.sin(z*1.26)
        } else {
          z=range(-29,10)
          x=side*(3.7+16*random()**1.47)
        }
        if(x>-5.18&&x<2.58&&Math.abs(z)<(stump?.43:.94)&&!small)continue
        if(mesh===arrows&&Math.abs(x)<3.25&&z>-3.9)continue
        const weather=deposition(x,z)
        if(grassClump&&weather[0]+weather[2]*.36>(stump?.14:.04))continue
        if(small){
          const course=weather[1]*.57+.76*weather[2]+.28*siltNoise(x*3.42,z*4.67)
          if(course<.19&&random()<.88)continue
        }
        break
      }
      const y=soil.height(x,z)
      if (Math.abs(x) < TRAIL_SPAN / 2 && Math.abs(z - TRAIL_CENTER_Z) < TRAIL_SPAN / 2) {
        const ix = cellIndex(xs, x), iz = cellIndex(zs, z)
        cells.setXYZW(i, xs[ix], zs[iz], xs[ix + 1], zs[iz + 1])
      }
      transform.position.set(x, y, z)
      if(rock){
        const size=small?.004+random()**3.69*.024:.025+random()**2*(nearLane?.06:.158)
        transform.scale.set(size*range(.79,1.4),size*range(.73,1.69),size*range(.69,1.21))
        transform.position.y-=range(.05,.152)*size
        transform.rotation.set(range(-.27,.27),random()*tau,range(-.277,.277),'YXZ')
        color.setRGB(range(.93,1.17),range(.81,1.04),range(.73,1.04)).multiplyScalar(range(.69,1.24))
        soil.plant(x,z,transform.scale.x*2.22,small?.79:.96)
      }else if(grassClump){
        const scale=stump?range(.45,.94):range(.61,nearLane?1.06:1.73)
        transform.scale.set(scale,scale*range(.59,1.36),scale)
        transform.rotation.set(0,random()*tau,0)
        color.setRGB(range(.87,1.23),range(.84,1.06),range(.64,1.16)).multiplyScalar(range(.71,1.29))
        soil.plant(x,z,.29*scale,.53)
      } else {
        const width=range(.99,1.29)
        transform.scale.set(width,range(.84,1.1),width)
        soil.plant(x,z,.042,.84)
        const tilt = THREE.MathUtils.degToRad(90 - range(18, 52))
        // Roll about the shaft's own axis so its inclination stays at 18–52°.
        transform.rotation.set(tilt, random() * tau, 0, 'YXZ')
        transform.rotateY(random() * tau)
        color.setRGB(1, range(0.75, 1), range(0.64, 1)).multiplyScalar(range(0.7, 1.1))
      }
      transform.updateMatrix()
      mesh.setMatrixAt(i, transform.matrix)
      mesh.setColorAt(i, color)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
  }
}

const defaultRuts=[.977,.768,1.002,.938]
export function createBattlefieldTerrain(renderer, scene, giBridge) {
  const group = new THREE.Group()
  group.name = 'BattlefieldTerrain'
  const trails = pressure(xs,zs)
  let probe=null
  const soil = groundPackage()
  const spray=runoff(soil,deposition,trails)
  const steps=footfalls(trails,spray)
  scene.userData.spray=spray
  const windTime = { value: 0 }
  steps.uniforms.uPondTime=windTime
  scene.userData.waves=steps.uniforms
  const specOcclusion = { value: 1 }
  let floorMesh
  const ready=Promise.all([soil.ready,waterCache(),alluvium(),siltCache()]).then(async([,clips,field,silt])=>{
    spray.silt=silt
    soil.field=field
    spray.clips=clips
    await yieldTask()
    const bed=floorMesh=await makeGround(giBridge,trails,specOcclusion,soil,steps)
    trails.fit(bed.geometry.attributes.position)
    scene.userData.footing=(x,z)=>trails.foot(x,z,soil.height)
    scene.userData.footing.revision=trails.revision
    scene.userData.footing.ceiling=trails.ceiling
    group.add(bed)
    await yieldTask()
    await lowland(group,bed.geometry,xs.length,field,giBridge,soil.relief,sampleTerrainHeight,soil.boughs)
    await yieldTask()
    await dress(group,giBridge,windTime,trails,soil)
  })
  scene.add(group)

  function update(dt, time, toggles = {}, round = null) {
    steps.update(round,dt)
    soil.cart.value.fromArray(toggles.ruts??defaultRuts)
    soil.crust.value.set(toggles?.depthMud??.91,toggles?.mudShadow??.89,toggles?.grains??1.29,1)
    windTime.value = time
    specOcclusion.value = toggles?.specOcclusion !== false ? 1 : 0
    trails.update(dt, toggles)
  }

  function dispose() {
    group.removeFromParent()
    for (const mesh of group.children) {
      if(mesh.userData.terrain)for(const tile of mesh.children)tile.geometry.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.customDepthMaterial?.dispose()
      if (mesh.isInstancedMesh) mesh.dispose()
    }
    group.clear()
    soil.field?.ortho.dispose()
    spray.silt?.dispose()
    probe?.dispose()
    trails.dispose()
    soil.dispose()
  }

  return {
    group,
    ready,
    get height(){return soil.height},
    release:roadbed(soil,deposition),
    reference(){
      probe??=measurePressure(renderer,trails,group.getObjectByName('Kurukshetra earth').geometry,xs.length,trailSampling)
      return probe.read()
    },
    // Static dressing can contribute local cavities before the first draw.
    plant(x,z,r,strength=.72){
      soil.plant(x,z,r,THREE.MathUtils.clamp(strength,0,1))
      soil.cavity.needsUpdate=true
    },
    get trailTexture() { return trails.trailUniform.value },
    // A capture-only seek may advance many poses without a camera draw.
    // Keep wet contacts, boot prints and air wakes on the displayed path.
    sampleContacts(){
      for(const actor of scene.userData.combatants??[])if(actor?.visible)actor.updateWorldMatrix(true,true)
      floorMesh?.onBeforeRender(renderer,scene)
    },
    get footfalls(){return steps.count}, sealTrails:trails.seal,prepareTrails:trails.prime,
    stampWheelPair: trails.stampWheelPair,
    stampFootstep: trails.stampFootstep,
    update, dispose,
  }
}

