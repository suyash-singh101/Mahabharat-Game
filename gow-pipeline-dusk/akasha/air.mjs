// Parallel scan in the plane of the atlas. Each texel is a participating
// segment (integrated RGB, transmittance). Consecutive segments combine as
// (A.rgb + A.t * B.rgb, A.t * B.t), so a prefix of whole rows and the local
// prefix in a row give the complete integral. Eye, fire and puddle all
// sample the identical ray integral, including optical depth at the cut.
import * as T from 'three'
export const columns=8
export const airAt=/* glsl */`
  vec2 airUV(float slice, vec2 p) {
    const float width = ${columns}.;
    vec2 layoutSize = vec2(width, uFroxelDims.z/width);
    return (vec2(mod(slice,width),floor(slice/width))+p)/layoutSize;
  }
  vec4 froxelRead(vec2 st, float w) {
    vec2 pad=.5/uFroxelDims.xy;
    vec2 p=clamp(st,pad,vec2(1.)-pad);
    float layer=clamp(w*uFroxelDims.z-.5,0.,uFroxelDims.z-1.);
    float first=floor(layer),next=min(first+1.,uFroxelDims.z-1.);
    vec4 a=textureLod(tFroxelVolume,airUV(first,p),0.);
    vec4 b=textureLod(tFroxelVolume,airUV(next,p),0.);
    return mix(a,b,layer-first);
  }
`

const transport=/* glsl */`
  uniform sampler2D tScatter;
  uniform float uThickness[layers];
  uniform vec2 uRayScale;
  out vec4 outVolume;
  vec4 carry(vec4 state, vec4 segment) {
    return vec4(state.xyz+state.w*segment.xyz,state.w*segment.w);
  }
  vec4 integrateSpan(ivec2 p,int row,int last) {
    vec4 state=vec4(0.,0.,0.,1.);
    vec2 ndc=(vec2(p)+.5)/vec2(tileSize)*2.-1.;
    float rayScale=length(vec3(ndc*uRayScale,1.));
    for(int i=0;i<columns;i++){
      if(i>last)break;
      int k=row*columns+i;
      vec4 s=texelFetch(tScatter,p+tileOrigin(k),0);
      float d=uThickness[k]*rayScale;
      float tau=s.a*d;
      float through=exp(-tau);
      // Avoid subtractive cancellation in clear air near the lens.
      float amount=tau<.002?d*(1.-tau*(.5-.16666667*tau)):(1.-through)/s.a;
      state=carry(state,vec4(s.rgb*amount,through));
    }
    return state;
  }
`
const spans=/* glsl */`
  void main(){
   ivec2 pixel=ivec2(gl_FragCoord.xy);
   outVolume=integrateSpan(pixel%tileSize,pixel.y/tileSize.y,columns-1);
  }
`
const prefixes=/* glsl */`
  uniform sampler2D tSpans;
  void main(){
    ivec2 pixel=ivec2(gl_FragCoord.xy),p=pixel%tileSize;
    int row=pixel.y/tileSize.y;
    vec4 state=vec4(0.,0.,0.,1.);
    for(int j=0;j<layers/columns;j++){
     if(j>=row)break;
     state=carry(state,texelFetch(tSpans,p+ivec2(0,j*tileSize.y),0));
    }
    outVolume=state;
  }
`
const resolve=/* glsl */`
  uniform sampler2D tPrefixes;
  void main(){
    ivec2 pixel=ivec2(gl_FragCoord.xy),tile=pixel/tileSize,p=pixel%tileSize;
    vec4 start=texelFetch(tPrefixes,ivec2(p.x,pixel.y),0);
    outVolume=carry(start,integrateSpan(p,tile.y,tile.x));
  }
`

export function airScan(pass,layout,options,thickness,dims){
 if(dims.z%columns!==0)throw Error('Incomplete row in the fog volume')
 const height=dims.y*dims.z/columns
 const texture=(name,width)=>{
  const rt=new T.WebGLRenderTarget(width,height,options)
  rt.texture.name='Air • '+name
  return rt
 }
 const bands=texture('band transport',dims.x)
 const front=texture('near segments',dims.x)
 const air=texture('radiance and transmittance',dims.x*columns)
 const uniforms={
  tScatter:{value:null},uThickness:{value:thickness},
  uRayScale:{value:new T.Vector2()},tSpans:{value:bands.texture},tPrefixes:{value:front.texture}
 }
 const steps=[[bands,spans],[front,prefixes],[air,resolve]].map(([rt,src])=>{
   const material=pass(rt.texture.name,layout+transport+src,uniforms)
   return {rt,material}
 })
 function integrate(renderer,triangle,screenCamera,scatter){
  uniforms.tScatter.value=scatter
  for(const {rt,material} of steps){
    triangle.material=material
    renderer.setRenderTarget(rt)
    renderer.render(triangle,screenCamera)
  }
 }
 return {integrate,materials:steps.map(step=>step.material),texture:air.texture,rayScale:uniforms.uRayScale.value,dispose(){
  for(const {rt,material} of steps){material.dispose();rt.dispose()}
 }}
}

// The composite and the diagnostic view must address the same slice centers.
export const FROXEL_SAMPLING_GLSL = /* glsl */ `
  uniform sampler2D tFroxelVolume;
  uniform float uFroxelNear;
  uniform float uFroxelFar;
  uniform vec3 uFroxelDims;
  uniform float uFroxelEnabled;
  uniform float uNear;
  uniform float uFar;

  ${airAt}
  float linearDepth(float rawD) {
    return uNear * uFar / mix(uFar, uNear, rawD);
  }

  float froxelDepthToW(float linearDepth, float fNear, float fFar, float numSlices) {
    float clamped = clamp(linearDepth, fNear, fFar);
    float slice = log(clamped / fNear) / log(fFar / fNear);
    return clamp((slice * (numSlices - 1.0) + 0.5) / numSlices, 0.5 / numSlices, 1.0 - 0.5 / numSlices);
  }
`

