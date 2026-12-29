import * as T from 'three'
import {MeshoptDecoder} from 'meshoptimizer/decoder'

// The centreline recipe is shared with the road-clearance pass. Replace
// only the sections fused into the scanned and shadowed trunk. Fine tips,
// hanging roots and all branch sockets remain in their original frames.
export function attachedBranches(g){
 const left=[]
 let start=0
 const keep=end=>{for(let k=start;k<end;k++)left.push(g.index.array[k])}
 for(const [a,b] of g.userData.sockets){keep(a);start=b}
 keep(g.index.count)
 g.setIndex(left)
 delete g.userData.sockets
}

export async function trunkSource(){
 const url=T.DefaultLoadingManager.resolveURL('/gow-pipeline-dusk/assets/Akasha/Banyan.bin')
 const res=await fetch(url)
 if(!res.ok)throw Error('Tree surface missing '+res.status)
 await MeshoptDecoder.ready
 return decodeTrunks(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
export function decodeTrunks(data){
 const m=new Map(),view=new DataView(data)
 let ptr=0
 function count(){ptr+=4;return view.getUint32(ptr-4,true)}
 for(let k=0;k<4;k++){
  const id=count(),n=count(),indices=count(),size=count(),bytes=count()
  if(n>500000||indices>3000000||ptr+size+bytes>data.byteLength)throw Error('Tree surface damaged')
  const packed=new Uint8Array(n*16),slices=new Int16Array(packed.buffer)
  const index=n>65534?new Uint32Array(indices):new Uint16Array(indices)
  MeshoptDecoder.decodeVertexBuffer(packed,n,16,new Uint8Array(data,ptr,size))
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),indices,index.BYTES_PER_ELEMENT,new Uint8Array(data,ptr+size,bytes))
  ptr+=size+bytes
  const position=new Float32Array(n*3),normal=new Int16Array(n*3),colour=new Uint8Array(n*3)
  for(let i=0;i<n;i++)for(let j=0;j<3;j++){
   const q=i*3+j
   position[q]=slices[i*8+j]/4096
   normal[q]=slices[i*8+3+j]
   colour[q]=packed[i*16+12+j]
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(position,3))
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true))
  g.setAttribute('aWeather',new T.BufferAttribute(colour,3,true))
  g.setIndex(new T.BufferAttribute(index,1))
  g.computeBoundingSphere()
  m.set(id,g)
 }
 if(ptr!==data.byteLength||m.size!==4)throw Error('Unexpected tree count')
 return m
}


// Triplanar mapping in the tree's local frame. A smooth weight function
// carries relief over the shoulder of a fork without a shared UV seam.
export function cortex(scan){
 scan.wrapS=scan.wrapT=T.RepeatWrapping
 scan.anisotropy=6
 const mat=new T.MeshStandardMaterial({name:'Old fig • cortex',roughness:.847,metalness:0})
 const tone=mat.userData.barkResponse=new T.Vector4(.947,1.19,1.24,.871)
 mat.customProgramCacheKey=()=> 'windbreak.surface'
 mat.onBeforeCompile=s=>{
  const vary='varying vec3 twigPoint,twigNormal,twigX,twigY,twigZ,openWood;\n'
  s.uniforms.uCortex={value:scan}
  s.uniforms.uBark={value:tone}
  s.vertexShader=vary+'attribute vec3 aWeather;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   mat3 m=mat3(modelViewMatrix*instanceMatrix);
   twigPoint=position;
   twigNormal=normal;
   openWood=aWeather;
   twigX=normalize(m[0]);
   twigY=normalize(m[1]);
   twigZ=normalize(m[2]);
  `)
  s.fragmentShader=vary+'uniform sampler2D uCortex; uniform vec4 uBark;\n'+s.fragmentShader
  .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 q=twigPoint*vec3(.893,.446,.893);
    vec3 w=abs(normalize(twigNormal));
    w*=w;w*=w;
    w/=max(.002,w.x+w.y+w.z);
    vec4 variation=texture2D(uCortex,vec2(.421*q.x+.29*q.z,.49*q.y+.073*q.x));
    q+=.034*(variation.abr-.5)+.008*sin(q.zxy*4.2+.81*q.xzy);
    vec4 xFace=texture2D(uCortex,q.zy+.72);
    vec4 zFace=texture2D(uCortex,q.xy+.35);
    vec4 yFace=texture2D(uCortex,q.xz*vec2(1.,.5));
    vec4 bark=w.x*xFace+w.y*yFace+w.z*zFace;
    vec3 turn=vec3(w.z*zFace.r+w.y*yFace.r,w.z*zFace.g+w.x*xFace.g,w.x*xFace.r+w.y*yFace.g);
    turn-=.5*vec3(1.-w.x,1.-w.y,1.-w.z);
    vec4 pores=texture2D(uCortex,mat2(2.84,.716,-.61,2.83)*vec2(q.x+.74*q.z,q.y+.137*q.z));
    float broader=.63*variation.a+.37*pores.a;
    float fleck=smoothstep(.591,.841,bark.a+.46*pores.a-.263);
    float shade=mix(1.,.168+.832*openWood.x*openWood.y,uBark.w);
    float erosion=clamp(1.83*bark.a-.56+.68*(broader-.41),.0,1.);
    float pigment=clamp(.14+1.96*bark.b+.39*(pores.b-.3),.16,1.46);
    vec3 colour=mix(vec3(.094,.071,.055),vec3(.245,.231,.207),erosion);
    colour=mix(colour,vec3(.216,.231,.162),fleck*.81);
    float wet=1.-smoothstep(.013,.736,twigPoint.y+.591*(broader-.38)+.21*(bark.a-.47));
    colour=mix(colour,colour*vec3(.33,.383,.363),wet);
    diffuseColor.rgb*=uBark.x*colour*pigment*shade*(.942+.52*openWood.z);
  `)
  .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(.845-.127*erosion+.087*pores.g-uBark.z*.372*wet,.28,.946);
  `)
  .replace('#include <normal_fragment_maps>',`
    vec3 relief=mat3(twigX,twigY,twigZ)*turn;
    relief+=.293*(twigX*(pores.r-.5)+twigY*(pores.g-.5));
    normal=normalize(normal+uBark.y*1.51*(relief-dot(normal,relief)*normal));
  `)
 }
 return mat
}

// The centre's SH grid ends before the windbreak. A horizontal emitter
// fills a projected fraction (1-N.y)/2 of a Lambertian receiver. Include
// light scattered by green tissue above the other half of the horizon.
// Keep the same angular sun and cloud transmission as the terrain.
export function groveReturn(mat){
 if(mat.userData.groveFlux)return mat
 const bind=mat.onBeforeCompile
 const flux=mat.userData.groveFlux={value:14.37}
 mat.onBeforeCompile=function(s,r){
   bind.call(this,s,r)
   s.uniforms.uGroveFlux=flux
   s.fragmentShader='uniform float uGroveFlux;\n'+s.fragmentShader
    .replace('#include <lights_fragment_end>',`
     {
      vec3 upWood=transformNormalByInverseViewMatrix(geometryNormal,viewMatrix);
      vec3 atWood=cameraPosition+(vec4(geometryPosition,0.)*viewMatrix).xyz;
      float earthFraction=saturate(.5-.5*upWood.y);
      vec3 sun=cloudSun*uSunColor*(10.989*RECIPROCAL_PI);
      vec3 soil=vec3(.143,.11,.08)*(vec3(.156,.227,.291)+sun*(.63*uSunDir.y));
      float litCrown=.31+.69*smoothstep(-.64,.9,dot(upWood,uSunDir));
      vec3 crown=vec3(.081,.131,.044)*(vec3(.13,.15,.178)+sun*(.18*litCrown));
      float skyView=.073+.31*smoothstep(1.,8.,atWood.y);
      vec3 horizon=skyView*vec3(.162,.205,.32);
      irradiance+=PI*uGIEnabled*uGroveFlux*mix(crown+horizon,soil,earthFraction);
     }
     #include <lights_fragment_end>
    `)
 }
 return mat
}
