import {createDuel} from './arena/duel.js'
import {createCombatAudio} from './combat-audio.js'
import {field} from './sets.js'
import {ranks} from './ranks.js'
import {actor} from './actors.js'
import {keyDirection} from './pigment.js'
import {makeIntro} from './intro.js'
import {scenes} from './story.js'
import * as T from 'three'
import '@fontsource/cinzel/600.css'
import './style.css'
const $=id=>document.getElementById(id), pi=Math.PI,s=Math.sin,c=Math.cos
let seed=32
const rand=()=> (seed=seed*16807%2147483647)/2147483647
const scene=field(),cam=new T.PerspectiveCamera(46,1,.05,110),r=new T.WebGLRenderer({antialias:true,alpha:true})
r.domElement.id='world';document.body.append(r.domElement)
onresize=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setPixelRatio(Math.min(devicePixelRatio,1.6));r.setSize(innerWidth,innerHeight)}
onresize()
const group=(p,x=0,y=0,z=0)=>{let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,10,7),tube=new T.CylinderGeometry(1,1,1,12),cone=new T.ConeGeometry(1,1,10),mats={}
function mesh(p,geo,col,x,y,z,w,h,d=w){
 let m=new T.Mesh(geo,mats[col]??=new T.MeshStandardMaterial({color:col,flatShading:true,roughness:.66}))
 m.position.set(x,y,z);m.scale.set(w,h,d);p.add(m);return m
}
const gold=0xf5a638,iron=0x322536,red=0xc21c13,skin=0x994328
const animateRanks=ranks({group,tube,ball,cone},scene,true)
let rankAngle=0
for(const radius of [7.99,8.11]){
 const border=mesh(scene,new T.RingGeometry(radius,radius+.055,140),0x91392c,0,.012,0,1,1)
 border.rotation.x=-pi/2
}
for(let i=0;i<145;i++){
 const x=rand()*27-13.5,z=rand()*27-13.5
 mesh(scene,ball,i%2?0x884730:0xac663c,x,0,z,.025+rand()*.1,.01+rand()*.022,.061)
}
function warrior(enemy){
 const g=group(scene),body=group(g)
 const rig=actor({group},body,enemy?'Guardian':'Abhimanyu')
 rig.root.rotation.y=pi
 rig.bow.visible=false
 const shade=mesh(g,ball,0x523442,-.27,.012,.12,.765,.011,.432)
 shade.material=new T.MeshBasicMaterial({color:0x613538,transparent:true,opacity:.59})
 // The swing control specifies a desired pose. The hand owns every weapon,
 // so breath, scale, recoil and an arm at full extension cannot open a gap.
 const arm=group(body,.392,1.52,0),grip=rig.arms[0].hand,weapon=group(grip)
 const socket=new T.Vector3(),basis=new T.Quaternion()
 weapon.rotation.x=-.28
 mesh(weapon,cube,gold,0,0,-.17,.33,.06,.07)
 mesh(weapon,cube,0xffedba,0,0,-.77,.105,.065,1.17)
 mesh(weapon,cube,iron,0,.034,-.729,.013,.006,1.042)
 mesh(weapon,tube,gold,0,0,0,.043,.5).rotation.x=pi/2
 const shield=group(rig.arms[1].hand,.085,0,.056)
 shield.rotation.y=1
 mesh(shield,ball,iron,0,0,0,.348,.348,.084)
 mesh(shield,new T.TorusGeometry(.34,.018,6,32),gold,0,0,0,1,1)
 mesh(shield,ball,gold,0,0,.083,.076,.076,.043)
 for(let i=0;i<10;i++)mesh(shield,ball,gold,.26*s(i*pi/5),.26*c(i*pi/5),.062,.017,.017,.01)
 const prev=new T.Vector3()
 let stride=0,moveAmount=0
 function update(t){
  const distance=prev.distanceTo(g.position)
  prev.copy(g.position)
  stride+=Math.min(.2,distance)*6
  moveAmount+=(Math.min(1,distance*22)-moveAmount)*.18
  rig.pose(t,null)
  if(!enemy)rig.neck.rotation.y=-body.rotation.y*.53
  arm.localToWorld(socket.set(0,-.68,0))
  rig.arms[0].reach(rig.chest.worldToLocal(socket),new T.Vector3(-1,0,-.3))
  grip.quaternion.copy(rig.chest.getWorldQuaternion(basis)).invert().multiply(arm.getWorldQuaternion(basis))
  rig.arms[1].reach(new T.Vector3(.494,.103,.464),new T.Vector3(1,-.7,0))
  rig.legs.forEach((leg,i)=>{leg.rotation.x=(i?1:-1)*(.115+.43*s(stride)*moveAmount)})
 }
 return {g,body,arm,grip,weapon,shield,update,rig}
}
const hero=warrior(false),foe=warrior(true)
const wheel=group(hero.grip,0,-.02,-.36)
mesh(wheel,new T.TorusGeometry(.63,.072,6,24),gold,0,0,0,1,1).rotation.y=pi/2
for(let i=0;i<6;i++)mesh(wheel,cube,0x8c421e,0,0,0,.085,1.24,.06).rotation.x=i*pi/6
wheel.visible=false
foe.g.rotation.y=pi;foe.g.position.z=-4;foe.g.scale.setScalar(1.2)
const combatAudio=createCombatAudio()
let duel,hit=0,impact=0,freeze=0
createDuel(r).then(view=>{duel=view;document.body.classList.add('painted')}).catch(e=>console.error('Duel assets unavailable',e))
let enabled=true
$('sound').onclick=()=>{enabled=!enabled;intro.mute(!enabled);combatAudio.mute(!enabled);$('mute').textContent=enabled?'Mute':'Unmute';$('sound').textContent=enabled?'Sound on':'Sound off'}
let playing=false,level,hp,en,life,atk,roll,block,wind,wait,stun,flash,transition,keys={},dash=new T.Vector3()
const names=['Spear Captain','Elephant Guard','Kritavarma','Shadow of Doubt','Kripacharya','Karna','The Final Guard']
let p=hero.g.position,q=foe.g.position
const dir=()=>q.clone().sub(p).normalize(),dialog=document.querySelector('dialog')
function pause(){if(dialog.open)dialog.close();else{keys={};intro.pause(true);combatAudio.pause(true);dialog.showModal()}}
$('help').onclick=$('close').onclick=pause
function ring(){
 combatAudio.enter();hit=impact=freeze=0;document.body.classList.toggle("duel",level===0)
 p.set(0,0,3);q.set(0,0,-3);foe.g.visible=true
 wheel.visible=level===6;hero.shield.visible=!wheel.visible;hero.weapon.visible=!wheel.visible;life=en=100;atk=roll=block=wind=stun=flash=transition=0;wait=.7
 foe.g.scale.setScalar(1.12+.04*level)
 $('name').textContent='Ring '+(level+1)+' / 7　 ◆　 '+names[level]
 $('tip').textContent=''
}
function begin(opening){
 combatAudio.unlock();playing=true;level=0;hp=100;keys={};$('menu').hidden=true
 if(opening)film(0)
 else{ring();$('hud').hidden=false}
}
$('start').onclick=()=>begin(true)
$('quick').onclick=()=>begin(false)
function finish(win){
 document.body.classList.remove("duel")
 combatAudio.leave()
 hero.shield.visible=true;wheel.visible=false;hero.weapon.visible=true;playing=false;$('hud').hidden=true;$('menu').hidden=false
 $('kicker').textContent='Day XIII　 ◆　 Ring '+(level+1)
 document.querySelector('h1').textContent=win?'Abhimanyu':'Fallen'
 $('sub').textContent=win?'Seven rings broken. His name endures.':'The formation closes'
 $('start').textContent='Fight again'
 $('quick').textContent='Replay opening'
 $('start').onclick=()=>begin(false)
 $('quick').onclick=()=>begin(true)
}
function move(){let f=dir();return new T.Vector3(-f.z,0,f.x).multiplyScalar(+!!keys.KeyD-!!keys.KeyA).addScaledVector(f,+!!keys.KeyW-!!keys.KeyS).normalize()}
function act(k){
 if(sceneIndex>=0||!playing||dialog.open||transition||roll>0||atk>0||block>0)return
 if(k==='Space'&&en>=23){dash=move();if(!dash.length())dash=dir().negate();roll=.37;en-=23;combatAudio.play('roll')}
 if(k==='KeyK'&&en>=12){block=.51;en-=12;combatAudio.play('guard')}
 if(k==='KeyJ'&&en>=16){atk=.48;en-=16;combatAudio.play('swing')}
}
onkeydown=e=>{if(e.repeat)return;if(sceneIndex>=0&&!dialog.open&&e.code!=='Escape'){e.preventDefault();if(e.code==='Enter')resumeFight();return}if(e.code==='Escape'){e.preventDefault();pause();return}if(dialog.open)return;keys[e.code]=true;if(playing&&e.code==='Space')e.preventDefault();act(e.code)}
onkeyup=e=>keys[e.code]=false
onblur=()=>{keys={};if(playing&&!dialog.open)pause()}
// Keep the movement finger held while another finger dodges or strikes.
for(const button of document.querySelectorAll('#touch button')){
 const code=button.dataset.key
 button.onpointerdown=e=>{
  e.preventDefault()
  button.setPointerCapture(e.pointerId)
  keys[code]=true
  act(code)
 }
 button.onlostpointercapture=()=>{keys[code]=false}
}
onpointerdown=e=>{if(!e.target.closest('button,dialog,a')&&e.button===0)act('KeyJ')}
$('shade').style.pointerEvents='none'
const light=new T.PointLight(0xffad19,0,5);scene.add(light)
let sceneIndex=-1,beat,elapsed
const mace=owner=>{
 const g=group(owner.grip)
 mesh(g,tube,gold,0,0,-.4,.052,1.35).rotation.x=pi/2
 mesh(g,ball,gold,0,0,-1,.24,.24,.32)
 g.visible=false
 return g
}
const club=mace(hero),otherClub=mace(foe)
const intro=makeIntro({r,done:resumeFight})
dialog.onclose=()=>{intro.pause(false);combatAudio.pause(false)}
$('mute').onclick=()=>$('sound').click()
function narrate(){
 const data=scenes[sceneIndex]
 elapsed=0
 $('chapter').textContent=data[0]
 $('speaker').textContent=data[beat]
 $('line').textContent=data[beat+1]
 if(enabled && window.speechSynthesis){
  speechSynthesis.cancel()
  const voice=new SpeechSynthesisUtterance(data[beat+1])
  voice.lang='en-IN'
  voice.pitch=data[beat]==='Sanjaya'?.9:.7
  speechSynthesis.speak(voice)
 }
}
function film(i){
 document.body.classList.remove("duel")
 combatAudio.leave()
 sceneIndex=i;beat=1;keys={}
 $('hud').hidden=true;$('film').hidden=false
 p.set(0,0,0);q.set(0,0,-2.6)
 hero.g.rotation.y=0;foe.g.rotation.y=pi
 hero.body.rotation.set(0,0,0);foe.body.rotation.set(0,0,0)
 light.intensity=0
 $('mute').hidden=i!==0
 if(i===0)intro.start(!enabled)
 else narrate()
}
function resumeFight(){
 if(sceneIndex<0)return
 if(enabled)window.speechSynthesis?.cancel()
 if(sceneIndex===0)intro.stop()
 const next=sceneIndex
 sceneIndex=-1;keys={}
 $('film').hidden=true
 club.visible=otherClub.visible=false
 foe.weapon.visible=foe.g.visible=hero.g.visible=true
 hero.shield.visible=foe.shield.visible=true
 hero.g.rotation.x=foe.g.rotation.x=0
 hero.body.rotation.set(0,0,0)
 if(next===7){finish(true);return}
 level=next;hp=Math.min(100,hp+28);ring()
 $('hud').hidden=false
}
$('skip').onclick=resumeFight
function renderArena(){
 const time=performance.now()*.001
 keyDirection.set(.86,.45,.116).normalize()
 animateRanks(rankAngle,false,time)
 for(const fighter of [hero,foe])fighter.update(time)
 r.render(scene,cam)
}
function cinematic(dt){
 elapsed+=dt
 const data=scenes[sceneIndex],shot=data[beat+2]
 const duration=Math.max(5,data[beat+1].split(' ').length*.39)
 const u=Math.min(1,elapsed/duration)
 const duel=sceneIndex===7,fall=shot==='fall',end=shot==='still'
 foe.g.visible=duel&&!end
 hero.weapon.visible=!duel&&shot!=='wheel'
 hero.shield.visible=hero.weapon.visible
 wheel.visible=shot==='wheel'
 club.visible=otherClub.visible=duel
 foe.weapon.visible=foe.shield.visible=false
 hero.arm.rotation.x=shot==='wheel'?2.65:duel?1.1+.9*c(12*u):-.5
 foe.arm.rotation.x=fall?2.2-2.7*T.MathUtils.smoothstep(u,.45,.64):1.2-.9*c(12*u)
 hero.g.rotation.x=end?1.55:fall?1.5-.72*s(pi*Math.min(1,u*1.5)):0
 foe.g.rotation.x=fall?-1.5*(1-T.MathUtils.smoothstep(u,0,.36)):0
 q.z=fall?-1.9:-2.6
 rankAngle+=dt*(shot==='gate'?.39:.035)
 let target=1.32,z=0
 switch(shot){
 case 'wide':cam.position.set(4-5*u,10-5*u,8);target=.3;break
 case 'gate':cam.position.set(-2+4*u,1.6,-4);target=2;break
 case 'face':cam.position.set(1.6-u,1.9,-2.6);target=1.72;break
 case 'orbit':cam.position.set(4*c(3*u),1.1,-4*s(3*u));break
 case 'sword':cam.position.set(2.6,1+u,-2-u);target=1;break
 case 'wheel':cam.position.set(3-u,.35,-4);target=1.8;break
 case 'duel':case 'fall':cam.position.set(5-u,1.6,-1.3);z=-1.3;target=fall?.9:1.25;break
 case 'still':cam.position.set(.1,4+8*u,1);target=0;z=-.7;break
 }
 cam.lookAt(0,target,z)
 renderArena()
 if(u===1&&!(enabled&&window.speechSynthesis?.speaking&&elapsed<duration+5)){
  beat+=3
  if(beat<data.length)narrate()
  else resumeFight()
 }
}

let last=performance.now()
function frame(t){
 requestAnimationFrame(frame)
 let dt=Math.min(sceneIndex>=0?.25:.05,(t-last)/1000);last=t
 if(dialog.open)return
 if(sceneIndex===0){intro.draw(dt);return}
 if(sceneIndex>=0){cinematic(dt);return}
 if(playing&&freeze>0){freeze-=dt;return}
 if(!playing){
 p.set(0,0,3);q.set(-1.7,0,-4);hero.g.rotation.y=0;hero.body.rotation.set(0,0,0);hero.arm.rotation.x=-.65;light.intensity=0
 cam.position.set(.35,1.5,8.8);cam.lookAt(0,2.11,3)
 }else{
 let f=dir(),dist=p.distanceTo(q)
 if(transition>0){
 flash-=dt;atk-=dt;stun-=dt;wait-=dt;block-=dt;roll-=dt
 transition-=dt;if(transition<=0){film(level+1);return}
 }else{
 if(atk>.29&&atk-dt<=.29&&dist<2.65){
 life-=stun>0?39:24;flash=.13;if(!level)freeze=.045;combatAudio.play('strike');q.addScaledVector(f,.22)
 if(life<=0){transition=1.25;foe.g.visible=false;$('tip').textContent='Ring broken';wind=0}
 }
 atk-=dt;roll-=dt;block-=dt;wait-=dt;stun-=dt;flash-=dt
 if(roll>0)p.addScaledVector(dash,dt*7)
 else p.addScaledVector(move(),dt*(atk>0?1.35:3.9))
 if(atk<-.12&&roll<-.14&&block<0)en=Math.min(100,en+dt*29)
 if(!transition&&stun<=0){
 if(wind>0){
 wind-=dt
 if(wind<=0){
 wait=1.12-level*.07
 // Sample both defensive windows at contact, before frame overshoot.
 if(dist<2.85&&roll-wind<=0){
 if(block-wind>.19){stun=1.55;impact=.28;if(!level)freeze=.072;combatAudio.play('parry')}
 else{hp-=20+level*2;hit=.29;if(!level)freeze=.048;combatAudio.play('hit');p.addScaledVector(f,-.56);if(hp<=0){finish(false);return}}
 }else combatAudio.play('swing')
 }
 }else if(dist>1.95)q.addScaledVector(f,-dt*(1.65+level*.24))
 else if(wait<=0){wind=.9-level*.06;combatAudio.play('windup')}
 }
 p.clampLength(0,8);q.clampLength(0,8)
 if(p.distanceTo(q)<1.25){
  q.copy(p).addScaledVector(f,1.25).clampLength(0,8)
  if(p.distanceTo(q)<1.25)p.copy(q).addScaledVector(f,-1.25).clampLength(0,8)
 }
 }
 hero.g.rotation.y=Math.atan2(-f.x,-f.z);foe.g.rotation.y=hero.g.rotation.y+pi
 hero.body.rotation.x=roll>0?-s(pi*roll/.37)*1.05:0
 hero.body.rotation.y=atk>0?s(atk/.48*pi)*1.3:0
 hero.arm.rotation.x=block>0?1.45:atk>0?atk*5-1:-.34
 foe.arm.rotation.x=wind>0?2:wait>.43?-.8:.1
 foe.body.rotation.x=flash>0?.32:stun>0?-.5:0
 light.position.copy(q);light.position.y=2.6;light.intensity=wind>0?19:0
 if(!transition)$('tip').textContent=stun>0?'Staggered':wind>0&&wind<.32?'Parry!':''
 $('hp').value=hp/100;$('energy').value=en/100;$('life').value=life/100
 cam.position.copy(p).addScaledVector(f,-4.7);cam.position.x-=2.1*f.z;cam.position.z+=2.1*f.x;cam.position.y=3.65
 cam.lookAt(p.clone().addScaledVector(f,2.4).add(new T.Vector3(-.24*f.z,1.28,.24*f.x)))
 }
 hit=Math.max(0,hit-dt);impact=Math.max(0,impact-dt)
 if(duel && (!playing||level===0)){
   const menu=!playing
   const state=menu?{menu,atk:0,roll:0,block:0,wind:0,wait:0,stun:0,flash:0,transition:0,hit:0,impact:0}:{menu,atk,roll,block,wind,wait,stun,flash,transition,hit,impact}
   duel.draw(dt,p,q,state)
   return
 }
 hero.body.position.y=.022*s(t*.003)
 renderArena()
}
requestAnimationFrame(frame)
