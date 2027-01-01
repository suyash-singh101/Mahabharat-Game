import {exchange,impulse} from './akasha/combat-framing.mjs'
import {flankBull} from './akasha/deployment.mjs'
import * as T from 'three'
import {createBout} from './boss-bout.mjs'
import {cameraHeading} from './movement.mjs'
import {nativeFighter} from './boss-hero.mjs'
import {makeContacts} from './boss-contact.mjs'
import {createMotion} from './boss-motion.mjs'
import {shieldPieces} from './boss-splinters.mjs'
import {createArrows} from './boss-arrows.mjs'

const {sin,cos,atan2,PI,min,max,exp,floor}=Math
const {smoothstep,lerp,clamp}=T.MathUtils
const v=(...a)=>new T.Vector3(...a)
const forward=yaw=>v(sin(yaw),0,cos(yaw))
const fade=(x,start,stop)=>1-smoothstep(x,start,stop)

function signals(root,soil){
  // The gold glint opens exactly on the deflect window. Red attacks add a
  // hollow diamond so they can still be read without distinguishing colour.
  const make=(name,frag)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,
      uniforms:{intensity:{value:0},red:{value:0},phase:{value:0}},
      vertexShader:`varying vec2 st;
        void main(){ st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`varying vec2 st; uniform float phase,red,intensity;
        void main(){ vec2 p=abs(st); ${frag} }`,
    }))
    mesh.name=name
    mesh.renderOrder=44
    mesh.visible=false
    root.add(mesh)
    return mesh
  }
  const glint=make('Spear tell',`
    float r=length(st);
    float iris=exp(-r*r*48.)+.22*exp(-r*r*7.);
    float g=exp(-p.y*100.)*exp(-p.x*3.)+.62*exp(-p.x*92.)*exp(-p.y*6.);
    float diamond=abs(p.x+p.y-(.32+.13*phase));
    float warn=red*(1.-smoothstep(.008,.029,diamond));
    vec3 core=mix(vec3(1.,.59,.10),vec3(1.,.035,.008),red);
    gl_FragColor=vec4(core*(6.5*iris+4.*g+2.6*warn)+vec3(.95,.86,.77)*exp(-r*r*904.),intensity);
  `)
  const path=make('Elephant lane',`
    float side=1.-smoothstep(.0,.032,abs(p.x-.91));
    float line=1.-smoothstep(.0,.006,abs(fract((st.y-p.x*.12)*4.+phase)+.0-.5));
    float end=1.-smoothstep(.7,1.,p.y);
    float alpha=(.05*(1.-p.x)+side+.27*line)*end;
    gl_FragColor=vec4(2.1,.16,.015,alpha*intensity);
  `)
  const shock=make('Spear slam',`
    float r=length(st);
    float wave=1.-smoothstep(.001,.018,abs(r-(.45+.45*phase)));
    float rim=1.-smoothstep(.004,.012,abs(r-.91));
    float etch=sin(atan(st.x,st.y)*18.+phase*3.);
    if(red>.5){
      float edge=abs(r-(.06+.90*phase)+.009*etch);
      float front=exp(-edge*66.)+.19*exp(-edge*14.);
      gl_FragColor=vec4(3.3,1.41,.26,intensity*front);
    }else gl_FragColor=vec4(2.4,.115,.04,intensity*(.34*wave+(.53+.26*etch)*rim));
  `)
  shock.rotation.x=-PI/2
  path.rotation.order='YXZ'
  path.rotation.x=-PI/2
  path.scale.set(2.29,8,1)
  path.material.depthTest=shock.material.depthTest=true
  let arrival=-Infinity
  const mark=v()
  function reset(){glint.visible=path.visible=shock.visible=false;arrival=-Infinity}
  return {reset,draw(s,camera,point,slam){
    glint.visible=path.visible=shock.visible=false
    if(slam){arrival=slam.at;mark.copy(point)}
    const age=s.elapsed-arrival
    if(age<.36){
      shock.visible=true
      shock.position.copy(mark)
      shock.position.y=soil(mark.x,mark.z)+.047
      shock.scale.setScalar(4.7)
      const u=shock.material.uniforms
      u.red.value=1
      u.phase.value=1-(1-age/.36)**2
      u.intensity.value=(1-age/.36)**1.4
    }
    const a=s.intent
    if(!a||a.resolved)return
    const left=a.at-s.time, red=!!a.spec.red
    const w=red?.41:.255
    if(a.id!=='elephant'){
      glint.visible=true
      glint.position.copy(point)
      glint.quaternion.copy(camera.quaternion)
      glint.scale.setScalar(.68+.52*fade(left,0,w))
      const u=glint.material.uniforms
      u.phase.value=min(1,left/w)
      u.red.value=Number(red)
      u.intensity.value=left<w?(.94+.28*sin(left*32)):.13+.065*cos(left*21)
    }
    if(a.id==='elephant'){
      path.visible=true
      path.position.set(a.lane.x,soil(a.lane.x,a.lane.z)+.036,a.lane.z)
      path.rotation.y=a.lane.angle
      path.material.uniforms.phase.value=s.time*2.9
      path.material.uniforms.intensity.value=.5+.45*fade(left,.05,.77)
    }
    if(a.id==='slam'||a.id==='volley'){
      shock.visible=true
      if(a.mark)shock.position.set(a.mark.x,0,a.mark.z)
      else shock.position.set(s.foe.x,0,s.foe.z).addScaledVector(forward(s.foe.yaw),1.88)
      shock.position.y=soil(shock.position.x,shock.position.z)+.035
      shock.scale.setScalar(a.mark?2.53:3.24)
      shock.material.uniforms.red.value=0
      shock.material.uniforms.phase.value=1-left/a.wind
      shock.material.uniforms.intensity.value=.36+.55*fade(left,.1,1)
    }
  }}
}

function createCamera() {
  let initialized=false,angle=0,distance=0,wide=0,last=-10,kick=0,sign=1,bank=0,lens=43,height=.51
  const at=v()
  return (s,events,dt,camera,target,steady)=>{
    const {hero,foe,elapsed}=s
    for(const e of events){
      const strength={parry:1.36,hurt:1.18,break:1.75,slam:1.32,won:1.81,
        contact:{block:.43,slash:.67,heavy:1.07,finish:1.78}[e.kind]}[e.type]
      if(strength){kick=strength;last=e.at;sign=e.type==='hurt'||e.type==='parry'?-1:1}
    }
    const age=elapsed-last
    const shock=steady?0:impulse(age,kick)
    const lift=s.lane?smoothstep(s.time-s.lane.begin,0,.48)*fade(s.time-s.lane.at,.30,1.44):0
    const beating=s.state==='won'?smoothstep(s.time-s.ended,.2,1):0
    const fallen=s.state==='lost'?smoothstep(s.time-s.ended,.52,1.25):0
    const finisher=s.action?.id==='finish'?smoothstep(s.time-s.action.start,0,.35)*(1-beating):0
    const ready=s.state==='ready'
    const bearing=atan2(foe.x-hero.x,foe.z-hero.z)
    let desired=bearing-PI/2-.37-.35*finisher-.22*beating
    const shot=exchange(s,s.range,camera.aspect,steady)
    const weight=s.state==='fighting'?shot.weight*(1-lift)*(1-finisher):0
    desired=lerp(desired,bearing-PI+shot.orbit,weight)
    if(s.lane){
      const side=s.lane.normal-.16-desired
      desired+=atan2(sin(side),cos(side))*lift
    }
    const factor=initialized?1-exp(-dt*10):1
    const change=atan2(sin(desired-angle),cos(desired-angle))*factor
    angle+=initialized?clamp(change,-dt*3.15,dt*3.15):change
    // Leave room for the native stance and the rear boot on a lunge.
    const frame=max(3.97+(s.index===1?.23:0),2.98+.43*s.range)
    const closeParry=camera.aspect<1&&s.intent&&!s.intent.spec.red
    const aim=max(lerp(frame,shot.depth+(s.index===1?.21:0),weight),(s.range+1.62+(closeParry?.46:0))/(.79*camera.aspect))
    const width=Math.max(1,1.34/camera.aspect)
    distance+=(aim-distance)*factor
    wide+=(lift-wide)*factor
    const arc=s.intent?.id==='volley'?
      smoothstep(s.time-s.intent.start,0,.69)*fade(s.time-s.intent.at,-.41,.24):0
    const ideal=v((hero.x+foe.x)*.5,1.001+(s.index===1?.068:0)-.20*beating-.29*fallen+.38*arc,(hero.z+foe.z)*.5)
    const axis=forward(bearing)
    // Keep the trailing boot in the portrait frame through the shield ram.
    const portrait=1-smoothstep(camera.aspect,.46,1)
    ideal.addScaledVector(axis,.07+.26*beating-.40*fallen-.19*portrait)
    at.lerp(ideal,initialized?1-exp(-dt*16):1)
    const zoom=(ready?.955:1)-.144*finisher-.052*beating
    const size=distance*zoom-.64*shock+.27*fallen+wide*1.24*min(1.5,width)+arc*1.12
    const vertical=.51+.65*wide+(s.index===1?.07:0)-.43*finisher+.10*beating+.38*fallen+.44*arc
    height+=(lerp(vertical,shot.height-at.y+.44*arc,weight)-height)*factor
    lens+=(lerp(43,shot.fov,weight)-lens)*factor
    bank+=(shot.bank*weight-bank)*factor
    camera.position.copy(at).addScaledVector(forward(angle),size)
    camera.position.y+=height+.614*shock
    if(ready&&!steady)camera.position.addScaledVector(axis,.12*sin(elapsed*.72))
    target.copy(at).addScaledVector(axis,sign*shock)
    target.y+=.17*shock
    if(Math.abs(camera.fov-lens)>.00005){camera.fov=lens;camera.updateProjectionMatrix()}
    camera.lookAt(target)
    if(!steady)camera.rotateZ(bank+sign*.183*shock)
    initialized=true
  }
}

export function createBossStage(ctx) {
  const {root,hero,fx,foes,soil,place}=ctx
  const tells=signals(root,soil)
  const shards=shieldPieces(root,foes[0],soil)
  const volley=createArrows(root,foes[2],soil)
  let bout=null,save=null,pose,cameraMove,snapshot,events=[],particles=[],lastPad=0
  let parryErrorMm=null,player,align,combatants,wasVisible
  function setNative(actor) {
    player=nativeFighter(actor,soil)
    align=makeContacts(player)
  }
  // Save actual transforms, including an elephant that may already be offscreen
  // in the film. Never write changes back into the drill's measured spear bases.
  function enter(index=0){
    if(!player)throw Error('No combat rig bound to boss stage')
    if(!save){
      wasVisible=hero.root.visible
      combatants=root.parent?.userData.combatants
      if(combatants)combatants[0]=player.root
    }
    player.reset()
    hero.root.visible=false
    player.root.visible=true
    if(!save)save=foes.map(({group:g})=>({
      x:g.position.clone(),q:g.quaternion.clone(),scale:g.scale.clone(),
      visible:g.visible,fallen:g.userData.fallen,
    }))
    bout=createBout(index)
    pose=createMotion({...ctx,player,align},bout.s)
    cameraMove=createCamera()
    events=[];particles=[];lastPad=0;snapshot=null;parryErrorMm=null
    fx.reset();tells.reset();shards.reset();volley.reset()
    for(const [k,f] of foes.entries()){
      f.group.visible=k===index||k===5
      f.group.scale.setScalar(k===index?bout.s.boss.scale:1)
      f.group.userData.fallen=0
      f.gear.setBoss(k===index)
    }
    return bout
  }
  function leave(){
    if(!save)return
    player.reset()
    player.root.visible=false
    hero.root.visible=wasVisible
    if(combatants)combatants[0]=hero.root
    for(const [k,f] of foes.entries()){
      const m=save[k],g=f.group
      g.position.copy(m.x);g.quaternion.copy(m.q);g.scale.copy(m.scale)
      g.visible=m.visible;g.userData.fallen=m.fallen
      f.gear.setBoss(false)
    }
    fx.reset();tells.reset();shards.reset();volley.reset()
    bout=save=snapshot=null
  }
  function add(kind,point,direction,power=1,time=bout.s.elapsed){
    particles.push({kind,point:point.clone(),direction,power,time})
  }
  function footsteps(s){
    const l=s.lane
    if(!l){lastPad=0;return}
    const phase=max(0,(s.time-l.begin)*5.91/3.12)
    // Four landings from the Charge clip. Footfall sound and ground dust
    // follow the same pads even when a player hit freezes the charge.
    for(const [foot,at] of [.009,.374,.509,.874].entries()){
      const when=floor(phase-at)+at
      if(when<=lastPad||when>phase)continue
      events.push({type:'pad',at:s.elapsed,foot,distance:(s.time-l.at)*5.91-2.1})
    }
    lastPad=phase
  }
  function elephants(s) {
    place(foes[5].group,soil,...flankBull)
    foes[5].play('Guard',s.elapsed%4)
    const bull=foes[4],l=s.lane
    bull.group.visible=!!l
    if(!l)return
    const dir=forward(l.angle)
    const travel=(s.time-l.at)*5.91-2.1
    const phase=max(0,(s.time-l.begin)*5.91/3.12)
    place(bull.group,soil,l.x+dir.x*travel,l.z+dir.z*travel,l.angle)
    bull.play('Charge',phase%1)
    for(const e of events){
      if(e.type!=='pad')continue
      const key=['PadHindR','PadForeR','PadHindL','PadForeL'][e.foot]
      const point=bull.node(key).getWorldPosition(v())
      point.y=soil(point.x,point.z)
      add('step',point,dir,1.84)
    }
  }
  function render(camera) {
    const {s}=bout
    const rig=pose(camera)
    const bolts=s.boss.archer?volley.draw(s,rig,add):undefined
    const out=forward(s.hero.yaw),incoming=forward(s.foe.yaw)
    elephants(s)
    for(const e of events){
      switch(e.type){
        case 'step': case 'dodge': {
          const enemy=foes[s.index]
          let p
          if(e.enemy){
            const l=enemy.node('FootL').getWorldPosition(v()),r=enemy.node('FootR').getWorldPosition(v())
            p=l.y<r.y?l:r
          }else p=player.step()
          p.y=soil(p.x,p.z)
          add(e.type,p,e.enemy?incoming:out,e.type==='dodge'?1.27:.68,e.at)
          break
        }
        case 'contact': add(e.id==='burst'?'solar':e.kind,rig.contact,out,e.broken?1.72:e.kind==='heavy'?1.32:1,e.at); break
        case 'parry': case 'guardHit':
          parryErrorMm=rig.spear.distanceTo(rig.shield)*1000
          add(e.type==='parry'?'parry':'block',rig.shield,incoming,1.18,e.at);break
        case 'hurt':
          add('hurt',rig.body,incoming,1,e.at);break
        case 'slam': add('slam',rig.spear,incoming,1.56,e.at);break
        case 'break':
          if(!s.index)shards.launch(e.at,rig.guard,out)
          if(!events.some(e=>e.type==='contact'))add('finish',rig.guard,out,1.25,e.at)
          break
      }
    }
    const slam=events.find(e=>e.type==='slam')
    events=[]
    particles=particles.filter(p=>s.elapsed-p.time<=1.28)
    tells.draw(s,camera,rig.spear,slam)
    shards.render(s.elapsed)
    fx.live({time:s.elapsed,camera,events:particles,blade:rig.trail,bolts})
    snapshot=rig
  }
  return {
    enter,leave,render,setNative,
    get fighter(){return player},
    heroReport:()=>bout?player.report():null,
    get active(){return !!bout},
    get bout(){return bout},
    advance(dt,camera,target,steady){
      events=bout.tick(dt,cameraHeading(camera))
      footsteps(bout.s)
      cameraMove(bout.s,events,dt,camera,target,steady)
      return events
    },
    status(){
      if(!bout)return {active:false}
      return {active:true,...bout.status(),pose:player.pose,lastHit:snapshot?.lastHit,particles:particles.length,
        spear:snapshot?.spear.toArray(),shield:snapshot?.shield.toArray(),arrows:volley.count,
        parryErrorMm}
    },
  }
}
