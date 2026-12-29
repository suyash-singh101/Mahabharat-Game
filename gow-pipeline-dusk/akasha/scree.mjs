import * as T from 'three'
import {count,rings,watersheds} from './shingle.mjs'

// Measurements are relative to the mean radius. The visible surface is
// sampled from the scan, with a rolled undercut below the waterline to
// close the solid when a wheel's impression crosses a stone.
export function pebble(index,chip=false){
 const [width,base,encoded]=watersheds[index]
 const data=atob(encoded)
 const fine=chip?10:count,steps=chip?[1,4,7,10]:Array.from({length:rings},(_,i)=>i)
 const p=[],uv=[],bed=[],idx=[]
 function vertex(x,y,z,u=x,v=z){
   p.push(x,y,z)
   uv.push(((index%4)+.5+u/3.35)*.25,((index>>2)+.5+v/3.35)*.25)
   bed.push(y)
 }
 vertex(0,base+.154,0)
 const columns=steps.length+2
 const chipForm=.126+.144*(.5+.5*Math.cos(index*4.8))
 for(let k=0;k<fine;k++){
  const i=k*count/fine,a=Math.PI*2*i/count
  const j=i*(rings+1),r=.28+data.charCodeAt(j)/178
  const x=r*Math.cos(a),z=r*Math.sin(a)
  let y
  for(const l of steps){
    const u=(l+1)/rings,t=1.62*u-.643*u*u
    const roll=chipForm+.105*Math.sin(a*2+index)+.038*Math.cos(a*5+.78*index)
    y=base+.154+2.12*(data.charCodeAt(j+l+1)-128)/(width*1.72)-roll*t**3.85
    if(l===rings-1)y=Math.max(-.134,y)
    vertex(x*t,y,z*t)
  }
  vertex(x*1.047,y-.16,z*1.047,x*.902,z*.902)
  vertex(x*.865+.041,Math.min(-.58,y-.45),z*.86-.064,x*.768,z*.768)
  const v=1+k*columns,w=1+((k+1)%fine)*columns
  idx.push(0,w,v)
  for(let s=1;s<columns;s++){
    idx.push(v+s-1,w+s-1,v+s,w+s-1,w+s,v+s)
  }
 }
 const g=new T.BufferGeometry()
 g.setIndex(idx)
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('aBed',new T.Float32BufferAttribute(bed,1))
 g.computeVertexNormals()
 return g
}

export function detritus(mat,soil){
 const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey
 mat.customProgramCacheKey=()=>key.call(mat)+'|watershed-03'
 mat.onBeforeCompile=function(program,renderer){
  compile.call(mat,program,renderer)
  program.uniforms.uClasts={value:soil.clasts}
  program.uniforms.uGrain={value:soil.grain}
  const header=`
   varying vec4 vRockUV;
   varying vec3 vRockX, vRockZ;
  `
  program.vertexShader=header+'attribute float aBed;\n'+program.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vRockUV=vec4(uv,aBed,fract(dot(instanceMatrix[3].xz, vec2(.331,.514))));
   vRockX=mat3(viewMatrix)*normalize(instanceMatrix[0].xyz);
   vRockZ=mat3(viewMatrix)*normalize(instanceMatrix[2].xyz);
  `)
  program.fragmentShader=header+'uniform sampler2D uClasts,uGrain;\n'+program.fragmentShader
   .replace('#include <color_fragment>',`
     #include <color_fragment>
     vec4 pebble=texture(uClasts,vRockUV.xy);
     vec4 grain=texture(uGrain,vRockUV.xy);
     float soil=smoothstep(-.068,.366,vRockUV.z+.076*(grain.z-.55));
     float dark=clamp(.47+.25*grain.a+.35*vRockUV.w,.4,1.);
     vec3 stone=pow(pebble.rgb,vec3(2.19));
     diffuseColor.rgb*=mix(stone*.34+vec3(.017,.011,.006),stone,soil)*dark;
   `).replace('#include <roughnessmap_fragment>',`
     float roughnessFactor=mix(.391,.88,soil)*(.57+.52*pebble.a);
   `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     vec3 dg=vRockX*(grain.x*2.-1.)-vRockZ*(grain.y*2.-1.);
     normal=normalize(normal+.729*(dg-normal*dot(dg,normal)));
   `).replace('#include <aomap_fragment>',`
     #include <aomap_fragment>
     reflectedLight.indirectDiffuse*=mix(.331,1.,soil);
     reflectedLight.indirectSpecular*=mix(.4,1.,soil);
     reflectedLight.directSpecular*=mix(.29,1.,soil);
   `)
 }
}

