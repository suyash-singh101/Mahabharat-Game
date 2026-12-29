import * as T from 'three'
import {wakeShader} from './footfalls.mjs'

// Reflect the eye across the water table and reverse film Y to restore a
// right-handed frame. A point on the plane therefore has exactly the same
// clip X and opposite clip Y, including sub-pixel and pupil offsets.
export function rainMirror(scene,drawField,giBridge){
 const target=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,format:T.RGBAFormat,
   minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true})
 target.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType)
 target.texture.name='Rain • reflected field'
 target.scissorTest=true
 const mirror=new T.PerspectiveCamera()
 const flip=new T.Matrix4().makeScale(1,-1,1)
 const ground=scene.getObjectByName('Kurukshetra earth')
 const stream=scene.userData.waves
 const uniforms={
  tPlane:{value:target.texture},tPlaneZ:{value:target.depthTexture},uMirror:{value:0},uWaterLevel:{value:0},
  uPondTime:{value:0},uPlaneView:{value:new T.Matrix3()},uWaveGain:{value:1},
  uMirrorVP:{value:new T.Matrix4()},uMirrorReproject:{value:0},uEyeForward:{value:new T.Vector3(0,0,-1)},
  uWakes:stream?.uWakes??{value:Array.from({length:8},()=>new T.Vector4(0,0,8,0))},
  uWetSteps:stream?.uWetSteps??{value:0}
 }
 const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3()
 const lastEyePos=new T.Vector3(),lastEyeQuat=new T.Quaternion()
 let triangles=0,calls=0,valid=false,parity=0,lastW=0,lastH=0,lastLevel=0
 function reset(){valid=false;parity=0}
 function draw(renderer,eye,raster,w,h,clock,options){
  uniforms.uMirror.value=0
  // The interior plain is level. On the rising wheelways the datum
  // follows a patch in front of the lens. A per-pixel shift below accounts
  // for puddles sitting above or below that common reference plane.
  const pos=eye.position,r=Math.hypot(pos.x,pos.z)
  let level=0
  if(r>16&&scene.userData.footing&&options.roadMirror!==false){
    const here=scene.userData.footing(pos.x,pos.z)
    z.setFromMatrixColumn(eye.matrixWorld,2)
    const reach=T.MathUtils.clamp((pos.y-here)*1.4,.44,5.31)
    const patch=scene.userData.footing(pos.x-z.x*reach,pos.z-z.z*reach)
    level=Math.min(pos.y-.063,here+.667*(patch-here))*T.MathUtils.smoothstep(r,16,32)
  }
  const alt=eye.position.y-level
  if(!ground||options.waterReflection===false||options.mirror===false||alt<.02||alt>21){
   triangles=0;calls=0;valid=false;return
  }
  const s=options.mirrorScale??.5
  const W=Math.max(2,Math.ceil(w*s)),H=Math.max(2,Math.ceil(h*s))
  uniforms.uEyeForward.value.setFromMatrixColumn(eye.matrixWorld,2).negate()
  const halfRate=options.mirrorEveryFrame!==true&&eye.userData.aperture==null
  if(halfRate&&valid&&(parity&1)===1&&W===lastW&&H===lastH&&
     Math.abs(level-lastLevel)<.025&&eye.position.distanceToSquared(lastEyePos)<.36&&
     Math.abs(eye.quaternion.dot(lastEyeQuat))>.992){
   parity=(parity+1)|0
   triangles=0;calls=0
   uniforms.uMirror.value=1
   uniforms.uMirrorReproject.value=1
   uniforms.uPondTime.value=clock
   uniforms.uWaveGain.value=options.waveGain??1.58
   return
  }
  uniforms.uWaterLevel.value=level
  target.setSize(W,H)
  mirror.near=eye.near;mirror.far=eye.far
  mirror.matrixWorld.multiplyMatrices(flip,eye.matrixWorld).multiply(flip)
  mirror.matrixWorld.elements[13]+=2*level
  mirror.matrixWorld.decompose(mirror.position,mirror.quaternion,mirror.scale)
  mirror.updateMatrixWorld()
  mirror.projectionMatrix.copy(raster)
  const p=mirror.projectionMatrix.elements
  p[9]*=-1
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
  // In the virtual camera, only rays pointing up can cross the water.
  // Bound the reflection by its horizon on the two edges of the screen.
  x.setFromMatrixColumn(mirror.matrixWorld,0)
  y.setFromMatrixColumn(mirror.matrixWorld,1)
  z.setFromMatrixColumn(mirror.matrixWorld,2)
  const rayPlus=(-z.y+(Math.abs(x.y)+p[8]*x.y)/p[0]+p[9]*y.y/p[5])
  if(rayPlus+Math.abs(y.y)/p[5]<-.001){valid=false;return}
  const limit=y.y>1e-4?.5-.5*p[5]*(rayPlus-alt/31.)/y.y:0
  const lo=Math.max(0,Math.floor(H*(limit-.043))-4)
  if(lo>=H){valid=false;return}
  target.scissor.set(0,lo,W,H-lo)
  const shadow=renderer.shadowMap
  const {autoUpdate,needsUpdate}=shadow
  const saved=renderer.getRenderTarget(),prev=ground.visible
  const oldClear=renderer.autoClear
  const fastMirror=options.mirrorFullLight!==true
  const sunShadow=fastMirror?giBridge?.sunLight?.shadow:null
  const savedRadius=sunShadow?sunShadow.radius:0
  const gridCtrl=fastMirror?giBridge?.sharedUniforms?.uGridControl?.value:null
  const savedVoxels=gridCtrl?gridCtrl.y:0
  try{
   ground.visible=false
   shadow.autoUpdate=false;shadow.needsUpdate=false
   if(sunShadow)sunShadow.radius=-Math.abs(savedRadius||.0061)
   if(gridCtrl)gridCtrl.y=0
   renderer.autoClear=true
   renderer.setRenderTarget(target)
   drawField(renderer,mirror,options,true)
   triangles=renderer.info.render.triangles
   calls=renderer.info.render.calls
   uniforms.uMirror.value=1
   uniforms.uMirrorReproject.value=0
   uniforms.uMirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
   uniforms.uPondTime.value=clock
   uniforms.uPlaneView.value.setFromMatrix4(mirror.matrixWorldInverse)
   uniforms.uWaveGain.value=options.waveGain??1.58
   valid=true;parity=(parity+1)|0
   lastW=W;lastH=H;lastLevel=level
   lastEyePos.copy(eye.position);lastEyeQuat.copy(eye.quaternion)
  }finally{
   if(sunShadow)sunShadow.radius=savedRadius
   if(gridCtrl)gridCtrl.y=savedVoxels
   ground.visible=prev
   renderer.setRenderTarget(saved)
   renderer.autoClear=oldClear
   shadow.autoUpdate=autoUpdate;shadow.needsUpdate=needsUpdate
  }
 }
 return {draw,reset,uniforms,stats:()=>({triangles,calls}),dispose(){target.depthTexture.dispose();target.dispose()}}
}

export const planarWater=/* glsl */`
 ${wakeShader}
 uniform sampler2D tPlane,tPlaneZ;
 uniform float uMirror,uWaveGain,uWaterLevel,uMirrorReproject;
 uniform mat3 uPlaneView;
 uniform mat4 uMirrorVP;
 uniform vec3 uEyeForward;
 vec3 rainwater(vec3 base,float cover,float z){
  vec4 world=uInvCurViewProj*vec4(vUv*2.-1.,1.,1.);
  vec3 d=normalize(world.xyz/world.w-uCameraPos);
  float cosine=max(0.,-d.y);
  float fresnel=.0204+.9796*pow(1.-cosine,5.);
  vec3 straight=uPlaneView*vec3(d.x,-d.y,d.z);
  float curCos=uMirrorReproject>.5?max(.001,dot(d,uEyeForward)):max(.001,-straight.z);
  vec3 ground=uCameraPos+d*(z/curCos);
  vec2 uv=vec2(vUv.x,1.-vUv.y);
  float confidence=1.;
  float zRef=z;
  if(uMirrorReproject>.5){
    vec4 mClip=uMirrorVP*vec4(ground.x,uWaterLevel,ground.z,1.);
    if(mClip.w<=.001)return base;
    uv=mClip.xy/mClip.w*.5+.5;
    confidence=1.-smoothstep(.462,.502,max(abs(uv.x-.5),abs(uv.y-.5)));
    if(confidence<=.001)return base;
    zRef=mClip.w;
  }
  float z1=linearDepth(textureLod(tPlaneZ,uv,0.).r);
  float jump=2.*(ground.y-uWaterLevel);
  if(abs(jump)>.015){
    vec3 offset=uPlaneView[1]*jump;
    vec2 gradient=.5*uProjection*(offset.xy+straight.xy*(offset.z/max(.02,-straight.z)));
    vec2 point=uv;
    // Project the same ray through the depth of the reflected object,
    // then validate it at the new position. Reject through-wall samples.
    for(int i=0;i<2;i++){
      point=uv+gradient/max(.18,z1);
      z1=linearDepth(textureLod(tPlaneZ,point,0.).r);
    }
    vec2 residual=point-uv-gradient/max(.18,z1);
    confidence*=(1.-smoothstep(.005,.083,length(residual)))*
      (1.-smoothstep(.462,.502,max(abs(point.x-.5),abs(point.y-.5))));
    uv=point;
  }
  float travel=max(0.,z1-zRef);
  vec2 xz=ground.xz;
  vec2 slope=capillary(xz);
  if(uWetSteps>0)slope+=footWaves(xz);
  vec3 n=normalize(vec3(slope.x*uWaveGain,1.,-slope.y*uWaveGain));
  vec3 bent=uPlaneView*reflect(d,n);
  vec2 shift=straight.xy/min(-.05,straight.z)-bent.xy/min(-.05,bent.z);
  vec2 jitter=clamp(shift*.5*uProjection,vec2(-.032),vec2(.032))*travel/max(.17,z1);
  vec2 p=clamp(uv+jitter,.0001,.9999);
  vec2 texel=1./vec2(textureSize(tPlane,0));
  vec3 color=textureLod(tPlane,p,0.).rgb*.36;
  float spread=.31+1.17*min(1.,travel/3.47);
  for(int i=0;i<4;i++){
   float a=1.570796*float(i)+.618*uSequence;
   color+=textureLod(tPlane,p+texel*spread*vec2(sin(a),cos(a)),0.).rgb*.16;
  }
  float limit=1.-smoothstep(9.,17.,z);
  float trust=smoothstep(-.047,-.004,z1-zRef)*limit*confidence*smoothstep(.001,.047,cosine);
  float fogDepth=froxelDepthToW(z1,uFroxelNear,uFroxelFar,uFroxelDims.z);
  vec4 air=froxelRead(vUv,fogDepth);
  color=mix(color,color*air.a+air.rgb,.73*(1.-smoothstep(.24,.62,cosine)));
  vec3 transmitted=min(base,vec3(.057,.049,.037));
  vec3 incoming=min(vec3(22.),color)*fresnel+transmitted*(1.-fresnel)*.86;
  return mix(base,incoming,cover*trust*.886);
 }
`

