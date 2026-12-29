// A frozen frame can integrate visibility through a real aperture. Draw an
// off-axis frustum for each point on a Vogel disc, with an independent pixel
// sample. Running mean in HDR, upstream of bloom/exposure/display transfer.
import * as T from 'three'
export const samples=67
function radicalInverse(k,base){
 let n=0,place=1
 for(;k;k=Math.floor(k/base)){
  place/=base;n+=place*(k%base)
 }
 return n
}
export function expose(camera,size,shot,draw){
 const {index,focus,fstop}=shot
 const k=(index*23)%samples,theta=k*2.399963229728653
 const radius=fstop>0?camera.getFocalLength()*.0005/fstop*Math.sqrt((k+.5)/samples):0
 const x=radius*Math.cos(theta),y=radius*Math.sin(theta)
 const position=camera.position.clone(),proj=camera.projectionMatrix.clone()
 const m=camera.projectionMatrix.elements
 camera.translateX(x);camera.translateY(y)
 m[8]-=m[0]*x/focus+(radicalInverse(index+1,2)-.5)*2/size.x
 m[9]-=m[5]*y/focus+(radicalInverse(index+1,3)-.5)*2/size.y
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
 camera.userData.aperture=index
 try{draw()}
 finally{
  delete camera.userData.aperture
  camera.position.copy(position)
  camera.projectionMatrix.copy(proj)
  camera.projectionMatrixInverse.copy(proj).invert()
  camera.updateMatrixWorld()
 }
}

export function darkroom(){
 let buffer=null
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const uniforms={source:{value:null},weight:{value:1}}
 const material=new T.ShaderMaterial({
  name:'Photographic exposure',uniforms,depthWrite:false,depthTest:false,
  transparent:true,blending:T.CustomBlending,blendEquation:T.AddEquation,
  blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,toneMapped:false,
  vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'varying vec2 st; uniform sampler2D source; uniform float weight; void main(){gl_FragColor=vec4(texture2D(source,st).rgb,weight);}'
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
 mesh.frustumCulled=false;scene.add(mesh)
 function integrate(renderer,texture,width,height,index){
  if(buffer===null){
   buffer=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:false})
   buffer.texture.name='Photograph.HDR'
  }
  buffer.setSize(width,height)
  uniforms.source.value=texture
  uniforms.weight.value=1/(1+index)
  renderer.setRenderTarget(buffer)
  if(index===0)renderer.clear()
  renderer.render(scene,camera)
  renderer.setRenderTarget(null)
  return buffer.texture
 }
 function release(){buffer?.dispose();buffer=null;uniforms.source.value=null}
 return {integrate,release,dispose(){release();material.dispose();mesh.geometry.dispose()}}
}
