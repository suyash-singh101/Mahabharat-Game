// Centimetre-scale ejecta run on elapsed time, even while a blow holds
// the actors still. Each event owns a repeatable set of trajectories. The
// renderer can visit an arbitrary time and move to another side of the arc
// without integrating any new particles.
import * as T from 'three'
const V=(...p)=>new T.Vector3(...p)
const {exp,min,max,sqrt,sin,cos,PI}=Math
const {clamp,smoothstep}=T.MathUtils
const up=V(0,1,0),g=9.81

// A shutter-integrated line with a hot central image and a much fainter
// skirt. Extrude in the current pupil's raster, including the mirrored
// camera, so a side-on streak becomes a small point when seen end-on.
const vert=/* glsl */`
 attribute vec3 start,end;
 attribute vec4 energy;
 uniform vec2 pixels;
 varying vec2 samplePoint;
 varying vec3 colour;
 varying vec2 stroke;
 void main(){
   vec4 t=projectionMatrix*viewMatrix*vec4(start,1.);
   vec4 h=projectionMatrix*viewMatrix*vec4(end,1.);
   vec2 d=.5*pixels*(h.xy/max(h.w,.02)-t.xy/max(t.w,.02));
   float size=length(d);
   d=size>.001?d/size:vec2(1.,0.);
   float sigma=energy.a*.5*pixels.y*projectionMatrix[1][1]/max(.04,.5*(h.w+t.w));
   float radius=sqrt(.208+sigma*sigma);
   float w=radius*5.;
   vec4 p=mix(t,h,position.x);
   vec2 box=vec2((2.*position.x-1.)*w,position.y*w);
   vec2 offset=d*box.x+vec2(-d.y,d.x)*box.y;
   p.xy+=2.*p.w*offset/pixels;
   gl_Position=p;
   samplePoint=box+vec2(size*position.x,0.);
   stroke=vec2(size,radius);
   float throughput=min(1.81,sigma/max(radius,.0001)*1.37);
   colour=energy.rgb*throughput*(.68+.52/(1.+size*.28));
 }`
const frag=/* glsl */`
 varying vec2 samplePoint;
 varying vec3 colour;
 varying vec2 stroke;
 void main(){
   float t=clamp(samplePoint.x/max(.001,stroke.x),0.,1.);
   float edge=samplePoint.x-stroke.x*t;
   float v=samplePoint.y;
   float side=mix(.151,1.,smoothstep(.0,1.,t));
   float d2=(edge*edge+v*v)/(stroke.y*stroke.y*side);
   float w=exp(-.5*d2)+.073*exp(-.085*d2);
   float core=mix(.068,1.18,smoothstep(0.,.95,t));
   core=mix(1.,core,smoothstep(.62,2.,stroke.x));
   vec3 tail=mix(vec3(.73,.27,.07),vec3(1.),.23+.77*t);
   gl_FragColor=vec4(colour*tail*w*core,0.);
 }`

// The visible temperature of the incandescent cores is stylized for daylight.
// Interpolate linear light based on a black body over the iron-to-orange range.
const planck=(lambda,T)=>1/(lambda**5*(exp(14388/(T*lambda))-1))
const palette=Array.from({length:161},(_,i)=>{
 const K=970+17*i,r=planck(.65,K)
 return [1,.855*planck(.551,K)/r,.747*planck(.465,K)/r]
})
const pt=V(),vel=V(),head=V(),tail=V()
function position(p,t,out){
 const k=p.drag,F=(1-exp(-k*t))/k
 out.copy(p.start).addScaledVector(p.v,F)
 out.y-=g*(t-F)/k
 return out
}
function speed(p,t){
 const k=p.drag,drag=exp(-k*t)
 vel.copy(p.v).multiplyScalar(drag)
 vel.y-=g*(1-drag)/k
 return vel
}
function make(event,profile,soil){
 const hit=event.hit??{}
 const {point,kind}=event
 const parry=kind==='parry',solar=kind==='solar'
 const hard=sqrt(clamp(hit.steel??1,0,1))
 const incoming=(hit.velocity||event.direction).clone()
 const speedIn=clamp(incoming.length(),3,26)
 incoming.normalize()
 const n=(hit.plane??incoming.clone().negate()).clone().normalize()
 if(n.dot(incoming)>0)n.negate()
 const friction=V().copy(incoming).addScaledVector(n,-incoming.dot(n))
 if(friction.lengthSq()<.04)friction.crossVectors(up,n)
 if(friction.lengthSq()<.0001)friction.set(0,0,1)
 friction.normalize()
 const binormal=n.clone().cross(friction).normalize()
 const power=event.power??1
 const density=(parry?1.11:hit.ram?.63:1.01)*power*(.108+.94*hard)
 const count=Math.round(profile.sparks*1.84*density)
 const pool=[]
 let seed=(event.time*44314+9751+23*point.x)|0
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const deviate=()=>random()+random()+random()-1.5
 const refuse=(p,depth)=>{
   let life=p.age
   if(position(p,life,pt).y<.102){
     let lo=0,hi=life
     if(pt.y<soil(pt.x,pt.z)){
       for(let j=0;j<8;j++){
         const t=(hi+lo)*.5
         position(p,t,pt)
         if(pt.y<soil(pt.x,pt.z)+.0007)hi=t
         else lo=t
       }
       life=p.age=lo
       if(depth===0&&life>.021&&p.size>.00078){
         const v=speed(p,life).clone()
         v.y=Math.abs(v.y)*(.18+.26*random())
         v.x*=.73;v.z*=.73
         const start=position(p,life,pt).clone()
         start.y=soil(start.x,start.z)+.0011
         refuse({...p,v,start,time:p.time+life,age:.043+.121*random(),
            scale:p.scale*.54,heat:p.heat*.75},1)
       }
     }
   }
   if(life>.001)pool.push(p)
 }
 for(let i=0;i<count;i++){
   const big=random()>.78
   const mass=big?.69+.39*random():.07+.63*random()**1.8
   const fly=random(),cut=parry?.2:.31
   const split=big&&fly<.226
   const time=fly<.77?-.003-.009*random():.063*random()**2
   const cone=parry?.886:.532
   const azimuth=(random()-.5)*2*PI
   let v=V()
   if(random()<(parry?.55:.418)){
     v.addScaledVector(friction,cos(azimuth))
      .addScaledVector(binormal,sin(azimuth)).addScaledVector(n,.093+.98*random()**2)
   }else{
     const wake=random()>(parry?.59:.815)?-1:1
     v.addScaledVector(friction,wake*(.6+.63*random()))
      .addScaledVector(binormal,cone*deviate())
      .addScaledVector(n,cut+random()**2*1.27)
   }
   const strength=(.79+.03*speedIn)*sqrt(power)*profile.speed
   v.setLength((.22+.976*random())*strength)
   const start=point.clone().addScaledVector(n,.004+random()*.004)
      .addScaledVector(binormal,.014*deviate()).addScaledVector(friction,.031*deviate())
   const age=split?.065+.115*random():.056+mass*(.17+.31*random())
   const p={v,start,time,age,size:.000184+.000817*mass**1.52,drag:1.51+1.49/(mass+.113),
     heat:(solar?3260:parry?2510:2160)+421*deviate(),scale:(.41+1.01*mass)*(.54+random()),
     shutter:.0025+.0095*random()**1.43,split}
   refuse(p,0)
   if(split&&p.age===age){
     const center=position(p,age,pt).clone(),travel=speed(p,age).clone()
     const n=Math.round(3+5*random())
     for(let j=0;j<n;j++){
       const v=V(deviate(),deviate(),deviate()).setLength(.64+2.71*random()).addScaledVector(travel,.594)
       refuse({...p,start:center,time:time+age,v,age:.027+.076*random(),scale:p.scale*.49,
         size:p.size*.57,heat:p.heat*.94,drag:7.8,split:false},1)
     }
   }
 }
 return {pool,n,friction,hard}
}

export function cinders(root,soil){
 const cache=new WeakMap()
 const count=1096
 const geometry=new T.InstancedBufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,0,1,0,1,-1,0,1,1,0],3))
 geometry.setIndex([0,2,1,2,3,1])
 function channel(name,n){
   const attr=new T.InstancedBufferAttribute(new Float32Array(n*count),n)
   geometry.setAttribute(name,attr.setUsage(T.DynamicDrawUsage))
   return attr
 }
 const start=channel('start',3),end=channel('end',3),energy=channel('energy',4)
 const uniforms={pixels:{value:new T.Vector2()}}
 const material=new T.ShaderMaterial({
   vertexShader:vert,fragmentShader:frag,uniforms,
   transparent:true,depthWrite:false,blending:T.CustomBlending,
   blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
   side:T.DoubleSide,forceSinglePass:true
 })
 const spray=new T.Mesh(geometry,material)
 spray.renderOrder=43
 spray.frustumCulled=spray.visible=false
 spray.name='Carbon steel • cinders'
 const vp=new T.Vector4()
 spray.onBeforeRender=renderer=>{
   renderer.getCurrentViewport(vp)
   uniforms.pixels.value.set(vp.z,vp.w)
 }
 root.add(spray)
 let index=0
 function segment(a,b,w,r,g,b0){
   if(index>=count)return
   start.setXYZ(index,a.x,a.y,a.z)
   end.setXYZ(index,b.x,b.y,b.z)
   energy.setXYZW(index,1.42*r,1.4*g,1.28*b0,1.49*w)
   index++
 }
 function sample(event,profile,elapsed){
   let arc=cache.get(event)
   if(!arc){arc=make(event,profile,soil);cache.set(event,arc)}
   const {pool}=arc
   for(const p of pool){
     const t=elapsed-p.time
     if(t<0||t>=p.age)continue
     const age=t/p.age
     const flame=p.split?1-smoothstep(age,.51,1):1-age
     const split=p.split?smoothstep(age,.79,1):0
     const K=p.heat*(.56+.44*flame)+690*split
     const col=palette[clamp(Math.round((K-970)/17),0,160)]
     const gain=(.378+.622*flame)*p.scale*(8.3+split*12.5)*min(1,age*36+.27)
     const fade=min(1,(1-age)*3.7+split*.38)
     position(p,t,head)
     position(p,max(0,t-p.shutter),tail)
     segment(tail,head,p.size*fade,gain*col[0],gain*col[1],gain*col[2])
   }
   return arc
 }
 function flush(){
   geometry.instanceCount=index
   spray.visible=index>0
   if(index)for(const a of [start,end,energy]){
     a.clearUpdateRanges()
     a.addUpdateRange(0,index*a.itemSize)
     a.needsUpdate=true
   }
   index=0
 }
 return {sample,flush}
}
