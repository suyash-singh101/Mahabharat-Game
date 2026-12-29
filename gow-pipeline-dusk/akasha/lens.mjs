// Two signed layers of defocus in HDR. Keep the silhouette of a sharp object
// over a distant light, but let a nearer foreground object spread over it.
// A photograph integrates the real rays instead and bypasses this pass.
import * as T from 'three'

const vertex=/* glsl */`
 out vec2 st;
 void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const common=/* glsl */`
 precision highp float;
 in vec2 st;
 uniform sampler2D imageTex;
 uniform vec4 iris;
 uniform float limit;
 // iris.xy encode half-resolution radius at infinity and the front and
 // back planes enclosing the actors are iris.zw (metres).
 float circle(float z) {
   float t=1./max(.025,z);
   float close=iris.x*min(0.,1.-iris.z*t);
   float distant=iris.y*max(0.,1.-iris.w*t);
   return clamp(close+distant,-limit,limit);
 }
`
const prepare=common+/* glsl */`
 layout(location=0) out vec4 back;
 layout(location=1) out vec4 front;
 void main(){
   ivec2 p=2*ivec2(gl_FragCoord.xy);
   ivec2 last=textureSize(imageTex,0)-1;
   float nearR=0.,farR=0.;
   vec4 data[4];
   for(int i=0;i<4;i++){
     ivec2 q=min(last,p+ivec2(i&1,i/2));
     vec4 t=texelFetch(imageTex,q,0);
     float c=circle(t.a);
     data[i]=vec4(t.rgb,c);
     nearR=max(nearR,-c);
     farR=max(farR,c);
   }
   vec4 distant=vec4(0.),close=vec4(0.);
   for(int i=0;i<4;i++){
     vec4 t=data[i];
     distant+=vec4(t.rgb,1.)*(1.-smoothstep(.073,.36+.17*farR,farR-t.a));
     close+=vec4(t.rgb,1.)*(1.-smoothstep(.073,.36+.17*nearR,nearR+t.a));
   }
   back=vec4(distant.rgb/max(distant.a,.0001),farR);
   front=vec4(close.rgb/max(close.a,.0001),nearR);
 }`
const tile=/* glsl */`
 precision highp float;
 uniform sampler2D nearTex;
 out vec4 reach;
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*8;
  ivec2 last=textureSize(nearTex,0)-1;
  float r=0.;
  for(int j=0;j<8;j++)for(int i=0;i<8;i++){
   r=max(r,texelFetch(nearTex,min(last,p+ivec2(i,j)),0).a);
  }
  reach=vec4(r);
 }`
const disc=[]
// Rounded nine-leaf iris, concentric rings with uniform areal weight.
// Slight squeeze. Rotate each ring by the golden angle to break up spokes.
for(let i=1;i<=4;i++)for(let j=0;j<i*6;j++){
 const a=i*2.39996322973+j*Math.PI/(3*i)
 const r=(i+.006)/4.46*(.32+.68*Math.cos(Math.PI/9)/Math.cos((a+Math.PI*7/3)%(Math.PI*2/9)-Math.PI/9))
 disc.push('vec3('+[Math.cos(a)*.959*r,Math.sin(a)*1.043*r,r].map(x=>x.toFixed(5)).join(',')+')')
}
const integrate=/* glsl */`
 precision highp float;
 in vec2 st;
 uniform sampler2D nearTex;
 uniform sampler2D farTex;
 uniform sampler2D zones;
 uniform float fastPupil;
 layout(location=0) out vec4 ground;
 layout(location=1) out vec4 foreground;
 const vec3 pupil[${disc.length}]=vec3[${disc.length}](${disc.join(',')});

 float reachAt(ivec2 p){
   ivec2 last=textureSize(zones,0)-1;
   float r=0.;
   for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    ivec2 d=ivec2(x,y);
    float value=texelFetch(zones,clamp(p/8+d,ivec2(0),last),0).r;
    vec2 beyond=max(vec2(0.),abs(vec2(p%8)-3.5-8.*vec2(d))-4.5);
    if(dot(beyond,beyond)<value*value*1.18)r=max(r,value);
   }
   return r;
 }

 void main(){
   vec2 pitch=1./vec2(textureSize(nearTex,0));
   ivec2 p=ivec2(gl_FragCoord.xy);
   vec4 farSample=texelFetch(farTex,p,0),closeSample=texelFetch(nearTex,p,0);
   float r=farSample.a;
   float area=smoothstep(.04,.44,r);
   ground=vec4(farSample.rgb*area,area);
   int tapCount=fastPupil>.5?36:${disc.length};
   float tapScale=fastPupil>.5?1.25:1.;
   if(r>.32){
    // Constant radiance across the aperture. Reject a tap if the circle
    // it contributes cannot reach this pixel. Never sample sharp hair.
    vec3 sum=farSample.rgb;
    float total=1.;
    for(int i=0;i<${disc.length};i++){
     if(i>=tapCount)break;
     vec3 p=pupil[i]*(r*tapScale);
     vec4 t=textureLod(farTex,st+pitch*p.xy,0.);
     float w=smoothstep(.24*r,.81*r,t.a)*smoothstep(-.59,.26,t.a-p.z);
     sum+=t.rgb*w;
     total+=w;
    }
    ground.rgb=area*sum/total;
   }

   foreground=vec4(0.);
   float widest=reachAt(p);
   if(widest<.35)return;
   float alpha=smoothstep(.27,1.18,closeSample.a);
   vec4 sum=vec4(closeSample.rgb,1.)*alpha;
   for(int i=0;i<${disc.length};i++){
     if(i>=tapCount)break;
     vec3 p=pupil[i]*(widest*tapScale);
     vec4 t=textureLod(nearTex,st+pitch*p.xy,0.);
     float w=smoothstep(.28,1.18,t.a)*smoothstep(-.48,.24,t.a-p.z);
     float energy=widest/max(t.a,.26);
     sum+=vec4(t.rgb,1.)*w*min(energy*energy,8.);
   }
   float opacity=clamp(sum.a*(1.045/float(tapCount+1)),0.,1.);
   foreground=vec4(sum.rgb/max(sum.a,1.e-6)*opacity,opacity);
 }`

const combine=common+/* glsl */`
 uniform sampler2D background;
 uniform sampler2D foreground;
 uniform float diagnostic;
 out vec4 plate;
 void main(){
   ivec2 p=ivec2(gl_FragCoord.xy);
   vec4 src=texelFetch(imageTex,p,0);
   float c=circle(src.a);
   // Odd-sized viewports round outward at the right and upper borders.
   vec2 uv=gl_FragCoord.xy/(2.*vec2(textureSize(background,0)));
   vec4 field=textureLod(background,uv,0.);
   vec4 soft=textureLod(foreground,uv,0.);
   vec3 color=mix(src.rgb,field.rgb/max(field.a,.0001),smoothstep(.22,1.05,c)*smoothstep(.03,.56,field.a));
   color=color*(1.-soft.a)+soft.rgb;
   if(diagnostic>.5){
     vec3 lobe=c<0.?vec3(.92,.11,.018):vec3(.03,.372,1.);
     color=vec3(.007)+.07*src.rgb+lobe*abs(c)*.33;
   }
   plate=vec4(color,src.a);
 }`

export function lens(w,h){
 const scene=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const target=(name,count=1,format=T.RGBAFormat)=>{
  const out=new T.WebGLRenderTarget(1,1,{format,type:T.HalfFloatType,depthBuffer:false,count})
  out.textures.forEach((t,i)=>{t.name=name+'.'+i})
  return out
 }
 const layers=target('Focus.layers',2),blocks=target('Focus.tiles',1,T.RedFormat)
 const soft=target('Focus.layersResolved',2),plate=target('Lens.HDR')
 const uniforms={
  imageTex:{value:null},iris:{value:new T.Vector4()},limit:{value:8},diagnostic:{value:0},fastPupil:{value:0},
  nearTex:{value:layers.textures[1]},farTex:{value:layers.textures[0]},zones:{value:blocks.texture},
  background:{value:soft.textures[0]},foreground:{value:soft.textures[1]}
 }
 const pipeline=[prepare,tile,integrate,combine].map((fragmentShader,i)=>new T.ShaderMaterial({
  name:['Circle of confusion','Nearest obstruction','Pupil integration','Depth of field'][i],
  uniforms,glslVersion:T.GLSL3,vertexShader:vertex,fragmentShader,
  depthTest:false,depthWrite:false,toneMapped:false,blending:T.NoBlending
 }))
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),pipeline[0])
 quad.frustumCulled=false
 scene.add(quad)
 const buffers=[layers,blocks,soft,plate]
 function resize(w,h){
  layers.setSize(Math.ceil(w/2),Math.ceil(h/2))
  soft.setSize(Math.ceil(w/2),Math.ceil(h/2))
  blocks.setSize(Math.ceil(w/16),Math.ceil(h/16))
  plate.setSize(w,h)
  uniforms.limit.value=Math.min(12.5,Math.max(3.5,h*.00724))
 }
 resize(w,h)
 function render(renderer,tex,camera,options){
  const {subject,aperture,iris,zone}=camera.userData
  const fstop=options.fstop??iris??1.16
  if(!(subject>.025)||aperture!=null||fstop<=0)return tex
  // Same film gate as Three's perspective camera. Cinematic shots may
  // place a single focal plane. In a fight keep a wider volume in focus.
  const focal=.001*camera.getFocalLength(),height=.001*camera.getFilmHeight()
  const stretch=options.focusZone??zone??.94
  const clear=Math.min(.72,subject*.213)*stretch
  const front=Math.max(.104,subject-clear*1.38),rear=subject+.95*clear
  const scale=plate.height*focal*focal/(4*fstop*height)
  const at=z=>scale/Math.max(.019,z-focal)
  uniforms.iris.value.set(at(front),at(rear),front,rear)
  uniforms.diagnostic.value=options.showFocus??0
  uniforms.fastPupil.value=options.fastLens?1:0
  uniforms.imageTex.value=tex
  const previous=renderer.getRenderTarget()
  try{
   buffers.forEach((target,i)=>{
    quad.material=pipeline[i]
    renderer.setRenderTarget(target)
    renderer.render(scene,eye)
   })
  }finally{renderer.setRenderTarget(previous)}
  return plate.texture
 }
 return {render,resize,prewarm(renderer){
  for(const mat of pipeline){quad.material=mat;renderer.compile(scene,eye)}
 },dispose(){
  for(const r of [...buffers,...pipeline,quad.geometry])r.dispose()
 }}
}
