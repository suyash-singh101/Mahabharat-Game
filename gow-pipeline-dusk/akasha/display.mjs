import * as T from 'three'

// The scene stays linear sRGB in half float. Only the last screen pass
// contains display-encoded values. Use the display's gamut when the browser
// can actually present that drawing buffer. Keep export captures in sRGB.
export async function colourTransform(renderer,params){
 const gl=renderer.getContext()
 const request=params.get('gamut')
 const wide=request==='p3'||(!request&&!params.has('capture')&&matchMedia('(color-gamut: p3)').matches)
 if(wide&&'drawingBufferColorSpace' in gl){
  try{gl.drawingBufferColorSpace='display-p3'}catch{}
 }
 const p3=gl.drawingBufferColorSpace==='display-p3'
 const gamut=p3?'P3':'D65'
 const path='/gow-pipeline-dusk/assets/Akasha/'+gamut+'.bin'
 const response=await fetch(T.DefaultLoadingManager.resolveURL(path))
 if(!response.ok)throw Error('Display transform '+response.status)
 const a=new Uint16Array(await response.arrayBuffer())
 if(a.length!==65*65*65*4)throw Error('Incomplete colour transform')
 const lut=new T.Data3DTexture(a,65,65,65)
 lut.type=T.HalfFloatType
 lut.format=T.RGBAFormat
 lut.minFilter=lut.magFilter=T.LinearFilter
 lut.name='ACES 2.0 SDR • '+gamut
 lut.needsUpdate=true
 if(p3)renderer.domElement.addEventListener('webglcontextrestored',()=>{gl.drawingBufferColorSpace='display-p3'})
 return lut
}

export const displayTransform=/* glsl */`
 uniform highp sampler3D tAces;
 uniform vec4 uPrint;
 vec3 printFilm(vec3 linear){
  vec3 x=max(vec3(0.),linear*uPrint.x);
  // Grade in scene-linear light. Keep a little blue exposure from the
  // open sky in the deepest blacks. Roll the balance out towards sunlight.
  float y=dot(x,vec3(.2126,.7152,.0722));
  float low=1.-smoothstep(.06,.92,y);
  float middle=smoothstep(.035,.41,y)*(1.-smoothstep(.52,3.2,y));
  vec3 balance=mix(vec3(.939,1.035,1.041),vec3(.785,1.094,1.32),low);
  vec3 grade=x*balance;
  grade+=vec3(.0095,.0118,.0138)*exp(-4.1*y);
  grade=mix(grade,vec3(dot(grade,vec3(.2126,.7152,.0722))),.125*middle+.137*low);
  x=mix(x,grade,uPrint.y);
  vec3 uv=log2(vec3(1.)+256.*x)/14.;
  vec3 value=texture(tAces,(clamp(uv,0.,1.)*64.+.5)/65.).rgb;
  return value;
 }
`
