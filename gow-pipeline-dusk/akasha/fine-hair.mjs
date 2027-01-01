import * as T from 'three'
import {groomTable,steps} from './groom-table.mjs'
const {floor,min,max,sqrt,pow}=Math
const {smoothstep}=T.MathUtils

// A strand reuses one of the actor's curves. Store only the guide number,
// the point across its width, a seed and the order at which it fades in.
// Every prefix covers the entire head rather than one anatomical region.
const layers=36
function ribbons(bands){
 const g=new T.InstancedBufferGeometry()
 const v=[],index=[],list=[]
 for(let j=0;j<=steps;j++){
  v.push(-1,j,0,1,j,0)
  if(j){
   const k=2*j
   index.push(k-2,k-1,k,k,k-1,k+1)
  }
 }
 let state=0xaab6984f
 const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 for(const {id,length,cover}of bands){
   const count=max(4,min(layers,floor(layers*sqrt(min(1,length*6.))*pow(cover/.0102,.55)+rand())))
   const start=rand(),side=rand()-.5
   for(let j=0;j<count;j++){
    const x=(start+.618033989*j)%1
    const u=min(1.26,max(-1.26,(x-.5)*1.848+.22*side))
    list.push([id,u,rand(),(j+rand())/count])
   }
 }
 list.sort((a,b)=>a[3]-b[3])
 g.setAttribute('fibre',new T.InstancedBufferAttribute(new Float32Array(list.flat()),4))
 g.setAttribute('position',new T.Float32BufferAttribute(v,3))
 g.setIndex(index)
 g.boundingSphere=new T.Sphere(new T.Vector3(0,1.676,-.012),.225)
 return g
}

const vertex=/* glsl */`
 uniform sampler2D guides;
 uniform vec2 comb;
 uniform vec3 lightDir,lightEnergy;
 uniform vec3 window;
 uniform vec3 detail;
 uniform vec4 response;
 attribute vec4 fibre;
 varying vec4 warm;
 varying float side;
 // The two lobes are offset with respect to the diameter, with narrow
 // primary reflection and a broader, pigmented internal path.
 vec3 scatter(vec3 l,vec3 v,vec3 a,float tilt,float glaze,float density){
   float along=dot(l,a),exitAngle=dot(v,a);
   float transverse=sqrt(max(.002,1.-along*along));
   float across=sqrt(max(.002,1.-exitAngle*exitAngle));
   float phi=clamp((dot(l,v)-along*exitAngle)/(transverse*across),-1.,1.);
   float ca=sqrt(.5+.5*phi);
   float delta=sqrt(max(.001,.5+.5*(along*exitAngle+across*transverse)));
   float h=.5*(along+exitAngle)/max(.43,delta);
   float primary=h+tilt;
   float secondary=h-1.8*tilt;
   float R=exp(-primary*primary*127.)*(.18+.82*ca);
   float TRT=exp(-secondary*secondary*38.)*(.20+.8*ca*ca*ca);
   float TT=exp(-15.*secondary*secondary-6.2*(phi+1.));
   float fresnel=.049+.951*pow(1.-min(1.,ca*delta),5.);
   vec3 strength=vec3(.33*fresnel*R*glaze)*response.z;
   strength+=vec3(.031,.016,.009)*TRT;
   strength+=vec3(.191,.108,.059)*TT*density*response.w;
   return strength*transverse;
 }
 void main(){
   int row=int(fibre.x),column=6*int(position.y);
   vec4 centre=texelFetch(guides,ivec2(column,row),0);
   vec4 edge=texelFetch(guides,ivec2(column+1,row),0);
   vec4 pole=texelFetch(guides,ivec2(column+2,row),0);
   vec4 breeze=texelFetch(guides,ivec2(column+3,row),0);
   vec4 lift=texelFetch(guides,ivec2(column+4,row),0);
   vec4 path=texelFetch(guides,ivec2(column+5,row),0);
   float t=position.y/${steps}.;
   float seed=fibre.z;
   float phase=seed*53.91;
   vec2 detailPhase=vec2(17.3,11.2)*t+vec2(phase,phase*1.791);
   vec2 textureFlow=sin(detailPhase);
   float run=smoothstep(.0,.21,t);
   float freeEnd=t*t*smoothstep(.73,.996,seed);
   float gate=.52+.48*sin(phase*31.);
   vec3 tangent=vec3(edge.w,pole.w,breeze.w);
   float drift=seed*seed;
   float span=max(.0007,centre.w);
   vec3 toEdge=edge.xyz/span;
   float height=(.00087+.0022*gate+.00124*textureFlow.x);
   float part=fibre.y+.077*textureFlow.y+.094*t*sin(phase*4.);
   float dome=max(.0,1.-.72*part*part);
   height+=centre.w*dome*(.10+.12*drift)+.0048*freeEnd;
   vec3 p=centre.xyz+edge.xyz*part+run*height*pole.xyz;
   p+=toEdge*freeEnd*(.0035+.0027*sin(phase+6.*t));
   p+=breeze.xyz*comb.x+lift.xyz*comb.y;
   vec3 axis=normalize(tangent+run*(.072*pole.xyz*cos(detailPhase.x)+.043*toEdge*cos(detailPhase.y)));
   vec4 mv=modelViewMatrix*vec4(p+vec3(0.,1.676,-.012),1.);
   vec3 V=normalize(-mv.xyz);
   vec3 A=normalize(mat3(modelViewMatrix)*axis);
   vec3 L=mat3(viewMatrix)*lightDir;
   vec3 aperture=mat3(viewMatrix)*window;
   vec3 open=mat3(modelMatrix)*path.xyz;
   float intensity=min(1.,path.w*1.74+.065+.41*height/.009);
   float sun=clamp(intensity*.37+.826*dot(open,lightDir),.0,1.);
   float soft=clamp(.46*intensity+.62*dot(open,window),.035,1.);
   float tilt=.038+.051*seed+.014*textureFlow.x;
   vec3 body=vec3(.0124,.0069,.0043)*(.53+.47*drift+.3*gate)*(.26+.81*intensity);
   vec3 glint=scatter(L,V,A,tilt,.6+.6*gate,.34+.56*gate);
   vec3 sky=scatter(aperture,V,A,tilt,.64+.83*gate,.074);
   body+=glint*lightEnergy*sun*sun;
   body+=sky*vec3(1.23,1.468,1.86)*soft;
   float h=dot(A,normalize(V+aperture))+.06+.12*textureFlow.x;
   float cool=.33+.67*exp(-h*h*21.);
   body+=vec3(.012,.016,.023)*cool*(.19+soft)*(.46+gate);
   float width=(.000056+.000035*gate)*(.9+.21*seed);
   width*=mix(1.,.067,smoothstep(.62+.21*seed,1.,t));
   float pixel=max(.0000001,-2.*mv.z/(detail.x*projectionMatrix[1][1]));
   float physical=width*length(modelMatrix[0].xyz)*response.y;
   float hw=max(physical,pixel*.704);
   float opacity=detail.z*(1.-smoothstep(.77*detail.y,detail.y,fibre.w));
   warm=vec4(body,min(1.,response.x*opacity*physical/hw));
   side=position.x;
   vec3 screen=cross(A,V);
   mv.xyz+=screen*(hw*position.x*inversesqrt(max(.00001,dot(screen,screen))));
   gl_Position=projectionMatrix*mv;
 }`
const fragment=/* glsl */`
 varying vec4 warm;
 varying float side;
 void main(){
   float box=1.-smoothstep(.34,1.,abs(side));
   gl_FragColor=vec4(warm.rgb,min(1.,warm.a*box*1.46));
 }`

export async function fineHair(sources,crown,bridge,resources){
 const {count,width,data,bands}=await groomTable(sources)
 const table=new T.DataTexture(data,width,count,T.RGBAFormat,T.HalfFloatType)
 table.needsUpdate=true
 resources.textures.add(table)
 const geo=ribbons(bands),n=geo.attributes.fibre.count
 const response=new T.Vector4(1.17,1.06,1.14,.815)
 const uniforms={
   guides:{value:table},response:{value:response},detail:{value:new T.Vector3()},
   comb:{value:new T.Vector2()},lightDir:bridge.sharedUniforms.uSunDir,
   lightEnergy:{value:new T.Color()},window:{value:new T.Vector3(-.73,.62,.31).normalize()}
 }
 const mat=new T.ShaderMaterial({name:'Abhimanyu • fine hair',uniforms,vertexShader:vertex,fragmentShader:fragment,
   transparent:true,forceSinglePass:true,side:T.DoubleSide,depthWrite:false})
 mat.userData.strands=response
 const mesh=new T.Mesh(geo,mat)
 mesh.name=mat.name
 mesh.userData.portraitPiece='filaments'
 mesh.renderOrder=1
 const point=new T.Vector3()
 mesh.onBeforeRender=(r,s,c)=>{
   const target=r.getRenderTarget(),height=target?.height??r.domElement.height
   point.copy(geo.boundingSphere.center).applyMatrix4(mesh.matrixWorld).applyMatrix4(c.matrixWorldInverse)
   const scale=mesh.matrixWorld.getMaxScaleOnAxis(),focal=Math.abs(c.projectionMatrix.elements[5])
   const projected=.224*scale*height*focal/(2*max(.05,-point.z))
   const amount=.17*smoothstep(projected,29,172)+.83*smoothstep(projected,134,680)
   const h=crown.morphTargetInfluences,keys=crown.morphTargetDictionary
   uniforms.comb.value.set(h[keys.Breeze],h[keys.Lift])
   uniforms.lightEnergy.value.copy(bridge.sunLight.color).multiplyScalar(bridge.sunLight.intensity)
   uniforms.detail.value.set(height,max(.001,amount),min(2.65,1./sqrt(.024+amount)))
   geo.instanceCount=response.x>0?min(n,Math.ceil(n*amount)):0
 }
 crown.parent.add(mesh)
 resources.remember(mat)
}
