import {sunlight} from './sunlight.mjs'
import * as T from 'three'
import {vec,quat} from '../native-rig/anatomy.mjs'
import {shieldPieces} from '../boss-splinters.mjs'
import {archery} from './projectiles.mjs'
import {clamp,smooth,mix} from './math.mjs'
import {maceHead} from './weapons.mjs'

const {sin,cos,exp,abs,min,max,PI}=Math
const direction=a=>vec(sin(a),0,cos(a))
const up=vec(0,1,0)
const xyz=n=>n.getWorldPosition(vec())

// Keep the brief glint on the actual edge or point, including the steel
// at the end of the iron gada. Draw it in the HDR scene before grading.
function highlights(root,cast){
 const geometry=new T.PlaneGeometry(1,1)
 const model=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{tint:{value:vec(1,1,1)},opacity:{value:0},spin:{value:0}},
   vertexShader:`varying vec2 p;void main(){
     p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
   fragmentShader:`varying vec2 p;uniform vec3 tint;uniform float opacity,spin;
   void main(){
     float c=cos(spin),s=sin(spin);
     vec2 q=abs(mat2(c,s,-s,c)*p);
     float r=length(q);
     float core=exp(-r*13.)*3.+exp(-r*r*12.)*.135;
     float flare=exp(-q.x*87.-q.y*3.7)+exp(-q.y*113.-q.x*3.1);
     float mask=(1.-smoothstep(.74,1.,r))*(core+flare);
     gl_FragColor=vec4(tint,mask*opacity);
   }`
 })
 const marks=Array.from({length:9},()=>{
   const m=new T.Mesh(geometry,model.clone())
   root.add(m);m.renderOrder=23;m.name='Edge light';m.visible=false
   m.frustumCulled=false
   return m
 })
 function reset(){for(const m of marks)m.visible=false}
 let take=0
 function glint(point,w=1,red=false,spin=0){
   const m=marks[take++]
   if(!m||!point||w<=.004)return
   m.position.copy(point)
   const camera=cast.world.camera
   m.position.addScaledVector(camera.position.clone().sub(point).normalize(),.135)
   m.quaternion.copy(camera.quaternion);m.visible=true
   const u=m.material.uniforms
   if(red)u.tint.value.set(7.83,.253,.056)
   else u.tint.value.set(6.61,3.95,1.19)
   u.opacity.value=w
   u.spin.value=spin
   m.scale.setScalar(.235+.738*w)
 }
 function update(s){
   reset();take=0
   const tau=s.elapsed
   for(const p of s.men){
     if(!p.attack)continue
     const dt=p.attack.at-s.time
     const w=smooth(dt,.023,.207)*(1-smooth(dt,.304,.59))
     glint(cast.guards[p.i].points[8],w,p.red,tau*2.13)
   }
   if(!s.mounted)return
   const a=s.action
   if(s.challenge){
     const q=s.challenge
     if(q.draw>.54&&!q.shoot&&cast.bow.shaft.visible)glint(cast.bow.worldTip(),.052*q.draw,false,.973*tau)
     if(q.attack.done&&q.next&&q.miss&&s.time<q.miss+.114)glint(cast.shooters[1].muzzle,.631,true,tau)
   }else if(a?.id==='pierce'&&!a.released){
     const t=s.time-a.start
     glint(cast.bow.worldTip(),.48*smooth(t,.484,.64)*(1-smooth(t,.86,1.137)),false,tau)
   }
   for(const r of s.riders){
     if(!r.attack)continue
     const due=r.attack.at-s.time
     const flight=r.attack.flight??.409
     const pulse=smooth(due-flight,-.011,.072)*(1-smooth(due-flight,.168,.516))
     const w=r.attack.royal?.066*pulse:pulse
     const muzzle=cast.shooters[r.i]?.muzzle
     if(muzzle)glint(muzzle,1.96*w,r.attack.red,tau*1.65)
   }
 }
 // Resolve the pickup glints after camera clearance. Other glints
 // are added during the raid update and must survive until render.
 function pickups(s){
   const tau=s.elapsed
   for(const [i,p] of (s.spears??[]).entries()){
     const shaft=cast.rack.shafts[i]
     if(!shaft.visible||p.flight?.landed)continue
     if(p.flight)glint(p.flight.point,.93,false,tau*5)
     else if(s.action?.spear!==p){
       glint(shaft.localToWorld(vec(0,1.63,0)),.41+.24*sin(4*tau+i),false,tau)
     }
   }
 }
 return {reset,update,glint,pickups}
}

// Traces are sampled on the simulation clock. At 30 Hz the entire arc
// between visible frames survives, even across a game-time impact pause.
function strokes(cast){
 const {player,hero,body,mace,wheel,leverage}=cast
 let serial=-1,last=-1
 const samples=[]
 function reset(){samples.length=0;serial=last=-1}
 function sample(s){
   const a=s.action
   if(!a?.stroke||a.stroke.motion==='ram'&&s.weapon==='sword')return
   const rel=(s.time-a.start-a.hit)*a.stroke.speed
   const before=a.id==='burst'?.227:s.weapon==='sword'?.15:s.weapon==='wheel'?.203:.173
   if(rel < -before || rel>.16)return
   if(serial!==a.serial||last>s.elapsed){samples.length=0;serial=a.serial}
   if(s.elapsed===last)return
   let base,tip
   if(s.weapon==='sword'){
     base=cast.contacts.rig.blade[0].clone()
     tip=player.tip()
   }else if(s.weapon==='mace'){
     base=mace.localToWorld(vec(0,.533,0))
     tip=mace.localToWorld(vec(0,maceHead+.116,0))
   }else{
     tip=leverage.wheel.edge()
     base=xyz(wheel).lerp(tip,.683)
   }
   const scale=s.weapon==='sword'?1:.78
   samples.push({base,tip,serial:a.serial,solar:a.id==='burst',time:s.elapsed,power:scale*(a.heavy?1.164:.811)})
   if(samples.length>24)samples.shift()
   last=s.elapsed
 }
 let drawn=-1
 function trail(s){
   const time=s.elapsed
   const current=samples.at(-1)
   if(!current||time-last>.028||serial!==s.action?.serial||s.mode==='loss')return null
   const span=max(.001,last-drawn)
   const trace={...current,sweep:[]}
   for(const p of samples){
     if(p.time<=drawn||p.time===last||time-p.time>.09)continue
     trace.sweep.push({...p,u:1-(last-p.time)/span})
   }
   drawn=last
   return trace
 }
 return {sample,trail,reset(){reset();drawn=-1}}
}
export function battlefieldFX(cast){
 const {world,hero,guards,player}=cast
 const {stage,prince,cars,camera,soil}=world
 const {root,fight}=stage
 const fragments=cast.unit.map(f=>f.gear.fragments&&shieldPieces(root,f,soil))
 const live=strokes(cast),stars=highlights(root,cast),solar=sunlight(root,soil,flare)
 const cues=[]
 let now=0,travel=-1
 function flare(kind,point,direction,power=1,time=now){
   if(!point)return
   cues.push({kind,point:point.clone(),direction:direction?.clone(),power,time})
 }
 const shots=archery(cast,flare)
 function reset(){
   cues.length=0
   now=0;travel=-1
   live.reset();stars.reset();shots.clear();solar.reset()
   for(const f of fragments)f?.reset()
   fight.effects.reset()
 }
 function dust(s){
   if(stage.chariotWake){stage.chariotWake(s,prince,cars);return}
   if(!s.mounted||s.mode==='title'||s.meters-travel<1.55)return
   travel=s.meters
   for(const c of [prince,...cars]){
     if(!c.cart.visible)continue
     const fwd=c.cart.getWorldDirection(vec()).negate()
     const j=(s.meters*1.09|0)%2
     const wheel=c.vehicle.wheels[j]
     flare('step',xyz(wheel),fwd,c===prince?1.63:1.33)
     const h=c.horses[1-j].root
     flare('step',xyz(h),fwd,c===prince?1.72:1.43)
   }
 }
 function update(s,events){
   now=s.elapsed
   if(s.mounted&&s.meters<travel)travel=-1
   const outward=hero.getWorldDirection(vec())
   while(cues.length&&s.elapsed-cues[0].time>1.34)cues.shift()
   dust(s)
   shots.update(s,events)
   for(const e of events){
     const who=e.i>=0?guards[e.i]:null
     const point=e.point??who?.points[1]
     if(e.type==='step' || e.type==='dodge'){
       if(!s.mounted)flare(e.type,player.step(),outward,1,e.at)
     }
     if(e.type==='advanceStep')flare('step',vec(e.x,soil(e.x,e.z),e.z),direction(e.yaw),1.224,e.at)
     // Boarding places both impacts at the animated spear contacts.
     if(e.type==='hurt'&&e.source!=='bind'&&e.source!=='throw')flare('hurt',e.point??cast.chest(),outward.clone().negate(),1,e.at)
     if(e.type==='trampled')flare('slam',point,outward,1.45,e.at)

     if(e.type==='lockImpact')flare('parry',cast.clasp.marks.clash,outward,1.36,e.at)
     if(e.type==='lockHit')flare('heavy',cast.clasp.marks.edge,outward,1.414,e.at)
     if(e.type==='lockHurt')flare('hurt',cast.clasp.marks.iron,outward,1.17,e.at)
     if(e.type==='prise')flare('block',point,outward,.913,e.at)
     if(e.type==='crumple')flare('parry',point,outward,1.1,e.at)
     if(e.type==='shatter'&&who){
       fragments[e.i]?.launch(e.at,who.points[7],outward)
       flare('heavy',e.point??who.points[7],outward,1.315,e.at)
     }
     if(e.type==='parry'||e.type==='blocked'){
       const p=s.mounted?cast.bow.ward():cast.contacts.cover
       flare(e.type==='parry'?'parry':'block',e.point??p,outward,s.challenge?.581:1.21,e.at)
     }
     if(e.type==='sunGuard')flare('parry',point,outward,.741,e.at)
     if(e.type==='releaseSun'){
       flare('solar',e.point,outward,e.weapon==='mace'?1.295:.987,e.at)
     }
     if(e.type==='quake')flare('slam',e.point,outward,1.62,e.at)
     if(e.type==='contact'){
       flare(e.kind,point??cast.target,outward,e.wave?.824:e.weapon==='sword'?1.06:1.37,e.at)
     }
   }
   for(const f of fragments)f?.render(s.elapsed)
   solar.update(s)
   stars.update(s)
 }
 function render(s){
   if(s.spears?.length)stars.pickups(s)
   shots.flush()
   fight.effects.live({time:s.elapsed,camera,events:cues,blade:live.trail(s),bolts:shots.bolts})
 }
 return {update,render,sample:live.sample,reset,shots,flare,stars,cues}
}
