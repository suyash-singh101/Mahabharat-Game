import * as T from 'three'

// A reproducible fibre texture, filtered down to avoid shimmer in motion.
function randomStream(){
  let seed=716
  return ()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
}
function grain(){
  const rand=randomStream(), pixels=new Uint8Array(512*512)
  for(let i=0;i<pixels.length;i++) pixels[i]=rand()*256
  const map=new T.DataTexture(pixels,512,512,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// All anatomical masks use bind-space metres so markings stay on the skin.
const coat=`
vec3 p=rest;
float y=p.y, z=p.z;
vec3 side=vec3(abs(p.x),y,z);
float face=smoothstep(.88,1.08,z);
float muzzle=face*(1.-smoothstep(1.53,1.69,y-.38*(z-1.22)));
float orbit=length((side-vec3(.086,1.80,1.144))/vec3(.09,.074,.099));
float eye=1.-smoothstep(.44,1.17,orbit);
float points=1.-smoothstep(.1,.76,y);
float shade=smoothstep(.75,1.62,y);
float stripe=1.-smoothstep(.009,.034,abs(p.x+.004*sin(53.*y)));
float blaze=stripe*smoothstep(1.14,1.23,z)*smoothstep(1.49,1.78,y);
float fur=texture2D(grainMap,vMapUv*vec2(1.35,.23)).r-.5;
float fleck=texture2D(grainMap,vMapUv*vec2(.22,.046)).r-.5;
float cloud=texture2D(grainMap,(p.zy+p.x*.46)*.013).r-.5;
float pigment=dot(vColor.rgb,vec3(.333));
vec3 base=mix(vec3(.195,.193,.19),vec3(.485,.478,.45),shade);
base+=.075*cloud+.075*fleck+.11*fur;
base*=.53+.77*sqrt(pigment);
base=mix(base,vec3(.072,.067,.063)+base*.16,points*.91);
base=mix(base,vec3(.72,.69,.62),blaze*.74);
base=mix(base,vec3(.043,.038,.036)+base*.08,max(muzzle*.78,eye*.57));
base*=smoothstep(.0,.21,pigment)*.77+.23;
diffuseColor.rgb=max(vec3(.004),base*(.76+.36*diffuseColor.rgb));
`
const hair=`
float u=vMapUv.x;
float l=texture2D(grainMap,vec2(u*.43,vMapUv.y*.002)).r;
float fibre=texture2D(grainMap,vec2(u*.105,vMapUv.y*.005)).r;
float tips=rest.z<-.7 ? 1.-smoothstep(.17,1.48,rest.y) : smoothstep(.01,.24,abs(rest.x));
vec3 silver=mix(vec3(.038,.034,.034),vec3(.215,.205,.19),.17+tips*.83);
diffuseColor.rgb=silver*(.34+.8*l+.65*fibre)*(.6+diffuseColor.rgb);
`

// Trace longitudinal edges of the existing hair locks and add fine, tapered
// flyaways. Copy joint indices and weights at both ends of every segment.
function flyaways(source){
  const {attributes:a,index}=source.geometry
  const pos=[],bones=[],weights=[],colors=[],indices=[]
  const random=randomStream(), seen=new Set()
  const v=new T.Vector3(),n=new T.Vector3()
  for(let i=0;i<index.count;i++){
    const j=index.getX(i), k=index.getX(i%3===2?i-2:i+1)
    if(a.uv.getX(j)!==a.uv.getX(k)||a.uv.getY(j)===a.uv.getY(k))continue
    const key=Math.min(j,k)*a.position.count+Math.max(j,k)
    if(seen.has(key))continue
    seen.add(key)
    for(let layer=0;layer<2;layer++){
      const start=pos.length/3
      for(const h of [j,k]){
        v.fromBufferAttribute(a.position,h)
        n.fromBufferAttribute(a.normal,h)
        const t=Math.min(1,a.uv.getY(h)/3)
        const spread=(.0018+layer*.0035)*(.35+t)
        v.addScaledVector(n,spread)
        v.z+=Math.sin(18*v.y+layer*4)*spread*.44
        const width=(.0009-layer*.00019)*(1-.72*t)
        const c=(.075+layer*.022+.074*t)*(.94+.12*random())
        for(const sign of [-1,1]){
          pos.push(v.x+width*sign,v.y,v.z+width*sign)
          colors.push(c,c*.93,c*.84)
          for(let q=0;q<4;q++){
            bones.push(a.skinIndex.getComponent(h,q))
            weights.push(a.skinWeight.getComponent(h,q))
          }
        }
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4))
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  const mesh=new T.SkinnedMesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,opacity:.44,depthWrite:false}))
  mesh.bind(source.skeleton,source.bindMatrix)
  mesh.frustumCulled=false
  source.add(mesh)
  return mesh
}

export function detail(model){
  const grainMap=grain(), swaps=[]
  let hairMesh
  model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    const original=mesh.material, mat=original.clone()
    const name=original.name
    if(name==='Coat'||name==='Hair'){
      const isHair=name==='Hair'
      if(isHair)hairMesh=mesh
      mat.roughness=isHair ? .52 : .56
      mat.normalScale.multiplyScalar(isHair?1.3:.78)
      mat.customProgramCacheKey=()=>name
      mat.onBeforeCompile=shader=>{
        shader.uniforms.grainMap={value:grainMap}
        shader.vertexShader='varying vec3 rest;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrest=position;')
        shader.fragmentShader='varying vec3 rest; uniform sampler2D grainMap;\n'+shader.fragmentShader
          .replace('#include <color_fragment>',isHair?hair:coat)
          .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(isHair?'roughnessFactor+=.19*(fibre-.5);':'roughnessFactor+=.08*fur-.16*muzzle;'))
      }
    }else if(name==='Eye_Brown'){
      mat.clearcoat=1
      mat.clearcoatRoughness=.085
      mat.roughness=.19
      mat.color.setHex(0xc49879)
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float glint=distance(normal,normalize(vec3(-.31,.4,.86)));
          outgoingLight+=vec3(1.,.97,.91)*(.84*exp(-glint*glint*86.)+.16*exp(-glint*glint*13.));
          #include <opaque_fragment>`)
      }
    }
    swaps.push([mesh,original,mat])
  })
  const strands=flyaways(hairMesh)
  return on=>{
    for(const [mesh,original,mat] of swaps)mesh.material=on?mat:original
    strands.visible=on
  }
}
