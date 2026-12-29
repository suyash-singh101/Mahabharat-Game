import {flankBull} from './akasha/deployment.mjs'
// Short, input-driven practice round. Its local clock advances with the renderer.
// The spear cadence and available response time change after each exchange.
import {MathUtils} from 'three'
const smooth=MathUtils.smoothstep, limit=MathUtils.clamp
export function createDrill({hero,foes,poseHero,contacts,place,soil,fx}){
 const $=id=>document.getElementById(id)
 const enemy=foes[0],H=Math.PI/2
 let active=false,t=0,stage='ready',life=3,guard=3,round=0,age=0,response=null,counter=false
 let timing=.86,wait=.93,fall=0,last='none',cueSound=()=>{},exit=()=>{}
 const send=(message,focus='',fraction=0)=>{
   const tag=[message,focus,life,guard].join()
   if(tag!==last){
    last=tag
    $('cue').textContent=message
    $('life').textContent='Abhimanyu  '+ '◆'.repeat(life)+'◇'.repeat(3-life)
    $('guard').textContent='Spearman  '+'◆'.repeat(guard)+'◇'.repeat(3-guard)
    for(const key of ['parry','counter'])$(key).disabled=key!==focus
    $('try').hidden=focus!=='retry'
   }
   $('window').style.transform='scaleX('+limit(fraction,0,1)+')'
 }
 function go(next){stage=next;age=0}
 function reset(){
   t=0;round=0;life=3;guard=3;response=null;counter=false;timing=.9;wait=1.2;fall=0
   go('ready');send('Watch the spear')
 }
 function action(key){
   if(!active)return
   if(key==='retry'&&['won','lost'].includes(stage)){reset();return}
   if(key==='parry'&&stage==='aim'&&response===null&&age<timing-.12)response=age
   if(key==='counter'&&stage==='answer'&&response!==null&&age<1.02)counter=true
 }
 function enter(on,sound,stop){
   active=on
   if(sound)cueSound=sound
   if(stop)exit=stop
   document.body.classList.toggle('training',on)
   for(const i of [1,2,3,4])foes[i].group.visible=!on
   if(on){reset();place(hero.root,soil,-.87,.03,H)}
   else {
    enemy.group.position.x=base
    enemy.group.userData.fallen=0
   }
 }
 const base=enemy.group.position.x
 $('parry').onclick=()=>action('parry')
 $('counter').onclick=()=>action('counter')
 $('try').onclick=()=>action('retry')
 $('leave').onclick=()=>exit()
 function tick(dt,camera){
   t+=dt;age+=dt
   let x=-.87,pose='Guard',frame=t%2,pose2='Guard',foeFrame=t%2
   let recoil=0,light=-9
   if(stage==='ready'){
     send(round===0?'Watch the spear':'Get ready')
     if(age>=wait){response=null;counter=false;go('aim')}
   }
   if(stage==='aim'){
     pose2='Attack';foeFrame=.6*limit(age/timing,0,1)
     if(response!==null){
       pose='Block';frame=.5*limit((age-response)/(timing-response),0,1)
       send('Shield up')
     }else{
       const ready=age<timing-.12
       send(ready?'Parry now':'Too late',ready?'parry':'',1-age/(timing-.12))
       recoil=.44*smooth(age,timing-.12,timing)
     }
     if(age>=timing){
       if(response===null){life--;cueSound(4.46,.44)}
       else cueSound(1.43,.5)
       go('answer')
     }
   }
   if(stage==='answer'){
     pose2='Attack';foeFrame=Math.min(1.35,.6+age)
     if(response===null){
       recoil=.44*(1-smooth(age,.035,.38))
       send(life?'Guard broken':'Defeated')
       pose='Dodge';frame=limit(age*1.28,0,1)
       if(age>.92)go(life?'recover':'lost')
     }else{
       light=1.45+Math.min(.48,age)
       pose='Block';frame=.5+Math.min(.5,age)
       if(counter){
         send('Closing in')
         if(age>=.52)go('advance')
       }else{
         send('Counter now','counter',1-age/1.02)
         if(age>=1.02)go('recover')
       }
     }
   }
   if(stage==='advance'){
     frame=limit(age/.49,0,1);pose='Approach';x+=.88*frame
     send('Closing in')
     if(age>=.49)go('strike')
   }
   if(stage==='strike'){
     const hit=guard===1?.75:.55,heavy=guard===1
     pose=heavy?'Heavy':'Slash';frame=age
     x=.01+(heavy?.092*smooth(age,.13,.7):0)
     light=(heavy?4.48:2.98)+limit(age-hit,-.19,.48)
     if(age>=hit){
       cueSound(heavy?4.33:2.85,.55)
       guard--;go('impact')
     }
   }
   if(stage==='impact'){
     const heavy=guard===0
     x=heavy?.102:.01;pose=heavy?'Heavy':'Slash';frame=(heavy?.75:.55)+age
     pose2=heavy?'Fall':'Hit';foeFrame=age
     if(heavy)fall=smooth(age,.11,1.09)
     light=(heavy?4.48:2.98)+Math.min(.48,age)
     send(heavy?'Victory':'Clean hit')
     if(age>=(heavy?1.5:.91))go(heavy?'won':'back')
   }
   if(stage==='back'){
     frame=1-limit(age/.54,0,1);pose='Approach';x+=.88*frame
     send('Reset your stance')
     if(age>.54)go('recover')
   }
   if(stage==='recover'){
     if(!counter&&response!==null)send('Opening missed')
     if(age>.33){
       round++
       wait=[.84,.5,.94,.63][round%4]
       timing=[.84,.77,.71,.86,.76][round%5]
       go('ready')
     }
   }
   if(stage==='won'){
     x=.102;pose2='Fall';foeFrame=1.45
     send('Victory','retry')
   }
   if(stage==='lost')send('Defeated','retry')
   place(hero.root,soil,x,.03,H)
   poseHero(pose,frame,t,camera)
   enemy.group.position.x=base-recoil
   enemy.group.userData.fallen=fall
   enemy.play(pose2,foeFrame)
   place(foes[5].group,soil,...flankBull)
   foes[5].play('Guard',t%4)
   fx(light,-9,camera)
 }
 return {enter,tick,action,get active(){return active},status:()=>({active,stage,hp:life,enemy:guard,age,round,timing})}
}
