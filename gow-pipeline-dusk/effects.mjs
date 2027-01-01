import * as T from 'three'
import {cinders} from './akasha/cinders.mjs'
import {broadhead,arrowFinish} from './akasha/shara.mjs'
const {min,max,sin,cos,exp,PI,floor}=Math
const V=(...v)=>new T.Vector3(...v)
const {clamp,smoothstep}=T.MathUtils
export function arrow(){
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.61,side:T.DoubleSide})
 arrowFinish(paint)
 const obj=new T.Mesh(broadhead(),paint)
 obj.castShadow=obj.receiveShadow=true
 obj.name='Reed arrow'
 return obj
}

// Two fixed-size draws. All contacts share a single short-lived physical light.
// Keep the bright steel in linear HDR so the scene's own bloom catches the cores.
function stream(root,capacity,earth,atlas=null){
 const geometry=new T.BufferGeometry()
 const attribute=(key,size)=>{
   const a=new T.BufferAttribute(new Float32Array(capacity*4*size),size).setUsage(T.DynamicDrawUsage)
   geometry.setAttribute(key,a)
   return a
 }
 const pos=attribute('position',3),rgba=attribute('aColor',4),shape=attribute('aShape',1)
 const uv=[],indices=[]
 for(let i=0;i<capacity;i++){
   uv.push(0,0,0,1,1,0,1,1)
   const b=i*4
   indices.push(b,b+1,b+2,b+2,b+1,b+3)
 }
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geometry.setIndex(indices)
 const material=new T.ShaderMaterial({
   transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
   // The alpha channel encodes the surface under this translucent layer.
   blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,
   blendDst:earth?T.OneMinusSrcAlphaFactor:T.OneFactor,
   blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
   uniforms:atlas?{dustMap:{value:atlas}}:{},
   defines:earth?{EARTH:1,...(atlas?{WISPS:1}:{})}:{},
   vertexShader:`
    attribute vec4 aColor;
    attribute float aShape;
    varying vec4 tint;
    varying vec2 st;
    varying float shape;
    varying float altitude;
    void main(){
      altitude=position.y;
      tint=aColor;
      shape=aShape;
      st=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
   fragmentShader:`
    varying vec4 tint;
    varying vec2 st;
    varying float shape;
    varying float altitude;
    #ifdef WISPS
      uniform sampler2D dustMap;
      float wisp(float frame){
        vec2 tile=vec2(mod(frame,4.),7.-floor(frame*.25));
        return texture2D(dustMap,(tile+st*.98+.01)*vec2(.25,.125)).r;
      }
    #endif
    void main(){
      vec2 q=st*2.-1.;
      vec3 color=tint.rgb;
      float a;
      #ifdef EARTH
        if(shape<-.5){
          // Angular flecks of clay with a sunlit edge.
          a=1.-smoothstep(.86,1.,abs(q.x+.31*q.y)+.65*abs(q.y));
          color*=.62+.9*smoothstep(-.3,.35,q.y);
        }else{
          #ifdef WISPS
            float frame=floor(shape);
            a=mix(wisp(frame),wisp(min(31.,frame+1.)),fract(shape));
          #else
            a=pow(max(0.,1.-dot(q,q)),2.);
          #endif
          a*=smoothstep(.002,.089,altitude)*(1.-smoothstep(.62,1.,dot(q,q)));
          color*=mix(vec3(.48,.52,.59),vec3(1.),smoothstep(.02,.29,altitude));
        }
      #else
        if(shape<.5){
          // Hot, fine core and a short, tapering copper tail.
          float edge=q.y*q.y;
          a=(exp(-edge*10.)+.15*exp(-edge*3.))*(1.-smoothstep(.8,1.,st.x));
          color*=mix(vec3(.86,.34,.09),vec3(1.),st.x);
        }else if(shape<1.5){
          float r2=dot(q,q);
          a=exp(-r2*39.)+.092*exp(-r2*5.);
        }else{
          // A faint integrated glint, with no illuminated plane or hard end.
          float s=st.y;
          float width=max(.009,.31*fwidth(s));
          float line=exp(-pow(abs(s-.959)/width,2.))*.012/width;
          float air=sin(3.14159*s)*(.016+.083*s*s);
          a=(air+.52*line)*smoothstep(.13,.78,s)*(1.-smoothstep(.976,1.,s));
        }
      #endif
      gl_FragColor=vec4(color,tint.a*a);
    }`
 })
 const mesh=new T.Mesh(geometry,material)
 mesh.frustumCulled=false
 mesh.name=earth?'Loess':'Hot metal'
 mesh.renderOrder=earth?41:42
 root.add(mesh)
 let k=0
 function quad(a,b,c,d,r,g,bl,style,alpha,endAlpha=alpha){
   if(k>=capacity*4)return
   pos.setXYZ(k,a.x,a.y,a.z);pos.setXYZ(k+1,b.x,b.y,b.z)
   pos.setXYZ(k+2,c.x,c.y,c.z);pos.setXYZ(k+3,d.x,d.y,d.z)
   for(let j=0;j<4;j++){
     rgba.setXYZW(k+j,r,g,bl,j<2?alpha:endAlpha)
     shape.setX(k+j,style)
   }
   k+=4
 }
 const p0=V(),p1=V(),p2=V(),p3=V()
 function card(p,right,up,w,h,r,g,b,style,alpha){
   p0.copy(p).addScaledVector(right,-w).addScaledVector(up,-h)
   p1.copy(p0).addScaledVector(up,h*2)
   p2.copy(p0).addScaledVector(right,w*2)
   p3.copy(p2).addScaledVector(up,h*2)
   quad(p0,p1,p2,p3,r,g,b,style,alpha)
 }
 function end(){
   mesh.visible=k>0
   geometry.setDrawRange(0,k*1.5)
   if(k)for(const attr of [pos,rgba,shape]){
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,k*attr.itemSize)
     attr.needsUpdate=true
   }
   k=0
 }
 return {quad,card,end,get full(){return k>=capacity*4}}
}

// Spark count, ejection speed, flash energy and ground displacement.
const profiles={
 parry:{sparks:78,speed:7.3,flash:4.2},block:{sparks:30,speed:5,flash:1.7},
 arrow:{sparks:32,speed:5.8,flash:2.3},hurt:{sparks:14,speed:3.6,flash:.84},
 slash:{sparks:46,speed:6.3,flash:2.6},heavy:{sparks:68,speed:7.4,flash:3.9},
 finish:{sparks:98,speed:8.3,flash:5,dust:1.16},
 solar:{sparks:104,speed:8.8,flash:5.4,dust:.89},
 slam:{sparks:32,speed:5.8,flash:2.7,dust:1.68},
 step:{dust:.59},dodge:{dust:.97},arrowSoil:{dust:.64}
}
const yAxis=V(0,1,0)
const forward=V(1,0,0),back=V(-1,0,0),march=V(0,0,1)

export function createEffects(root,{contacts=[],ribbon=[],arrows=[],soil,elephantZ}){
 // The landscape already loaded the 4x8 ground-wisp atlas. Standalone rig
 // previews have no landscape and use the same particles with a soft mask.
 const atlas=root.getObjectByName('Dust off the flanks')?.material?.uniforms?.haze?.value
 const dust=stream(root,192,true,atlas),light=stream(root,320,false)
 const metal=cinders(root,soil)
 const impact=new T.PointLight(0xffb154,0,1.85,2)
 root.add(impact)
 for(const a of arrows){a.mesh=arrow();root.add(a.mesh)}
 let seed=52788
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const motes=Array.from({length:128},()=>{
   const angle=rand()*2*PI
   return {x:cos(angle),z:sin(angle),u:rand(),v:rand(),w:rand(),r:rand(),s:rand()}
 })
 const right=V(),up=V(),facing=V(),view=V(),velocity=V(),head=V(),tail=V(),width=V()
 const a=V(),b=V(),c=V(),d=V(),origin=V(),turn=new T.Quaternion()
 function begin(camera){
   right.set(1,0,0).applyQuaternion(camera.quaternion)
   up.set(0,1,0).applyQuaternion(camera.quaternion)
   impact.intensity=0
 }
 function collision(event,age,profile,power,offset,camera){
   const {point,kind,hit}=event
   const {n,friction,hard}=metal.sample(event,profile,age)
   const deflect=kind==='parry'
   const strength=power*(.14+.86*hard)
   const glare=strength*exp(-age*(deflect?27:36))
   const energy=profile.flash*glare*(deflect?.556:.589)
   // The flash follows the first few millimetres of the scrape, while
   // ejected particles keep the velocity they had on leaving the blade.
   origin.copy(point)
   if(hit.where)origin.lerp(hit.where,smoothstep(age,0,.019))
   if(energy>impact.intensity){
     impact.position.copy(origin).addScaledVector(n,.036)
     impact.color.setHex(deflect?0xffe1b8:0xffbb78)
     impact.intensity=energy
   }
   if(age<.123){
     const radius=(.084+.012*profile.flash)*power
     view.subVectors(camera.position,origin).normalize()
     origin.addScaledVector(view,.016)
     light.card(origin,right,up,radius,radius,9,deflect?6.3:3.54,deflect?2.4:1.04,1,glare)
     light.card(origin,right,up,radius*2.56,radius*.157,6.4,deflect?5.2:2.9,1.06,1,.47*glare)
   }
   // A softer, slower spray of matter pulled away from the upholstery.
   const flight=1-exp(-age*5.68)
   const count=kind==='finish'?20:12
   for(let i=0;i<count&&!dust.full;i++){
     const m=motes[(i+offset)%128],progress=age/(.338+.424*m.r)
     if(progress>1)continue
     const alpha=(.103+.135*(1-hard))*smoothstep(age,0,.062)*(1-progress)**1.59
     origin.copy(point).addScaledVector(friction,(.06+.33*m.v)*flight)
        .addScaledVector(n,(.031+.229*m.w)*flight)
     origin.y+=flight*m.x*.23+.23*age
     origin.x+=(.214+.37*m.z)*flight
     const r=(.037+.374*flight)*(.47+.87*m.u)
     dust.card(origin,right,up,r,r*.8,.381,.254,.160,progress*25+m.x+4,alpha)
   }
 }
 function burst(point,age,kind,profile,power,offset,camera){
   const parry=kind==='parry',ground=kind==='slam',hurt=kind==='hurt'
   const glow=exp(-age*32)*power
   const energy=profile.flash*glow
   view.subVectors(camera.position,point).normalize()
   if(energy>impact.intensity){
     impact.position.copy(point).addScaledVector(view,.048)
     impact.color.setHex(hurt?0xff5120:parry?0xffd58e:0xffa953)
     impact.intensity=energy
   }
   if(age<.145){
     origin.copy(point).addScaledVector(view,.026)
     const size=(.105+.021*profile.flash)*power
     light.card(origin,right,up,size,size,8,parry?5:2.6,hurt?.06:.76,1,glow)
     light.card(origin,right,up,size*2.3,size*.16,6.1,parry?4.3:2,.5,1,glow*.52)
   }
   const count=min(120,Math.round(profile.sparks*power))
   const floorY=soil(point.x,point.z)+.009
   for(let i=0;i<count&&!light.full;i++){
     const {x,z,u,v,w,r,s}=motes[(i+offset)%128]
     // The first shower is already moving at contact. Secondary chips
     // release a few frames later and cool from white gold to copper.
     const t=age+(i%3===0?-.066*r:.008+.015*r)
     const life=.092+.37*w*w
     if(t<0||t>=life)continue
     const speed=(.25+.84*s)*profile.speed*Math.sqrt(power)
     const bias=parry||kind==='block'||kind==='arrow'?-.69:ground?0:-.21
     velocity.set(x,ground?.21+1.05*v:v*1.85-(parry?.56:.97),z)
       .addScaledVector(facing,bias).normalize().multiplyScalar(speed)
     const drag=exp(-t*3.6)
     head.copy(point).addScaledVector(velocity,(1-drag)/3.6)
     head.y+=(ground?.034:0)-4.905*t*t
     if(head.y<floorY)continue
     const shutter=min(t,.007+.021*u)
     tail.copy(head).addScaledVector(velocity,-shutter*drag)
     tail.y+=9.81*t*shutter
     const remain=1-t/life
     width.subVectors(head,tail).cross(view).normalize().multiplyScalar((.0037+.0063*w)*(.48+.52*remain))
     a.copy(tail).addScaledVector(width,-.34);b.copy(tail).addScaledVector(width,.34)
     c.copy(head).sub(width);d.copy(head).add(width)
     const alpha=(.54+.45*u)*remain
     light.quad(a,b,c,d,8.3,(hurt?.86:2.72+v)*remain,(parry?1.47:.54)*remain**3,0,.09*alpha,alpha)
   }
 }
 // A short ballistic spray in front of a slower, wind-borne cloud. Project
 // both back onto the terrain, even if the event came from a chest-high blow.
 function earth(x,z,age,power,offset,radial=false){
   const floorY=soil(x,z)
   const count=radial?24:Math.ceil(5+power*4)
   for(let i=0;i<count&&!dust.full;i++){
     const m=motes[(offset+i)%128]
     const t=age-m.u*.104
     const life=.69+.47*m.v
     if(t<0||t>=life)continue
     const progress=t/life,travel=(1-exp(-3.9*t))*power
     const reach=travel*(radial?.33+.51*m.r:.14+.25*m.r)
     const drift=radial?0:-travel*m.w*.55
     const size=(.087+.56*Math.sqrt(t))*(.56+.56*m.w)*power
     const alpha=.36*(1-progress)**1.42*smoothstep(t,0,.063)
     origin.set(x+reach*m.x+facing.x*drift+.22*t,floorY+power*(.023+.13*t*m.s),z+reach*m.z+facing.z*drift)
     dust.card(origin,right,up,size,size*(.59+.33*m.u),.64,.39,.206,progress*27+3*m.r,alpha)
   }
   const chips=radial?36:Math.ceil(8*power)
   for(let i=0;i<chips&&!dust.full;i++){
     const m=motes[(offset+41+i)%128],t=age-.052*m.w
     if(t<0)continue
     const lift=(.39+1.46*m.r)*Math.sqrt(power)
     const duration=2*lift/9.81,settled=t-duration
     if(settled>.063)continue
     const distance=(.26+1.87*m.v)*power*min(t,duration)
     const lean=radial?0:-.59
     origin.set(x+distance*(m.x+lean*facing.x),0,z+distance*(m.z+lean*facing.z))
     const radius=(.004+.014*m.s)*Math.sqrt(power)
     origin.y=soil(origin.x,origin.z)+radius*.6+max(0,t*(lift-4.905*t))
     const angle=t*24+m.u*6.28
     a.copy(right).multiplyScalar(cos(angle)).addScaledVector(up,sin(angle))
     b.copy(up).multiplyScalar(cos(angle)).addScaledVector(right,-sin(angle))
     const reflect=.055+.28*m.u
     dust.card(origin,a,b,radius,radius*.66,reflect,reflect*.46,reflect*.19,-1,1-smoothstep(settled,0,.06))
   }
 }
 function emit(event,clock,camera){
   const {time,point,kind,direction}=event,age=clock-time
   const profile=profiles[kind]
   if(age<0||age>1.27||!profile)return
   const power=clamp(event.power??1,.25,1.85)
   const offset=floor(time*963)&127
   facing.copy(direction??forward).normalize()
   if(event.hit&&profile.sparks&&age<.81)collision(event,age,profile,power,offset,camera)
   else if(profile.sparks&&age<.48&&!light.full)burst(point,age,kind,profile,power,offset,camera)
   if(profile.dust&&!dust.full)earth(point.x,point.z,age,profile.dust*power,offset,kind==='slam'||kind==='finish')
 }

 // A shared edge strip for the film's sampled blade and the live hand sockets.
 // Both ends stay in world space while older samples fade behind the swing.
 const sample=()=>({base:V(),tip:V(),time:0,power:1,solar:false})
 function strip(newer,older,time){
   const dt=newer.time-older.time
   if(dt<=0||dt>.109)return
   const speed=newer.tip.distanceTo(older.tip)/dt
   const alpha=smoothstep(speed,2.68,8.27)*.77
   if(!alpha)return
   const fade=s=>max(0,1-(time-s.time)/(s.solar?.152:.074))**2*s.power*alpha
   a.copy(newer.base).lerp(newer.tip,.46)
   b.copy(older.base).lerp(older.tip,.46)
   if(newer.solar){
     // A second, finer line follows the honed edge. A warm core on the
     // measured steel keeps the arc legible as it stops during impact.
     light.quad(a,newer.tip,b,older.tip,3.8,1.29,.19,2,fade(newer),fade(older))
     c.copy(a).lerp(newer.tip,.82);d.copy(b).lerp(older.tip,.82)
     light.quad(a,c,b,d,3.9,2.67,.68,2,fade(newer)*.67,fade(older)*.67)
   }else light.quad(a,newer.tip,b,older.tip,1.02,.978,.828,2,fade(newer)*.55,fade(older)*.55)
 }
 const frames=[sample(),sample()]
 function filmTrail({t:at,keyframes},time){
   if(time<at-.19||time>at+.39)return
   const frame=(time-at)*120+30
   for(let k=0;k<=16;k++){
     const f=frame-k,i=floor(f)
     if(i<0||i+1>=keyframes.length)break
     const p=frames[k%2]
     p.base.copy(keyframes[i][0]).lerp(keyframes[i+1][0],f-i)
     p.tip.copy(keyframes[i][1]).lerp(keyframes[i+1][1],f-i)
     p.time=time-k/120
     p.power=smoothstep(f,6,22)*(1-smoothstep(f,42,62))
     if(k)strip(frames[(k+1)%2],p,time)
   }
 }
 const history=Array.from({length:32},sample)
 const edgeVelocity=V()
 let next=0,length=0,last=-Infinity,tracking=false
 function liveTrail(time,blade){
   if(time<last){length=0;tracking=false}
   if(time!==last){
     if(blade){
       const previous=history[(next+31)%32]
       if(!tracking||time-last>.109||previous.serial!==blade.serial||
         (!blade.sweep?.length&&previous.base.distanceToSquared(blade.base)>.81))length=0
       const push=(p,stamp)=>{
         const s=history[next]
         s.base.copy(p.base);s.tip.copy(p.tip);s.time=stamp
         const prior=history[(next+31)%32]
         if(length&&stamp>prior.time)edgeVelocity.subVectors(p.tip,prior.tip).multiplyScalar(1/(stamp-prior.time))
         else edgeVelocity.set(0,0,0)
         // Fade the strip as the wrist decelerates. Use metres/second so
         // a 30 Hz display and a 120 Hz display see the same blade.
         s.power=blade.solar?clamp(blade.power??1,0,1.85):min(1.38,edgeVelocity.length()*.0733)
         s.solar=!!blade.solar
         s.serial=blade.serial
         next=(next+1)%32
         length=min(length+1,32)
       }
       if(length&&blade.sweep)for(const p of blade.sweep)push(p,last+(time-last)*p.u)
       push(blade,time)
     }
     tracking=!!blade
     last=time
   }
   if(blade?.solar){
     impact.position.copy(blade.tip).lerp(blade.base,.41)
     impact.color.setHex(0xffa13b)
     impact.intensity=1.42
     light.card(blade.tip,right,up,.18,.18,6,2.7,.64,1,.88)
     for(let j=0;j<15;j++){
       const m=motes[j],f=(time*3.7+m.r)%1
       origin.copy(blade.base).lerp(blade.tip,.36+.64*m.u)
       origin.addScaledVector(right,m.x*f*.18).addScaledVector(up,.16*f)
       light.card(origin,right,up,.026,.04,6.8,3.1,.55,1,1-f)
     }
   }
   for(let i=1;i<length;i++){
     const newer=history[(next+32-i)%32],older=history[(next+31-i)%32]
     if(time-newer.time>=(newer.solar?.152:.074))break
     strip(newer,older,time)
   }
 }
 const strikes=contacts.map(({t,point,block,arrow,kind},i)=>{
   const hilt=ribbon.find(r=>r.t===t)?.keyframes[30]?.[0]
   // Move the visible flash from the chest target to the shield along the steel.
   if(hilt&&!block)point=point.clone().lerp(hilt,i===5?.19:.34)
   const flight=arrows.find(a=>a.hit===t)
   const along=t<7?forward:back
   const direction=flight?V().subVectors(point,flight.from):block?V().copy(along).negate():along
   return {time:t,point,direction,kind:kind??(arrow?'arrow':block?'parry':i%4===2?'heavy':'slash')}
 })
 const kicks=[[.18,-1.71,.11,.55],[.74,-.98,-.16,.49],[2.18,-.39,.28,.84],[3.07,.17,.29,.65],[4.56,.28,.17,.67],[5.44,2.63,.15,1.44],[7.12,.29,.1,.71],[7.72,-1.4,.03,1.15],[8.09,-2.16,.24,.82],[10.6,-2.5,.08,.84],[11.44,-3.11,.05,.6],[13.89,-5.38,.08,1.4]]
 // Charge is a one-second gait. These are the four landing phases and pad
 // offsets from Elephant-A's baked Charge clip, in local metres.
 if(elephantZ)for(let cycle=4;cycle<=11;cycle++){
   for(const [phase,x,z] of [[.009,-.622,-.172],[.374,-.591,1.286],[.509,.622,-.568],[.874,.591,1.756]]){
     const t=cycle+phase
     kicks.push([t,.12+x,elephantZ(t)+z,1.49,march])
   }
 }
 function film(t,time,camera){
   begin(camera)
   length=0;tracking=false;last=-Infinity
   for(const event of strikes)emit(event,t,camera)
   for(const r of ribbon)filmTrail(r,t)
   for(const [start,x,z,power,direction] of kicks){
     const age=time-start
     if(age<0||age>1.27)continue
     facing.copy(direction??(start<7?forward:back))
     earth(x,z,age,power,floor(start*963)&127)
   }
   for(const {mesh,release,hit,from,to} of arrows){
    const d=hit-release,dt=t-release,b=t-hit
    mesh.visible=dt>=0&&b<1.52
    if(!mesh.visible)continue
    const v=velocity.subVectors(to,from).divideScalar(d)
    v.y+=4.905*d
    if(b<0){
      mesh.position.copy(from).addScaledVector(v,dt)
      mesh.position.y-=4.905*dt*dt
      v.y-=9.81*dt
      mesh.quaternion.setFromUnitVectors(yAxis,v.normalize())
    }else{
      const u=min(.54,b)
      mesh.position.copy(to).addScaledVector(v,-.126*u)
      mesh.position.x+=1.84*u
      mesh.position.y+=.41*u-5.9*u*u
      mesh.position.y=max(soil(mesh.position.x,mesh.position.z)+.024,mesh.position.y)
      v.y=0
      mesh.quaternion.setFromUnitVectors(yAxis,v.normalize()).multiply(turn.setFromAxisAngle(forward,-PI*u/.54))
    }
   }
   light.end();dust.end();metal.flush()
 }
 // Keep the original cue immutable. The simulation reuses it across
 // redraws, including hitstop. Cache one impact and one ballistic spray.
 const materialized=new WeakMap()
 function liveContact(event,blade){
   if(materialized.has(event))return materialized.get(event)
   const {kind,direction,point}=event
   const guard=kind==='parry'||kind==='block'
   let cue=event
   if((event.hit||direction)&&(guard||kind==='heavy'||kind==='finish'||kind==='slash')){
     const hit=event.hit??{
       steel:guard?.99:kind==='slash'?.36:.74,
       velocity:guard?direction.clone().multiplyScalar(-10.5).add(V(2.7,-1.3,-.25)):
         blade&&edgeVelocity.lengthSq()>.25?edgeVelocity.clone():V(.2,-8,2),
       plane:direction.clone().multiplyScalar(guard?1:-1).add(V(.15,.39,-.17)).normalize()
     }
     cue={...event,hit,power:min(1.68,(event.power??1)*(guard?1.36:1.25))}
   }else if(kind==='step'||kind==='dodge'){
     let scene=root
     while(scene.parent)scene=scene.parent
     const spray=scene.userData.spray
     const wet=spray?.bursts.some(b=>b.pool>.24&&spray.time-b.start<.28&&
       (point.x-b.x)**2+(point.z-b.z)**2<.46**2)
     if(wet)cue={...event,power:(event.power??1)*.35}
   }
   materialized.set(event,cue)
   return cue
 }
 // Supply the last 1.27s of hit events. A repeated clock value redraws a
 // paused frame without accumulating extra blade points or re-firing effects.
 film.live=({time,camera,events=[],blade=null,bolts=[]})=>{
   begin(camera)
   for(const {mesh} of arrows)mesh.visible=false
   liveTrail(time,blade)
   for(const {point,axis,index} of bolts){
     view.subVectors(camera.position,point).normalize()
     width.crossVectors(view,axis).normalize().multiplyScalar(index?.016:.023)
     tail.copy(point).addScaledVector(axis,-1.21)
     a.copy(tail).addScaledVector(width,-.25);b.copy(tail).addScaledVector(width,.25)
     c.copy(point).sub(width);d.copy(point).add(width)
     light.quad(a,b,c,d,2.6,1.6,.73,0,.02,.52)
   }
   for(let i=events.length-1;i>=max(0,events.length-24);i--)emit(liveContact(events[i],blade),time,camera)
   light.end();dust.end();metal.flush()
 }
 film.reset=()=>{
   length=next=0;tracking=false;last=-Infinity
   for(const {mesh} of arrows)mesh.visible=false
   impact.intensity=0
   light.end();dust.end();metal.flush()
 }
 film.reset()
 return film
}
